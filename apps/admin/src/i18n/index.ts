/**
 * 后台三语：中文 / English / ខ្មែរ。key 以 zh.ts 为准，scripts/check-i18n.mjs 检查三份一致。
 */
import { useSyncExternalStore } from 'react';
import zh from './zh';
import en from './en';
import km from './km';

export type Lang = 'zh' | 'en' | 'km';
const dicts: Record<Lang, Record<string, string>> = { zh, en, km };
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'zh', name: '中文' }, { code: 'en', name: 'English' }, { code: 'km', name: 'ខ្មែរ' },
];

const KEY = 'sp.admin.lang';
let current: Lang = (() => {
  try { const v = localStorage.getItem(KEY); if (v === 'zh' || v === 'en' || v === 'km') return v; } catch { /* */ }
  return 'zh';
})();
const subs = new Set<() => void>();

export function setLang(l: Lang) {
  current = l;
  try { localStorage.setItem(KEY, l); } catch { /* */ }
  document.documentElement.lang = l;
  subs.forEach((f) => f());
}

export function t(key: string, vars?: Record<string, string | number>) {
  let s = dicts[current][key] ?? dicts.zh[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** 组件里用：语言变化时重新渲染 */
export function useLang() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
}
