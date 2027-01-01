/**
 * 后台接口请求。本机开发走 Vite 代理（/api/v1）；正式环境走 play-api 子域名。
 * 可用 VITE_API_BASE 覆盖。登录凭证存 localStorage（后台会话 12 小时过期）。
 */
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
export const API_BASE: string = import.meta.env.VITE_API_BASE || (isLocal ? '/api/v1' : 'https://play-api.soulframe.com.ai/api/v1');

const TOKEN_KEY = 'sp.admin.token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t: string | null) => {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* 隐私模式 */ }
};

export class ApiError extends Error {
  constructor(public code: string, public messageKey: string, public status: number, public details?: Record<string, unknown>) { super(code); }
}

/** 401 时通知 App 回到登录页 */
export const UNAUTH_EVENT = 'sp:unauth';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(API_BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('NETWORK', 'errors.network', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error ?? {};
    if (res.status === 401) window.dispatchEvent(new Event(UNAUTH_EVENT));
    throw new ApiError(e.code ?? `HTTP_${res.status}`, e.message_key ?? 'errors.internal', res.status, e.details);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b: unknown = {}) => request<T>('POST', p, b),
  put: <T>(p: string, b: unknown) => request<T>('PUT', p, b),
};

export type Me = { id: number; email: string; nickname: string; lang: string; roles: string[]; perms: string[] };
