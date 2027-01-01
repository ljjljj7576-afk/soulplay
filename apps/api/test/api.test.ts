/** 运行：DATABASE_URL=postgres://.../soulplay_test npm test（库不存在会自动创建并迁移） */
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
  await pool.query('TRUNCATE settings');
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
