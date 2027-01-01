/** 运行：DATABASE_URL=postgres://.../soulplay_test SP_SKIP_ENV_FILE=1 BOOTSTRAP_ADMIN_EMAILS=boss@test.local npm test（库不存在会自动创建并迁移） */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { pool } from '../src/db.ts';
import { migrate } from '../src/lib/migrate.ts';
import { config } from '../src/config.ts';
import { defaultsOf, getSetting, putSetting, publicConfig, getAllSettings, SETTINGS_KEYS } from '../src/lib/settings.ts';

let app: Awaited<ReturnType<typeof buildApp>>;

before(async () => {
  const url = new URL(config.databaseUrl);
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  const c = new pg.Client({ connectionString: url.toString() });
  await c.connect();
  if (!(await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount) await c.query(`CREATE DATABASE ${name}`);
  await c.end();
  await migrate(pool);
  await pool.query('TRUNCATE settings, audit_log, sessions, email_codes, user_roles, users RESTART IDENTITY CASCADE');
  app = await buildApp({ logger: false });
});
after(async () => { await app.close(); await pool.end(); });

test('健康检查', async () => {
  const r = await app.inject('/api/v1/health');
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().ok, true);
});

test('设置中心：默认值齐全，默认语言高棉语', () => {
  for (const k of SETTINGS_KEYS) assert.ok(defaultsOf(k), k);
  assert.deepEqual(defaultsOf('languages'), { default: 'km', enabled: ['km'] });
  assert.equal(defaultsOf('unlock').defaultFreeEpisodes, 5);
  assert.equal(defaultsOf('creator').unlockShare, 0.5);
});

test('设置中心：保存校验 + 缺字段补默认 + 非法值拒绝', async () => {
  const s = await putSetting(pool, 'languages', { default: 'km', enabled: ['km', 'zh', 'en'] }, 'test');
  assert.deepEqual(s.enabled, ['km', 'zh', 'en']);
  // 默认语言必须在已开启语言里
  await assert.rejects(putSetting(pool, 'languages', { default: 'th', enabled: ['km'] }, 'test'));
  // 非法语言代码
  await assert.rejects(putSetting(pool, 'languages', { default: 'km', enabled: ['km', 'Khmer!'] }, 'test'));
  // 只给部分字段 → 其余默认；数字字符串会转成数字；美元保留两位
  const u = await putSetting(pool, 'unlock', { defaultFreeEpisodes: '8' }, 'test');
  assert.equal(u.defaultFreeEpisodes, 8);
  assert.equal(u.adUnlockEpisodes, 1);
  const st = await putSetting(pool, 'store', { coinPacks: [{ id: 'c1', coins: 100, usd: 0.999 }] }, 'test');
  assert.equal(st.coinPacks[0].usd, 1);
  assert.equal(st.vipPlans.length, 2);
  // 比例不能超过 1
  await assert.rejects(putSetting(pool, 'creator', { unlockShare: 1.5 }, 'test'));
  // 数据库里存了坏数据 → 读出来退回默认，不会让 App 崩
  await pool.query(`UPDATE settings SET value = '{"defaultFreeEpisodes": -3}' WHERE key = 'unlock'`);
  assert.equal((await getSetting(pool, 'unlock')).defaultFreeEpisodes, 5);
});

test('App 配置接口：不暴露创作者分成，停用的套餐不下发，支持 304', async () => {
  await putSetting(pool, 'store', {
    vipPlans: [{ id: 'week', days: 7, usd: 1.99, enabled: false }, { id: 'month', days: 30, usd: 4.99 }],
  }, 'test');
  const r = await app.inject('/api/v1/config');
  assert.equal(r.statusCode, 200);
  const body = r.json();
  assert.equal(body.creator, undefined);
  assert.deepEqual(body.store.vipPlans.map((p: { id: string }) => p.id), ['month']);
  assert.equal(body.store.vipPlans[0].enabled, undefined);
  assert.deepEqual(body, JSON.parse(JSON.stringify(publicConfig(await getAllSettings(pool)))));
  const etag = r.headers.etag as string;
  assert.ok(etag);
  const r2 = await app.inject({ url: '/api/v1/config', headers: { 'if-none-match': etag } });
  assert.equal(r2.statusCode, 304);
  await putSetting(pool, 'ads', { feedEvery: 3 }, 'test');
  const r3 = await app.inject({ url: '/api/v1/config', headers: { 'if-none-match': etag } });
  assert.equal(r3.statusCode, 200);
  assert.equal(r3.json().ads.feedEvery, 3);
});

