/**
 * 登录会话：App 和后台都用 Authorization: Bearer <凭证>。
 * 凭证 = 32 字节随机数；数据库只存 SHA-256 哈希。后台会话更短（ADMIN_SESSION_HOURS）。
 */
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { config } from '../config.ts';
import { one, q, type Db, pool } from '../db.ts';
import { Err } from '../errors.ts';
import { permsOf, type Perm } from './perms.ts';

export type Client = 'app' | 'admin' | 'web';
export interface AuthUser {
  id: number; email: string | null; nickname: string; lang: string; status: string;
  roles: string[]; perms: Perm[]; sessionId: number; client: Client;
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export async function createSession(db: Db, userId: number, client: Client, req: FastifyRequest, device?: string) {
  const token = newToken();
  const ms = client === 'admin' ? config.adminSessionHours * 3600_000 : config.sessionDays * 86400_000;
  await db.query(
    `INSERT INTO sessions (user_id, token_hash, client, device, ip, expires_at) VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' milliseconds')::interval)`,
    [userId, sha256(token), client, device?.slice(0, 200) ?? null, req.ip, String(ms)],
  );
  return token;
}

export async function rolesOf(db: Db, userId: number) {
  return (await q<{ role: string }>(db, 'SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role', [userId])).map((r) => r.role);
}

const bearer = (req: FastifyRequest) => {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7).trim() : '';
};

/** 当前登录用户（没登录 / 凭证过期 / 被封禁 → null）。同一请求内只查一次 */
export async function currentUser(req: FastifyRequest): Promise<AuthUser | null> {
  const cached = (req as { _user?: AuthUser | null })._user;
  if (cached !== undefined) return cached;
  let user: AuthUser | null = null;
  const token = bearer(req);
  if (token && token.length < 200) {
    const row = await one<{ sid: number; client: Client; id: number; email: string | null; nickname: string; lang: string; status: string; last_seen_at: Date }>(pool,
      `SELECT s.id AS sid, s.client, s.last_seen_at, u.id, u.email, u.nickname, u.lang, u.status
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`, [sha256(token)]);
    if (row && row.status === 'active') {
      const roles = await rolesOf(pool, row.id);
      user = { id: row.id, email: row.email, nickname: row.nickname, lang: row.lang, status: row.status, roles, perms: permsOf(roles), sessionId: row.sid, client: row.client };
      // 最近活跃时间：每 5 分钟最多写一次
      if (Date.now() - new Date(row.last_seen_at).getTime() > 300_000) {
        pool.query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [row.sid]).catch(() => {});
      }
    }
  }
  (req as { _user?: AuthUser | null })._user = user;
  return user;
}

export async function requireUser(req: FastifyRequest) {
  const u = await currentUser(req);
  if (!u) throw Err.unauthenticated();
  return u;
}

/** 后台接口：必须是后台会话 + 有这个权限 */
export async function requirePerm(req: FastifyRequest, perm: Perm) {
  const u = await requireStaff(req);
  if (!u.perms.includes(perm)) throw Err.forbidden();
  return u;
}

export async function requireStaff(req: FastifyRequest) {
  const u = await requireUser(req);
  if (u.client !== 'admin' || u.roles.length === 0) throw Err.forbidden();
  return u;
}

export async function audit(db: Db, req: FastifyRequest, actorId: number | null, action: string, target?: { type: string; id: string | number }, detail: Record<string, unknown> = {}) {
  await db.query(
    'INSERT INTO audit_log (actor_id, action, target_type, target_id, detail, ip) VALUES ($1, $2, $3, $4, $5, $6)',
    [actorId, action, target?.type ?? null, target ? String(target.id) : null, JSON.stringify(detail), req.ip],
  );
}

/** 给前端的「我」 */
export const meView = (u: AuthUser) => ({
  id: u.id, email: u.email, nickname: u.nickname, lang: u.lang, roles: u.roles, perms: u.perms,
});
