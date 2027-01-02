/**
 * 登录状态：用 SoulFrame 账号登录（和 SoulFrame 网页是同一个账号、同一个钱包）。
 * 登录凭证存在手机的加密存储（见 lib/tokenStore.ts），启动时读出并校验一次；凭证失效（401）自动退出。
 * 积分余额：回到前台时自动刷新（比如用户去充值网页付完款回来）。
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, ApiError, setAuthToken } from './api';
import { tokenStore } from './tokenStore';

/** SoulFrame GET /me 返回的字段（App 只用到这些） */
export type Me = { id: string; email: string; displayName: string | null; roles: string[]; status: string };
type Pot = { available: number; held: number };
/** SoulFrame GET /wallets：paid 充值积分、earnings 收益积分、bonus 赠送积分（赠送的只能在 SoulFrame 生成视频，不能看短剧） */
export type Wallets = { paid: Pot; earnings: Pot; bonus: Pot };

const KEY = 'sp.token';
type Ctx = {
  me: Me | null;
  ready: boolean;
  wallets: Wallets | null;
  sendCode: (email: string, lang: string) => Promise<{ devCode?: string }>;
  login: (email: string, code: string) => Promise<Me>;
  logout: () => Promise<void>;
  rename: (displayName: string) => Promise<void>;
  refreshWallets: () => Promise<void>;
};
const SessionCtx = createContext<Ctx | null>(null);

/** 短剧可用积分 = 充值 + 收益（不含赠送） */
export const playableCredits = (w: Wallets | null) => (w ? w.paid.available + w.earnings.available : 0);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [wallets, setWallets] = useState<Wallets | null>(null);
  const [ready, setReady] = useState(false);

  const clear = useCallback(async () => {
    setAuthToken(null);
    await tokenStore.remove(KEY).catch(() => {});
    setMe(null); setWallets(null);
  }, []);

  const refreshWallets = useCallback(async () => {
    try { setWallets(await api.get<Wallets>('/wallets')); } catch (e) {
      if (e instanceof ApiError && e.status === 401) await clear();
    }
  }, [clear]);

  useEffect(() => {
    (async () => {
      try {
        const t = await tokenStore.get(KEY);
        if (t) {
          setAuthToken(t);
          try { setMe(await api.get<Me>('/me')); refreshWallets(); } catch (e) {
            // 只有明确失效才清掉；断网时保留凭证，下次再试
            if (e instanceof ApiError && e.status === 401) await clear();
          }
        }
      } finally { setReady(true); }
    })();
  }, [clear, refreshWallets]);

  useEffect(() => {
    if (!me) return;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refreshWallets(); });
    return () => sub.remove();
  }, [me, refreshWallets]);

  const sendCode = useCallback((email: string, lang: string) => api.post<{ devCode?: string }>('/auth/email-code', { email, lang }), []);

  const login = useCallback(async (email: string, code: string) => {
    const r = await api.post<{ accessToken: string; me: Me }>('/auth/email-login', { email, code, client: 'app' });
    if (!r.accessToken) throw new ApiError('INTERNAL', 'errors.internal', 500);
    await tokenStore.set(KEY, r.accessToken);
    setAuthToken(r.accessToken);
    setMe(r.me);
    refreshWallets();
    return r.me;
  }, [refreshWallets]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* 离线也照样退出 */ }
    await clear();
  }, [clear]);

  const rename = useCallback(async (displayName: string) => {
    setMe(await api.patch<Me>('/me/profile', { displayName }));
  }, []);

  return <SessionCtx.Provider value={{ me, ready, wallets, sendCode, login, logout, rename, refreshWallets }}>{children}</SessionCtx.Provider>;
}

export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}
