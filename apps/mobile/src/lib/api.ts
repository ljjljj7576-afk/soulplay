/** 接口请求。地址在 app.json → extra.apiBase（开发时可用环境变量 EXPO_PUBLIC_API_BASE 覆盖） */
import Constants from 'expo-constants';

export const API_BASE: string =
  process.env.EXPO_PUBLIC_API_BASE || (Constants.expoConfig?.extra?.apiBase as string) || 'https://play-api.soulframe.com.ai/api/v1';

export class ApiError extends Error {
  constructor(public code: string, public messageKey: string, public status: number, public details?: Record<string, unknown>) { super(code); }
}

/** 登录凭证由 session.tsx 设置；所有请求自动带上 */
let authToken: string | null = null;
export const setAuthToken = (t: string | null) => { authToken = t; };

async function request(method: string, path: string, body?: unknown, extra: Record<string, string> = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const headers: Record<string, string> = { ...extra };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return await fetch(API_BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl.signal });
  } catch {
    throw new ApiError('NETWORK', 'common.offline', 0);
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(res: Response): Promise<T> {
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error ?? {};
    throw new ApiError(e.code ?? 'HTTP_' + res.status, e.message_key ?? 'errors.internal', res.status, e.details);
  }
  return body as T;
}

export async function apiGet<T>(path: string, etag?: string): Promise<{ data?: T; etag?: string; notModified?: boolean }> {
  const res = await request('GET', path, undefined, etag ? { 'If-None-Match': etag } : {});
  if (res.status === 304) return { notModified: true, etag };
  return { data: await parse<T>(res), etag: res.headers.get('etag') ?? undefined };
}

export const api = {
  get: async <T>(path: string) => parse<T>(await request('GET', path)),
  post: async <T>(path: string, body?: unknown) => parse<T>(await request('POST', path, body ?? {})),
  patch: async <T>(path: string, body: unknown) => parse<T>(await request('PATCH', path, body)),
  put: async <T>(path: string) => parse<T>(await request('PUT', path)),
  del: async <T>(path: string) => parse<T>(await request('DELETE', path)),
};