test('跨站写请求被拒绝，白名单来源放行', async () => {
  const bad = await app.inject({ method: 'POST', url: '/api/v1/health', headers: { origin: 'https://evil.example' } });
  assert.equal(bad.statusCode, 403);
  const ok = await app.inject({ method: 'OPTIONS', url: '/api/v1/config', headers: { origin: 'https://soulframe.com.ai' } });
  assert.equal(ok.statusCode, 204);
  assert.equal(ok.headers['access-control-allow-origin'], 'https://soulframe.com.ai');
});

// ---------------------------------------------------------------- sync002：账号 + 后台
let ipSeq = 10;
async function login(email: string, client: 'app' | 'admin' = 'app') {
  const ip = `10.0.0.${ipSeq++}`;
  // 测试里同一邮箱连续登录：清掉旧验证码，绕开 60 秒频率限制
  await pool.query('DELETE FROM email_codes WHERE email = $1', [email]);
  const r1 = await app.inject({ method: 'POST', url: '/api/v1/auth/email-code', payload: { email, lang: 'km' }, remoteAddress: ip });
  assert.equal(r1.statusCode, 200, r1.body);
  const code = r1.json().devCode as string;
  assert.match(code, /^\d{6}$/);
  const r2 = await app.inject({ method: 'POST', url: '/api/v1/auth/email-login', payload: { email, code, client }, remoteAddress: ip });
  return r2;
}
const auth = (t: string) => ({ authorization: `Bearer ${t}` });

test('邮箱验证码登录：错码计次、过期、频率限制、会话、退出', async () => {
  const ip = '10.1.1.1';
  const r1 = await app.inject({ method: 'POST', url: '/api/v1/auth/email-code', payload: { email: 'Viewer@Test.local' }, remoteAddress: ip });
  assert.equal(r1.statusCode, 200);
  const code = r1.json().devCode;
  // 60 秒内不能再发
  const again = await app.inject({ method: 'POST', url: '/api/v1/auth/email-code', payload: { email: 'viewer@test.local' }, remoteAddress: ip });
  assert.equal(again.statusCode, 429);
  assert.equal(again.json().error.message_key, 'errors.codeTooFrequent');
  // 错码
  const wrongCode = code === '000000' ? '111111' : '000000';
  const bad = await app.inject({ method: 'POST', url: '/api/v1/auth/email-login', payload: { email: 'viewer@test.local', code: wrongCode } });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error.code, 'CODE_WRONG');
  assert.equal(bad.json().error.details.left, 4);
  // 正确（邮箱大小写不敏感）
  const ok = await app.inject({ method: 'POST', url: '/api/v1/auth/email-login', payload: { email: 'VIEWER@test.local', code, device: 'Pixel' } });
  assert.equal(ok.statusCode, 200, ok.body);
  const { token, me } = ok.json();
  assert.equal(me.email, 'viewer@test.local');
  assert.equal(me.lang, 'km');
  assert.deepEqual(me.roles, []);
  // 同一个码不能用第二次
  const reuse = await app.inject({ method: 'POST', url: '/api/v1/auth/email-login', payload: { email: 'viewer@test.local', code } });
  assert.equal(reuse.json().error.code, 'CODE_EXPIRED');
  // 数据库里只存哈希
  const s = await pool.query('SELECT token_hash FROM sessions');
  assert.ok(s.rows.every((r) => r.token_hash !== token && r.token_hash.length === 64));
  // /me + 修改资料
  assert.equal((await app.inject({ url: '/api/v1/me' })).statusCode, 401);
  const m = await app.inject({ url: '/api/v1/me', headers: auth(token) });
  assert.equal(m.json().email, 'viewer@test.local');
  const p = await app.inject({ method: 'PATCH', url: '/api/v1/me', headers: auth(token), payload: { nickname: '  Dara ', lang: 'zh' } });
  assert.equal(p.json().nickname, 'Dara');
  assert.equal(p.json().lang, 'zh');
  const pbad = await app.inject({ method: 'PATCH', url: '/api/v1/me', headers: auth(token), payload: { lang: 'Khmer' } });
  assert.equal(pbad.statusCode, 400);
  // 普通用户不能进后台
  assert.equal((await app.inject({ url: '/api/v1/admin/me', headers: auth(token) })).statusCode, 403);
  // 错码 5 次后这个码作废
  const ip2 = '10.1.1.2';
  const c2 = (await app.inject({ method: 'POST', url: '/api/v1/auth/email-code', payload: { email: 'five@test.local' }, remoteAddress: ip2 })).json().devCode;
  const w2 = c2 === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await app.inject({ method: 'POST', url: '/api/v1/auth/email-login', payload: { email: 'five@test.local', code: w2 } });
  const locked = await app.inject({ method: 'POST', url: '/api/v1/auth/email-login', payload: { email: 'five@test.local', code: c2 } });
  assert.equal(locked.json().error.code, 'CODE_EXPIRED');
  // 退出后凭证失效
  await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: auth(token) });
  assert.equal((await app.inject({ url: '/api/v1/me', headers: auth(token) })).statusCode, 401);
});

