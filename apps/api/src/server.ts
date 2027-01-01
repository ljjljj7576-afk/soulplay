/** 启动后端：npm run dev（开发，改代码自动重启）/ npm start */
import { buildApp } from './app.ts';
import { config, isProd } from './config.ts';
import { pool } from './db.ts';
import { migrate } from './lib/migrate.ts';

const app = await buildApp();
try {
  await pool.query('SELECT 1');
} catch (e) {
  app.log.error(`连不上数据库：${(e as Error).message}`);
  app.log.error('请检查 PostgreSQL 是否已启动，以及 apps/api/.env 里的 DATABASE_URL 是否正确（先运行 npm run db:migrate 建库）。');
  process.exit(1);
}
if (!isProd) {
  // 开发模式：启动时自动执行新的数据库迁移（生产环境由部署脚本先运行 npm run db:migrate）
  const n = await migrate(pool, (m) => app.log.info(`数据库迁移 ${m}`));
  if (n) app.log.info(`数据库已升级（${n} 个迁移）`);
}
await app.listen({ port: config.port, host: config.host });
