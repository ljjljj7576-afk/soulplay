/** 接口请求。地址在 app.json → extra.apiBase（开发时可用环境变量 EXPO_PUBLIC_API_BASE 覆盖） */
import Constants from 'expo-constants';

export const API_BASE: string =
  process.env.EXPO_PUBLIC_API_BASE || (Constants.expoConfig?.extra?.apiBase as string) || 'https://play-api.soulframe.com.ai/api/v1';

export class ApiError extends Error {
  constructor(public code: string, public messageKey: string, public status: number) { super(code); }
}

export async function apiGet<T>(path: string, etag?: string): Promise<{ data?: T; etag?: string; notModified?: boolean }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(API_BASE + path, { headers: etag ? { 'If-None-Match': etag } : {}, signal: ctrl.signal });
    if (res.status === 304) return { notModified: true, etag };
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const e = body?.error ?? {};
      throw new ApiError(e.code ?? 'HTTP_' + res.status, e.message_key ?? 'errors.internal', res.status);
    }
    return { data: body as T, etag: res.headers.get('etag') ?? undefined };
  } finally {
    clearTimeout(timer);
  }
}
