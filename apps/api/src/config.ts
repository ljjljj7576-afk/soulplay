/**
 * SoulPlay 服务器配置：全部从环境变量读取（本地开发读 apps/api/.env）。
 * 密钥只放 .env，绝不写进代码、文档或聊天。
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
// Node 22+ 自带 .env 读取；已经在环境里设置的变量优先（测试 / 服务器）
if (existsSync(envFile) && !process.env.SP_SKIP_ENV_FILE) process.loadEnvFile(envFile);

const str = (k: string, d: string) => process.env[k]?.trim() || d;
const int = (k: string, d: number) => {
  const v = Number(process.env[k]);
  return Number.isFinite(v) && process.env[k]?.trim() ? v : d;
};
const list = (k: string) => (process.env[k] ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

export const isProd = process.env.NODE_ENV === 'production';

export const config = {
  /** 和 SoulFrame（8787）错开，方便同一台机器开发 */
  port: int('API_PORT', 8797),
  host: str('API_HOST', '127.0.0.1'),
  databaseUrl: str('DATABASE_URL', 'postgres://postgres@localhost:5432/soulplay'),
  /** 允许访问后端的网页来源（后台 / 以后的网页版），逗号分隔。App 不受影响 */
  allowedOrigins: list('ALLOWED_ORIGINS').length ? list('ALLOWED_ORIGINS') : ['http://localhost:5183', 'http://127.0.0.1:5183', 'https://soulframe.com.ai', 'https://www.soulframe.com.ai'],
  /** App 登录有效期（天）；后台登录有效期（小时，短一些更安全） */
  sessionDays: int('SESSION_DAYS', 30),
  adminSessionHours: int('ADMIN_SESSION_HOURS', 12),
  /** 开发模式：没配置邮件服务时，验证码直接返回并打印（生产环境永远关闭） */
  devShowCodes: !isProd && process.env.DEV_SHOW_CODES !== '0',
  /** 这些邮箱登录时自动获得超级管理员（只用于第一次建管理员，之后在后台分配角色） */
  bootstrapAdmins: list('BOOTSTRAP_ADMIN_EMAILS'),
  /** 阿里云邮件推送（新加坡）：和 SoulFrame 共用发信域名 mail.soulframe.com.ai；AK 只放 .env */
  mail: {
    ak: process.env.ALIBABA_CLOUD_ACCESS_KEY_ID?.trim() || '',
    sk: process.env.ALIBABA_CLOUD_ACCESS_KEY_SECRET?.trim() || '',
    account: process.env.DM_ACCOUNT_NAME?.trim() || '',
    fromAlias: str('DM_FROM_ALIAS', 'SoulPlay'),
    region: str('DM_REGION', 'ap-southeast-1'),
    /** 留空 = https://dm.<地域>.aliyuncs.com（测试时指向假服务） */
    baseUrl: (process.env.DM_BASE_URL?.trim() || '').replace(/\/$/, ''),
  },
  /** 对外域名（域名规划见 docs/HANDOFF.md §1） */
  publicBase: str('PUBLIC_BASE', 'https://soulframe.com.ai/play'),
  /** 火山视频点播（短剧视频：转码 / 加密 / CDN）——独立空间，不和 SoulFrame 共用 */
  vod: {
    ak: process.env.VOD_ACCESS_KEY_ID?.trim() || '',
    sk: process.env.VOD_SECRET_ACCESS_KEY?.trim() || '',
    region: str('VOD_REGION', 'ap-southeast-1'),
    space: str('VOD_SPACE', 'soulplay'),
    playDomain: str('VOD_PLAY_DOMAIN', 'play-cdn.soulframe.com.ai'),
    urlAuthKey: process.env.VOD_URL_AUTH_KEY?.trim() || '',
  },
  /** 火山 TOS（封面 / 字幕 / 原片 / 备份）——独立私有桶 */
  tos: {
    ak: process.env.TOS_ACCESS_KEY_ID?.trim() || '',
    sk: process.env.TOS_SECRET_ACCESS_KEY?.trim() || '',
    region: str('TOS_REGION', 'ap-southeast-1'),
    endpoint: str('TOS_ENDPOINT', 'tos-ap-southeast-1.bytepluses.com'),
    bucket: str('TOS_BUCKET', 'soulplay-assets'),
    cdnDomain: str('TOS_CDN_DOMAIN', 'play-static.soulframe.com.ai'),
  },
};
