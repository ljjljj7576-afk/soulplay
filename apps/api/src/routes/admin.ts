/** 后台接口（前缀 /api/v1/admin）：设置中心、用户与角色、审计日志、菜单红点 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, pool, q, tx } from '../db.ts';
import { ApiError, Err } from '../errors.ts';
import { audit, meView, requirePerm, requireStaff, rolesOf } from '../lib/auth.ts';
import { ROLES, canGrant, type Perm, type Role } from '../lib/perms.ts';
import { SETTINGS_KEYS, getAllSettings, getSetting, putSetting, type SettingsKey } from '../lib/settings.ts';

/** 两个 JSON 之间改了哪些字段（审计日志用） */
function diff(a: unknown, b: unknown, path = ''): { path: string; from: unknown; to: unknown }[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const isObj = (x: unknown) => x && typeof x === 'object' && !Array.isArray(x);
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    return [...keys].flatMap((k) => diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path ? `${path}.${k}` : k));
  }
  return [{ path: path || '.', from: a, to: b }];
}

/** 菜单红点：每一项 = 需要的权限 + 计数查询。以后每个模块（审核、投诉、提现…）在这里加一行 */
const BADGES: { sec: string; perm: Perm; sql: string }[] = [];

export async function adminRoutes(app: FastifyInstance) {
  app.get('/me', async (req) => meView(await requireStaff(req)));

  app.get('/badges', async (req) => {
    const u = await requireStaff(req);
    const counts: Record<string, number> = {};
    for (const b of BADGES) {
      if (!u.perms.includes(b.perm)) continue;
      const n = (await one<{ n: number }>(pool, b.sql))?.n ?? 0;
      if (n > 0) counts[b.sec] = n;
    }
    return { counts, total: Object.values(counts).reduce((s, n) => s + n, 0) };
  });

  // ---------------------------------------------------------------- 设置中心
  app.get('/settings', async (req) => {
    await requirePerm(req, 'settings.manage');
    const rows = await q<{ key: string; updated_at: Date; updated_by: string | null; by_email: string | null }>(pool,
      `SELECT s.key, s.updated_at, s.updated_by, u.email AS by_email FROM settings s
         LEFT JOIN users u ON u.id::text = s.updated_by`);
    return {
      settings: await getAllSettings(pool),
      meta: Object.fromEntries(rows.map((r) => [r.key, { updatedAt: r.updated_at, updatedBy: r.by_email }])),
    };
  });

  app.put<{ Params: { key: string } }>('/settings/:key', async (req) => {
    const u = await requirePerm(req, 'settings.manage');
    const key = req.params.key as SettingsKey;
    if (!SETTINGS_KEYS.includes(key)) throw Err.notFound();
    return tx(async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`settings:${key}`]);
      const before = await getSetting(c, key);
      const saved = await putSetting(c, key, req.body, String(u.id));
      const changes = diff(before, saved);
      if (changes.length) await audit(c, req, u.id, 'settings.update', { type: 'settings', id: key }, { changes: changes.slice(0, 50) });
      return { key, value: saved, changed: changes.length };
    });
  });

  // ---------------------------------------------------------------- 用户与角色
  app.get('/users', async (req) => {
    await requirePerm(req, 'user.manage');
    const qs = z.object({
      q: z.string().trim().max(100).optional(),
      staff: z.enum(['1']).optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1),
    }).parse(req.query);
    const size = 30;
    const where: string[] = [];
    const args: unknown[] = [];
    if (qs.q) { args.push(`%${qs.q.toLowerCase()}%`); where.push(`(u.email LIKE $${args.length} OR lower(u.nickname) LIKE $${args.length} OR u.id::text = $${args.length + 1})`); args.push(qs.q); }
    if (qs.staff) where.push('EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id)');
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await one<{ n: number }>(pool, `SELECT count(*)::int AS n FROM users u ${w}`, args))!.n;
    args.push(size, (qs.page - 1) * size);
    const items = await q(pool,
      `SELECT u.id, u.email, u.nickname, u.lang, u.status, u.created_at AS "createdAt", u.last_login_at AS "lastLoginAt",
              COALESCE((SELECT array_agg(role ORDER BY role) FROM user_roles r WHERE r.user_id = u.id), '{}') AS roles
         FROM users u ${w} ORDER BY u.id DESC LIMIT $${args.length - 1} OFFSET $${args.length}`, args);
    return { items, total, page: qs.page, size };
  });

  app.put<{ Params: { id: string } }>('/users/:id/roles', async (req) => {
    const actor = await requirePerm(req, 'role.manage');
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw Err.notFound();
    const body = z.object({ roles: z.array(z.enum(ROLES)).max(ROLES.length) }).parse(req.body);
    const want = [...new Set(body.roles)];
    return tx(async (c) => {
      const target = await one<{ id: number }>(c, 'SELECT id FROM users WHERE id = $1 FOR UPDATE', [id]);
      if (!target) throw Err.notFound();
      const have = await rolesOf(c, id);
      const add = want.filter((r) => !have.includes(r));
      const remove = have.filter((r) => !want.includes(r as Role)) as Role[];
      for (const r of [...add, ...remove]) if (!canGrant(actor.roles, r)) throw Err.forbidden();
      // 不能把自己的超级管理员去掉，防止后台没人能管
      if (id === actor.id && remove.includes('superadmin')) throw new ApiError('SELF_DEMOTE', 'errors.selfDemote', 409);
      if (remove.includes('superadmin')) {
        const n = (await one<{ n: number }>(c, `SELECT count(*)::int AS n FROM user_roles WHERE role = 'superadmin'`))!.n;
        if (n <= 1) throw new ApiError('LAST_SUPERADMIN', 'errors.lastSuperadmin', 409);
      }
      for (const r of add) await c.query('INSERT INTO user_roles (user_id, role, granted_by) VALUES ($1, $2, $3)', [id, r, actor.id]);
      if (remove.length) await c.query('DELETE FROM user_roles WHERE user_id = $1 AND role = ANY($2)', [id, remove]);
      // 角色被收回：踢掉他所有后台会话
      if (remove.length && !want.length) await c.query(`UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND client = 'admin' AND revoked_at IS NULL`, [id]);
      if (add.length || remove.length) await audit(c, req, actor.id, 'role.update', { type: 'user', id }, { add, remove });
      return { id, roles: await rolesOf(c, id) };
    });
  });

  app.put<{ Params: { id: string } }>('/users/:id/status', async (req) => {
    const actor = await requirePerm(req, 'user.manage');
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw Err.notFound();
    const body = z.object({ status: z.enum(['active', 'blocked']), reason: z.string().trim().max(300).optional() }).parse(req.body);
    if (body.status === 'blocked' && !body.reason) throw new ApiError('VALIDATION', 'errors.reasonRequired', 400, { fields: ['reason'] });
    if (id === actor.id) throw Err.forbidden();
    return tx(async (c) => {
      const t = await one<{ id: number }>(c, 'SELECT id FROM users WHERE id = $1 FOR UPDATE', [id]);
      if (!t) throw Err.notFound();
      // 不能封禁比自己权限高的后台人员
      const troles = await rolesOf(c, id);
      if (troles.some((r) => !canGrant(actor.roles, r as Role))) throw Err.forbidden();
      await c.query('UPDATE users SET status = $2 WHERE id = $1', [id, body.status]);
      if (body.status === 'blocked') await c.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
      await audit(c, req, actor.id, body.status === 'blocked' ? 'user.block' : 'user.unblock', { type: 'user', id }, { reason: body.reason ?? null });
      return { id, status: body.status };
    });
  });

  // ---------------------------------------------------------------- 审计日志
  app.get('/audit', async (req) => {
    await requirePerm(req, 'audit.view');
    const qs = z.object({
      action: z.string().trim().max(60).optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1),
    }).parse(req.query);
    const size = 50;
    const args: unknown[] = [];
    let w = '';
    if (qs.action) { args.push(`${qs.action}%`); w = `WHERE a.action LIKE $1`; }
    const total = (await one<{ n: number }>(pool, `SELECT count(*)::int AS n FROM audit_log a ${w}`, args))!.n;
    args.push(size, (qs.page - 1) * size);
    const items = await q(pool,
      `SELECT a.id, a.action, a.target_type AS "targetType", a.target_id AS "targetId", a.detail, a.ip, a.created_at AS "createdAt",
              a.actor_id AS "actorId", u.email AS "actorEmail"
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id ${w}
        ORDER BY a.id DESC LIMIT $${args.length - 1} OFFSET $${args.length}`, args);
    return { items, total, page: qs.page, size };
  });
}
