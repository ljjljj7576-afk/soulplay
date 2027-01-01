/**
 * 设置中心：所有运营参数都在这里，后台可改，App 通过 GET /api/v1/config 实时拿到（不用发新版本）。
 * 每一组设置单独存一行（settings.key），保存时用 zod 校验；缺的字段自动用默认值补上。
 * 价格类：金币数为整数，美元保留两位小数。
 */
import { z } from 'zod';
import { one, q, type Db } from '../db.ts';

/** 语言代码：km / zh / en / th / vi / zh-TW 这类（预留以后加新语言，不用改代码） */
export const LangCode = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/);

const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const usd = z.coerce.number().min(0).max(10000).transform((v) => Math.round(v * 100) / 100);
const ratio = z.coerce.number().min(0).max(1);
const text = z.record(LangCode, z.string().max(2000)).default({});

export const SettingsSchemas = {
  /** 语言：默认高棉语；enabled = App 里可选的语言 */
  languages: z.object({
    default: LangCode.default('km'),
    enabled: z.array(LangCode).min(1).default(['km']),
  }).refine((v) => v.enabled.includes(v.default), { message: 'default must be enabled', path: ['default'] }),

  /** 解锁规则（每部剧审核时还可以单独改免费集数 / 价格） */
  unlock: z.object({
    defaultFreeEpisodes: int(0, 50).default(5),
    defaultEpisodeCoins: int(0, 100000).default(30),
    adUnlockEpisodes: int(1, 10).default(1),
    dailyAdUnlockCap: int(0, 500).default(20),
  }),

  /** 广告位：feedEvery = 信息流每 N 条插 1 条（0 = 关闭） */
  ads: z.object({
    feedEvery: int(0, 100).default(6),
    splash: z.boolean().default(true),
    pause: z.boolean().default(false),
    rewarded: z.boolean().default(true),
    admob: z.object({
      enabled: z.boolean().default(false),
      // 广告位 ID 不是密钥，可以放这里
      rewardedUnitAndroid: z.string().max(200).default(''),
      feedUnitAndroid: z.string().max(200).default(''),
      splashUnitAndroid: z.string().max(200).default(''),
      rewardedUnitIos: z.string().max(200).default(''),
      feedUnitIos: z.string().max(200).default(''),
      splashUnitIos: z.string().max(200).default(''),
    }).default({}),
  }),

  /** 会员套餐 + 金币充值档位（商店内购的商品 ID 也在这里配） */
  store: z.object({
    vipPlans: z.array(z.object({
      id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
      days: int(1, 3660),
      usd,
      name: text,
      storeProductId: z.string().max(200).default(''),
      enabled: z.boolean().default(true),
    })).max(20).default([
      { id: 'week', days: 7, usd: 1.99, name: { km: 'VIP ប្រចាំសប្តាហ៍', zh: '周卡', en: 'Weekly VIP' }, storeProductId: '', enabled: true },
      { id: 'month', days: 30, usd: 4.99, name: { km: 'VIP ប្រចាំខែ', zh: '月卡', en: 'Monthly VIP' }, storeProductId: '', enabled: true },
    ]),
    coinPacks: z.array(z.object({
      id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
      coins: int(1, 10_000_000),
      bonus: int(0, 10_000_000).default(0),
      usd,
      storeProductId: z.string().max(200).default(''),
      enabled: z.boolean().default(true),
    })).max(30).default([
      { id: 'c100', coins: 100, bonus: 0, usd: 0.99, storeProductId: '', enabled: true },
      { id: 'c500', coins: 500, bonus: 50, usd: 4.99, storeProductId: '', enabled: true },
      { id: 'c1000', coins: 1000, bonus: 150, usd: 9.99, storeProductId: '', enabled: true },
    ]),
  }),

  /** 创作者分成（只在后台和创作者中心显示，不进 /config） */
  creator: z.object({
    unlockShare: ratio.default(0.5),
    adShare: ratio.default(0.5),
    vipPoolShare: ratio.default(0.4),
    playReward: z.object({
      enabled: z.boolean().default(false),
      usdPer1000: usd.default(0),
      minWatchSec: int(1, 600).default(10),
    }).default({}),
    /** 收益确认前的观察期（天），防刷量 / 退款 */
    holdDays: int(0, 90).default(30),
    minWithdrawUsd: usd.default(10),
  }),

  /** App 版本、公告、协议链接 */
  app: z.object({
    latestVersion: z.string().regex(/^\d+\.\d+\.\d+$/).default('1.0.0'),
    minVersion: z.string().regex(/^\d+\.\d+\.\d+$/).default('1.0.0'),
    apkUrl: z.string().max(500).default(''),
    announcement: text,
    termsUrl: z.string().max(500).default('https://soulframe.com.ai/play/terms'),
    privacyUrl: z.string().max(500).default('https://soulframe.com.ai/play/privacy'),
  }),
} as const;

export type SettingsKey = keyof typeof SettingsSchemas;
export type Settings = { [K in SettingsKey]: z.output<(typeof SettingsSchemas)[K]> };
export const SETTINGS_KEYS = Object.keys(SettingsSchemas) as SettingsKey[];

/** 默认值（空对象经过 schema 补齐） */
export function defaultsOf<K extends SettingsKey>(key: K): Settings[K] {
  return SettingsSchemas[key].parse({}) as Settings[K];
}

/** 读一组设置：数据库里存的值 + 默认值补齐；存的值不合法（比如旧版本字段）就退回默认 */
export async function getSetting<K extends SettingsKey>(db: Db, key: K): Promise<Settings[K]> {
  const row = await one<{ value: unknown }>(db, 'SELECT value FROM settings WHERE key = $1', [key]);
  if (!row) return defaultsOf(key);
  const r = SettingsSchemas[key].safeParse(row.value);
  return (r.success ? r.data : defaultsOf(key)) as Settings[K];
}

export async function getAllSettings(db: Db): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>(db, 'SELECT key, value FROM settings');
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const out = {} as Record<string, unknown>;
  for (const k of SETTINGS_KEYS) {
    const r = SettingsSchemas[k].safeParse(map.get(k) ?? {});
    out[k] = r.success ? r.data : defaultsOf(k);
  }
  return out as Settings;
}

/** 校验并保存（失败抛 zod 错误，路由层转成 VALIDATION + 出错字段） */
export async function putSetting<K extends SettingsKey>(db: Db, key: K, value: unknown, by: string | null): Promise<Settings[K]> {
  const parsed = SettingsSchemas[key].parse(value) as Settings[K];
  await db.query(
    `INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [key, JSON.stringify(parsed), by],
  );
  return parsed;
}

/** 给 App 的公开配置：不含创作者分成等后台数据 */
export function publicConfig(s: Settings) {
  return {
    languages: s.languages,
    unlock: s.unlock,
    ads: s.ads,
    store: {
      vipPlans: s.store.vipPlans.filter((p) => p.enabled).map(({ enabled: _e, ...p }) => p),
      coinPacks: s.store.coinPacks.filter((p) => p.enabled).map(({ enabled: _e, ...p }) => p),
    },
    app: s.app,
  };
}
