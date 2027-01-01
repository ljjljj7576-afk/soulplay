/**
 * 多语言：默认高棉语，中文 / 英文已预留。
 * 加新语言：在 dicts 里加一个词典文件 + 在后台「语言」里开启，不用改其他代码。
 * 缺词自动回退到高棉语；词典 key 一致性由 scripts/check-i18n.mjs 检查。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import km from './km';
import zh from './zh';
import en from './en';

export type Dict = Record<string, string>;
export const dicts: Record<string, Dict> = { km, zh, en };
export const FALLBACK = 'km';
const STORE_KEY = 'sp.lang';

/** 语言自己的名字（语言选择器里显示） */
export const LANG_NAMES: Record<string, string> = { km: 'ភាសាខ្មែរ', zh: '中文', en: 'English' };

export function translate(lang: string, key: string, vars?: Record<string, string | number>): string {
  let s = dicts[lang]?.[key] ?? dicts[FALLBACK][key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** 从多语言字段（{"km": "...", "zh": "..."}）里挑当前语言，缺了回退默认语言 */
export function pickText(field: Record<string, string> | undefined, lang: string, fallback = FALLBACK): string {
  if (!field) return '';
  return field[lang] || field[fallback] || Object.values(field)[0] || '';
}

type Ctx = { lang: string; setLang: (l: string) => void; t: typeof translate extends (l: string, ...a: infer A) => string ? (...a: A) => string : never };
const I18nCtx = createContext<Ctx | null>(null);

/** enabled = 后台开启的语言；第一次打开：系统语言在 enabled 里就用系统语言，否则用后台默认语言 */
export function I18nProvider({ children, enabled, defaultLang }: { children: ReactNode; enabled: string[]; defaultLang: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY).then((v) => { setChosen(v); setReady(true); }).catch(() => setReady(true));
  }, []);

  const lang = useMemo(() => {
    const ok = (l: string | null | undefined) => !!l && enabled.includes(l) && !!dicts[l];
    if (ok(chosen)) return chosen as string;
    const sys = getLocales()[0]?.languageCode;
    if (!chosen && ok(sys)) return sys as string;
    return ok(defaultLang) ? defaultLang : FALLBACK;
  }, [chosen, enabled, defaultLang]);

  const setLang = useCallback((l: string) => {
    setChosen(l);
    AsyncStorage.setItem(STORE_KEY, l).catch(() => {});
  }, []);
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);

  if (!ready) return null;
  return <I18nCtx.Provider value={{ lang, setLang, t }}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('useI18n outside I18nProvider');
  return c;
}
