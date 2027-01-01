/** PostgreSQL 连接池 + 事务帮助函数 */
import pg from 'pg';
import { config } from './config.ts';

// BIGINT（积分）按数字返回：积分远小于 2^53，安全
pg.types.setTypeParser(20, (v) => Number(v));
// NUMERIC（美元）按数字返回
pg.types.setTypeParser(1700, (v) => Number(v));
// DATE 按 'YYYY-MM-DD' 字符串返回，不转时区
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
// 空闲连接被数据库断开（重启 / 维护）时不能让整个服务崩溃：记录后丢弃该连接，下次请求自动重连
pool.on('error', (e) => { console.error('[db] idle connection error:', e.message); });

export type Db = pg.PoolClient | pg.Pool;

export async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(db: Db, text: string, params: unknown[] = []) {
  return (await db.query<T>(text, params)).rows;
}
export async function one<T extends pg.QueryResultRow = pg.QueryResultRow>(db: Db, text: string, params: unknown[] = []) {
  return (await db.query<T>(text, params)).rows[0] as T | undefined;
}

/** 在一个事务里执行；出错自动回滚。串行化冲突（40001）/ 死锁（40P01）自动重试 3 次 */
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const out = await fn(c);
      await c.query('COMMIT');
      return out;
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      const code = (e as { code?: string }).code;
      if ((code === '40001' || code === '40P01') && attempt < 3) continue;
      throw e;
    } finally {
      c.release();
    }
  }
}
