/** 迁移：按文件名顺序执行 migrations/*.sql，每个文件一个事务，执行过的记在 schema_migrations */
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');

export async function migrate(pool: pg.Pool, log: (m: string) => void = () => {}) {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const done = new Set((await pool.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
  const files = readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(readFileSync(join(dir, f), 'utf8'));
      await c.query('INSERT INTO schema_migrations (version) VALUES ($1)', [f]);
      await c.query('COMMIT');
      log(`✓ ${f}`); applied++;
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw new Error(`迁移 ${f} 失败：${(e as Error).message}`);
    } finally { c.release(); }
  }
  return applied;
}
