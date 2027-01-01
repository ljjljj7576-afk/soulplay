/** 公开接口：健康检查、App 远程配置 */
import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { pool } from '../db.ts';
import { getAllSettings, publicConfig } from '../lib/settings.ts';

export async function publicRoutes(app: FastifyInstance) {
  app.get('/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true, service: 'soulplay-api' };
  });

  /**
   * App 启动时 / 回到前台时拉一次。后台改了设置，App 下次拉取就生效。
   * 带 ETag：没变化返回 304，省流量。
   */
  app.get('/config', async (req, reply) => {
    const body = publicConfig(await getAllSettings(pool));
    const json = JSON.stringify(body);
    const etag = `"${createHash('sha1').update(json).digest('base64url').slice(0, 20)}"`;
    reply.header('Cache-Control', 'no-cache').header('ETag', etag);
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    return reply.type('application/json').send(json);
  });
}
