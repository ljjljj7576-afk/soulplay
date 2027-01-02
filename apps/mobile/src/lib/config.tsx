/**
 * 远程配置：启动时读缓存立即可用，再向服务器拉最新（带 ETag）。
 * 服务器连不上时用缓存；没缓存用内置默认值，App 照样能打开。
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiGet } from './api';

export type Localized = Record<string, string>;
/** 和 SoulFrame 服务端 GET /play/config（lib/playSettings.ts）的返回一致；价格单位都是 SoulFrame 积分（1 积分 = 0.01 美元） */
export type RemoteConfig = {
  languages: { default: string; enabled: string[] };
  unlock: { defaultFreeEpisodes: number; defaultEpisodeCredits: number; adUnlockEpisodes: number; dailyAdUnlockCap: number };
  ads: { feedEvery: number; splash: boolean; pause: boolean; rewarded: boolean; admob: Record<string, string | boolean> };
  vip: { plans: { id: string; days: number; credits: number; name: Localized }[] };
  categories: { id: string; name: Localized }[];
  app: { latestVersion: string; minVersion: string; apkUrl: string; rechargeUrl: string; announcement: Localized; termsUrl: string; privacyUrl: string };
};

/** 服务器连不上、又没有缓存时用的默认值（和服务端默认值保持一致） */
export const DEFAULT_CONFIG: RemoteConfig = {
  languages: { default: 'km', enabled: ['km', 'zh', 'en'] },
  unlock: { defaultFreeEpisodes: 5, defaultEpisodeCredits: 30, adUnlockEpisodes: 1, dailyAdUnlockCap: 20 },
  ads: { feedEvery: 6, splash: true, pause: false, rewarded: true, admob: { enabled: false } },
  vip: { plans: [] },
  categories: [
    { id: 'ai_live', name: { km: 'រឿង AI តួពិត', zh: 'AI 真人剧', en: 'AI Live-action' } },
    { id: 'ai_anime', name: { km: 'រឿងគំនូរ AI', zh: 'AI 漫剧', en: 'AI Animation' } },
  ],
  app: {
    latestVersion: '1.0.0', minVersion: '1.0.0', apkUrl: '', rechargeUrl: 'https://soulframe.com.ai/ai-video/?recharge=1', announcement: {},
    termsUrl: 'https://soulframe.com.ai/play/terms', privacyUrl: 'https://soulframe.com.ai/play/privacy',
  },
};

const CACHE_KEY = 'sp.config.v2'; // v2：接入 SoulFrame 后字段变了，旧缓存作废
const Ctx = createContext<RemoteConfig>(DEFAULT_CONFIG);

export function ConfigProvider({ children }: { children: (cfg: RemoteConfig) => ReactNode }) {
  const [cfg, setCfg] = useState<RemoteConfig | null>(null);

  useEffect(() => {
    let etag: string | undefined;
    let alive = true;
    const refresh = async () => {
      try {
        const r = await apiGet<RemoteConfig>('/play/config', etag);
        if (!alive || r.notModified || !r.data) return;
        etag = r.etag;
        const merged = { ...DEFAULT_CONFIG, ...r.data };
        setCfg(merged);
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(merged)).catch(() => {});
      } catch { /* 离线：继续用缓存 */ }
    };
    AsyncStorage.getItem(CACHE_KEY)
      .then((v) => { if (alive) setCfg((c) => c ?? (v ? { ...DEFAULT_CONFIG, ...JSON.parse(v) } : DEFAULT_CONFIG)); })
      .catch(() => alive && setCfg((c) => c ?? DEFAULT_CONFIG))
      .finally(refresh);
    // 回到前台时再拉一次：后台改了设置，用户不用重开 App
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => { alive = false; sub.remove(); };
  }, []);

  if (!cfg) return null;
  return <Ctx.Provider value={cfg}>{children(cfg)}</Ctx.Provider>;
}

export const useConfig = () => useContext(Ctx);

/** a < b ? */
export function versionLess(a: string, b: string) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  return false;
}
