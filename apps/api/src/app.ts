/** 组装 Fastify 应用（server.ts 启动；测试里直接 inject） */
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { ApiError } from './errors.ts';
import { config } from './config.ts';
import { publicRoutes } from './routes/public.ts';
import { authRoutes } from './routes/auth.ts';
import { adminRoutes } from './routes/admin.ts';

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? true, bodyLimit: 1024 * 1024, trustProxy: true });

  // 网页来源检查：浏览器带 Origin 的写请求只接受白名单（App 原生请求没有 Origin，不受影响）
  app.addHook('onRequest', async (req, reply) => {
    const origin = req.headers.origin?.toLowerCase();
    if (!origin) return;
    if (config.allowedOrigins.includes(origin)) {
      reply.header('Access-Control-Allow-Origin', origin).header('Vary', 'Origin')
        .header('Access-Control-Allow-Credentials', 'true');
      if (req.method === 'OPTIONS') {
        reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE')
          .header('Access-Control-Allow-Headers', 'content-type, idempotency-key, authorization')
          .code(204).send();
      }
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      reply.code(403).send({ error: { code: 'FORBIDDEN', message_key: 'errors.forbidden' } });
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.status).send({ error: { code: err.code, message_key: err.messageKey, details: err.details } });
    }
    if (err instanceof ZodError) {
      const fields = [...new Set(err.issues.map((i) => i.path.join('.')).filter(Boolean))];
      return reply.code(400).send({ error: { code: 'VALIDATION', message_key: 'errors.fieldsHint', details: { fields } } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply.code(status).send({ error: { code: 'BAD_REQUEST', message_key: 'errors.badRequest' } });
    }
    req.log.error(err);
    return reply.code(500).send({ error: { code: 'INTERNAL', message_key: 'errors.internal' } });
  });

  await app.register(publicRoutes, { prefix: '/api/v1' });
  await app.register(authRoutes, { prefix: '/api/v1' });
  await app.register(adminRoutes, { prefix: '/api/v1/admin' });
  return app;
}