test('后台：首个超级管理员、非员工不能登录后台、设置中心 + 审计、角色分配规则、封禁', async () => {
  // 陌生邮箱后台登录 → 拒绝且不建账号
  const stranger = await login('stranger@test.local', 'admin');
  assert.equal(stranger.statusCode, 403);
  assert.equal(stranger.json().error.code, 'NOT_STAFF');
  assert.equal((await pool.query(`SELECT 1 FROM users WHERE email = 'stranger@test.local'`)).rowCount, 0);

  // BOOTSTRAP 邮箱 → 超级管理员
  const boss = await login('boss@test.local', 'admin');
  assert.equal(boss.statusCode, 200, boss.body);
  const bt = boss.json().token;
  assert.deepEqual(boss.json().me.roles, ['superadmin']);
  assert.ok(boss.json().me.perms.includes('settings.manage'));

  // 同一个超管用 App 会话访问后台接口 → 拒绝（后台必须用后台会话）
  const bossApp = (await login('boss@test.local', 'app')).json().token;
  assert.equal((await app.inject({ url: '/api/v1/admin/settings', headers: auth(bossApp) })).statusCode, 403);

  // 设置中心
  const g = await app.inject({ url: '/api/v1/admin/settings', headers: auth(bt) });
  assert.equal(g.statusCode, 200);
  assert.equal(g.json().settings.creator.unlockShare, 0.5);
  const put = await app.inject({ method: 'PUT', url: '/api/v1/admin/settings/unlock', headers: auth(bt), payload: { defaultFreeEpisodes: 8, defaultEpisodeCoins: 30, adUnlockEpisodes: 2, dailyAdUnlockCap: 20 } });
  assert.equal(put.statusCode, 200, put.body);
  assert.equal(put.json().changed, 2);
  const bad = await app.inject({ method: 'PUT', url: '/api/v1/admin/settings/creator', headers: auth(bt), payload: { unlockShare: 2, adShare: 0.5 } });
  assert.equal(bad.statusCode, 400);
  assert.deepEqual(bad.json().error.details.fields, ['unlockShare']);
  assert.equal((await app.inject({ method: 'PUT', url: '/api/v1/admin/settings/nope', headers: auth(bt), payload: {} })).statusCode, 404);
  // App 马上拿到新值
  assert.equal((await app.inject('/api/v1/config')).json().unlock.defaultFreeEpisodes, 8);
  // 审计
  const au = await app.inject({ url: '/api/v1/admin/audit?action=settings', headers: auth(bt) });
  const ch = au.json().items[0];
  assert.equal(ch.action, 'settings.update');
  assert.equal(ch.actorEmail, 'boss@test.local');
  assert.deepEqual(ch.detail.changes.map((x: { path: string }) => x.path).sort(), ['adUnlockEpisodes', 'defaultFreeEpisodes']);
  // 没改动 → 不记日志
  const same = await app.inject({ method: 'PUT', url: '/api/v1/admin/settings/unlock', headers: auth(bt), payload: { defaultFreeEpisodes: 8, adUnlockEpisodes: 2 } });
  assert.equal(same.json().changed, 0);

  // 角色：超管给 alice 管理员；alice 可以给 bob 审核员，但不能给管理员 / 超管
  await login('alice@test.local'); await login('bob@test.local'); await login('carol@test.local');
  const uid = async (e: string) => (await pool.query('SELECT id FROM users WHERE email = $1', [e])).rows[0].id;
  const [alice, bob] = [await uid('alice@test.local'), await uid('bob@test.local')];
  assert.equal((await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${alice}/roles`, headers: auth(bt), payload: { roles: ['admin'] } })).statusCode, 200);
  const at = (await login('alice@test.local', 'admin')).json().token;
  const ok = await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${bob}/roles`, headers: auth(at), payload: { roles: ['reviewer'] } });
  assert.deepEqual(ok.json().roles, ['reviewer']);
  assert.equal((await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${bob}/roles`, headers: auth(at), payload: { roles: ['reviewer', 'admin'] } })).statusCode, 403);
  // 审核员：不能看设置、不能看用户
  const rt = (await login('bob@test.local', 'admin')).json().token;
  assert.equal((await app.inject({ url: '/api/v1/admin/settings', headers: auth(rt) })).statusCode, 403);
  assert.equal((await app.inject({ url: '/api/v1/admin/users', headers: auth(rt) })).statusCode, 403);
  assert.deepEqual((await app.inject({ url: '/api/v1/admin/badges', headers: auth(rt) })).json(), { counts: {}, total: 0 });
  // 收回全部角色 → 他的后台会话立即失效
  await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${bob}/roles`, headers: auth(at), payload: { roles: [] } });
  assert.equal((await app.inject({ url: '/api/v1/admin/me', headers: auth(rt) })).statusCode, 401);
  // 最后一个超管不能去掉自己
  const bossId = await uid('boss@test.local');
  const self = await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${bossId}/roles`, headers: auth(bt), payload: { roles: [] } });
  assert.equal(self.json().error.code, 'SELF_DEMOTE');
  // 管理员不能封禁超管；封禁要写原因；封禁后所有会话失效
  assert.equal((await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${bossId}/status`, headers: auth(at), payload: { status: 'blocked', reason: 'x' } })).statusCode, 403);
  const carol = await uid('carol@test.local');
  const ct = (await login('carol@test.local')).json().token;
  assert.equal((await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${carol}/status`, headers: auth(at), payload: { status: 'blocked' } })).statusCode, 400);
  assert.equal((await app.inject({ method: 'PUT', url: `/api/v1/admin/users/${carol}/status`, headers: auth(at), payload: { status: 'blocked', reason: 'spam' } })).statusCode, 200);
  assert.equal((await app.inject({ url: '/api/v1/me', headers: auth(ct) })).statusCode, 401);
  const blockedLogin = await login('carol@test.local');
  assert.equal(blockedLogin.json().error.code, 'BLOCKED');
  // 用户列表搜索 + 只看员工
  const list = await app.inject({ url: '/api/v1/admin/users?staff=1', headers: auth(bt) });
  assert.deepEqual(list.json().items.map((x: { email: string }) => x.email).sort(), ['alice@test.local', 'boss@test.local']);
  const search = await app.inject({ url: '/api/v1/admin/users?q=CAROL', headers: auth(bt) });
  assert.equal(search.json().items[0].status, 'blocked');
});
