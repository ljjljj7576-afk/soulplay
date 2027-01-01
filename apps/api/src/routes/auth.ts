/**
 * 邮箱验证码登录 + 我的资料。
 * App：client = 'app'；后台：client = 'admin'（必须有后台角色，BOOTSTRAP_ADMIN_EMAILS 里的邮箱首次登录自动成为超级管理员）。
 */
import type { FastifyInstance } from 'fastify';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.ts';
import { one, pool, tx } from '../db.ts';
import { ApiError, Err } from '../errors.ts';
import { audit, createSession, currentUser, meView, requireUser, rolesOf, sha256, type AuthUser } from '../lib/auth.ts';
import { loginCodeMail, mailConfigured, mailLang, sendMail } from '../lib/mailer.ts';
import { permsOf } from '../lib/perms.ts';
import { LangCode } from '../lib/settings.ts';

const Email = z.string().trim().toLowerCase().max(254).email();
const CODE_TTL_MIN = 10;
const MAX_ATTEMPTS = 5;

const codeHash = (email: string, code: string) => sha256(`${email}:${code}`);
const tooMany = (key = 'errors.tooManyRequests') => new ApiError('RATE_LIMITED', key, 429);

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/email-code', async (req) => {
    const body = z.object({ email: Email, lang: z.string().optional() }).parse(req.body);
    // 频率限制：同一邮箱 60 秒 1 次、1 小时 10 次；同一 IP 1 小时 30 次
    const lim = await one<{ last: Date | null; hour_email: number; hour_ip: number }>(pool,
      `SELECT (SELECT max(created_at) FROM email_codes WHERE email = $1) AS last,
              (SELECT count(*)::int FROM email_codes WHERE email = $1 AND created_at > now() - interval '1 hour') AS hour_email,
              (SELECT count(*)::int FROM email_codes WHERE ip = $2 AND created_at > now() - interval '1 hour') AS hour_ip`,
      [body.email, req.ip]);
    if (lim?.last && Date.now() - new Date(lim.last).getTime() < 60_000) throw tooMany('errors.codeTooFrequent');
    if ((lim?.hour_email ?? 0) >= 10 || (lim?.hour_ip ?? 0) >= 30) throw tooMany();

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await pool.query(
      `INSERT INTO email_codes (email, code_hash, ip, expires_at) VALUES ($1, $2, $3, now() + interval '${CODE_TTL_MIN} minutes')`,
      [body.email, codeHash(body.email, code), req.ip]);
    try {
      await sendMail(loginCodeMail(body.email, code, mailLang(body.lang)), req.log);
    } catch {
      throw new ApiError('MAIL_FAILED', 'errors.mailFailed', 502);
    }
    // 开发模式（没配邮件服务）：把验证码直接返回，方便测试
    return { ok: true, ...(config.devShowCodes && !mailConfigured() ? { devCode: code } : {}) };
  });

  app.post('/auth/email-login', async (req) => {
    const body = z.object({
      email: Email,
      code: z.string().trim().regex(/^\d{6}$/),
      client: z.enum(['app', 'admin']).default('app'),
      device: z.string().max(200).optional(),
      lang: LangCode.optional(),
    }).parse(req.body);

    const row = await one<{ id: number; code_hash: string; attempts: number }>(pool,
      `SELECT id, code_hash, attempts FROM email_codes
        WHERE email = $1 AND used_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [body.email]);
    if (!row || row.attempts >= MAX_ATTEMPTS) throw new ApiError('CODE_EXPIRED', 'errors.codeExpired', 400);
    if (row.code_hash !== codeHash(body.email, body.code)) {
      await pool.query('UPDATE email_codes SET attempts = attempts + 1 WHERE id = $1', [row.id]);
      throw new ApiError('CODE_WRONG', 'errors.codeWrong', 400, { left: Math.max(0, MAX_ATTEMPTS - row.attempts - 1) });
    }

    return tx(async (c) => {
      // 条件更新，防止同一个验证码被并发用两次
      const used = await c.query('UPDATE email_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL', [row.id]);
      if (!used.rowCount) throw new ApiError('CODE_EXPIRED', 'errors.codeExpired', 400);

      let user = await one<{ id: number; status: string }>(c, 'SELECT id, status FROM users WHERE email = $1 FOR UPDATE', [body.email]);
      const bootstrap = config.bootstrapAdmins.includes(body.email);
      if (!user) {
        // 后台登录不替陌生邮箱建账号
        if (body.client === 'admin' && !bootstrap) throw new ApiError('NOT_STAFF', 'errors.notStaff', 403);
        user = await one<{ id: number; status: string }>(c,
          'INSERT INTO users (email, lang) VALUES ($1, $2) RETURNING id, status', [body.email, body.lang ?? 'km']);
      }
      if (user!.status !== 'active') throw new ApiError('BLOCKED', 'errors.blocked', 403);
      const uid = user!.id;

      if (body.client === 'admin') {
        if (bootstrap) {
          const r = await c.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'superadmin') ON CONFLICT DO NOTHING`, [uid]);
          if (r.rowCount) await audit(c, req, uid, 'role.bootstrap', { type: 'user', id: uid }, { role: 'superadmin' });
        }
        if (!(await rolesOf(c, uid)).length) throw new ApiError('NOT_STAFF', 'errors.notStaff', 403);
      }
      await c.query('UPDATE users SET last_login_at = now() WHERE id = $1', [uid]);
      const token = await createSession(c, uid, body.client, req, body.device);
      if (body.client === 'admin') await audit(c, req, uid, 'admin.login', { type: 'user', id: uid });

      const u = await one<{ email: string; nickname: string; lang: string; status: string }>(c, 'SELECT email, nickname, lang, status FROM users WHERE id = $1', [uid]);
      const roles = await rolesOf(c, uid);
      const me: AuthUser = { id: uid, ...u!, roles, perms: permsOf(roles), sessionId: 0, client: body.client };
      return { token, me: meView(me) };
    });
  });

  app.post('/auth/logout', async (req) => {
    const u = await currentUser(req);
    if (u) await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [u.sessionId]);
    return { ok: true };
  });

  app.get('/me', async (req) => meView(await requireUser(req)));

  app.patch('/me', async (req) => {
    const u = await requireUser(req);
    const body = z.object({
      nickname: z.string().trim().max(40).optional(),
      lang: LangCode.optional(),
    }).strict().parse(req.body);
    if (body.nickname === undefined && body.lang === undefined) throw Err.validation();
    await pool.query(
      'UPDATE users SET nickname = COALESCE($2, nickname), lang = COALESCE($3, lang) WHERE id = $1',
      [u.id, body.nickname ?? null, body.lang ?? null]);
    return meView({ ...u, nickname: body.nickname ?? u.nickname, lang: body.lang ?? u.lang });
  });
}
