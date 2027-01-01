/**
 * 登录状态：凭证存在手机的加密存储（expo-secure-store），启动时读出并校验一次。
 * 凭证失效（401）自动退出。
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, ApiError, setAuthToken } from './api';

export type Me = { id: number; email: string | null; nickname: string; lang: string; roles: string[] };

const KEY = 'sp.token';
type Ctx = {
  me: Me | null;
  ready: boolean;
  sendCode: (email: string, lang: string) => Promise<{ devCode?: string }>;
  login: (email: string, code: string, lang: string) => Promise<Me>;
  logout: () => Promise<void>;
  update: (patch: { nickname?: string; lang?: string }) => Promise<void>;
};
const SessionCtx = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const t = await SecureStore.getItemAsync(KEY);
        if (t) {
          setAuthToken(t);
          try { setMe(await api.get<Me>('/me')); } catch (e) {
            // 只有明确失效才清掉；断网时保留凭证，下次再试
            if (e instanceof ApiError && e.status === 401) { setAuthToken(null); await SecureStore.deleteItemAsync(KEY); }
          }
        }
      } finally { setReady(true); }
    })();
  }, []);

  const sendCode = useCallback((email: string, lang: string) => api.post<{ devCode?: string }>('/auth/email-code', { email, lang }), []);

  const login = useCallback(async (email: string, code: string, lang: string) => {
    const r = await api.post<{ token: string; me: Me }>('/auth/email-login', { email, code, client: 'app', lang });
    await SecureStore.setItemAsync(KEY, r.token);
    setAuthToken(r.token);
    setMe(r.me);
    return r.me;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* 离线也照样退出 */ }
    setAuthToken(null);
    await SecureStore.deleteItemAsync(KEY);
    setMe(null);
  }, []);

  const update = useCallback(async (patch: { nickname?: string; lang?: string }) => {
    setMe(await api.patch<Me>('/me', patch));
  }, []);

  return <SessionCtx.Provider value={{ me, ready, sendCode, login, logout, update }}>{children}</SessionCtx.Provider>;
}

export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}
