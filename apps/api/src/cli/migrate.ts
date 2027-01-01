/** npm run db:migrate —— 建库（不存在时自动创建）+ 建表 / 升级（可重复运行，只执行没执行过的） */
import pg from 'pg';
import { config } from '../config.ts';
import { pool } from '../db.ts';
import { migrate } from '../lib/migrate.ts';

async function ensureDatabase() {
  const url = new URL(config.databaseUrl);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`数据库名只能用小写字母、数字和下划线：${name}`);
  url.pathname = '/postgres';
  const c = new pg.Client({ connectionString: url.toString() });
  await c.connect();
  try {
    const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!r.rowCount) { await c.query(`CREATE DATABASE ${name}`); console.log(`✓ 已创建数据库 ${name}`); }
  } finally { await c.end(); }
}

try {
  await ensureDatabase();
  const n = await migrate(pool, console.log);
  console.log(n ? `数据库已升级（${n} 个迁移）` : '数据库已是最新');
} catch (e) {
  const err = e as Error & { code?: string };
  console.error('迁移失败：', err.message);
  if (err.code === '28P01') console.error('→ 数据库密码不对：请检查 apps/api/.env 里 DATABASE_URL 中的密码。');
  else if (err.code === 'ECONNREFUSED') console.error('→ 连不上数据库：请确认 PostgreSQL 已安装并在运行（端口 5432）。');
  else console.error('请检查：PostgreSQL 是否已启动、apps/api/.env 里的 DATABASE_URL 是否正确。');
  process.exitCode = 1;
} finally {
  await pool.end();
}
