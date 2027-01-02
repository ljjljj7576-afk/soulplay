/**
 * 播放设置（存在本机）：清晰度、省流量、跳过片头片尾、倍速。
 * 清晰度 auto：省流量开 → 540P，关 → 720P（这一期最高 720P，1080P 以后再加）。
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Stream } from './play';

export type Quality = 'auto' | '360p' | '540p' | '720p';
export type Prefs = { quality: Quality; dataSaver: boolean; skipIntro: boolean; speed: number };
const DEFAULTS: Prefs = { quality: 'auto', dataSaver: true, skipIntro: true, speed: 1 };
export const QUALITIES: Quality[] = ['auto', '360p', '540p', '720p'];
export const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const KEY = 'sp.prefs.v1';

type Ctx = { prefs: Prefs; set: (p: Partial<Prefs>) => void };
const PrefsCtx = createContext<Ctx>({ prefs: DEFAULTS, set: () => {} });

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v) setPrefs({ ...DEFAULTS, ...JSON.parse(v) }); }).catch(() => {});
  }, []);
  const set = useCallback((p: Partial<Prefs>) => {
    setPrefs((old) => {
      const n = { ...old, ...p };
      AsyncStorage.setItem(KEY, JSON.stringify(n)).catch(() => {});
      return n;
    });
  }, []);
  return <PrefsCtx.Provider value={{ prefs, set }}>{children}</PrefsCtx.Provider>;
}
export const usePrefs = () => useContext(PrefsCtx);

const ORDER = ['360p', '480p', '540p', '720p'];
/** 按设置挑一路：指定的清晰度没有就取不超过它的最高一档 */
export function pickStream(streams: Stream[], p: Prefs): Stream | null {
  if (!streams.length) return null;
  const want = p.quality === 'auto' ? (p.dataSaver ? '540p' : '720p') : p.quality;
  const cap = ORDER.indexOf(want);
  const ok = streams.filter((s) => ORDER.indexOf(s.definition) <= cap);
  return (ok.length ? ok[ok.length - 1] : streams[0]) ?? null;
}
