/**
 * 短剧接口（SoulFrame 服务端 routes/play.ts）。游客能看免费集；追剧、点赞、历史要登录。
 * 这一期超过免费集数的都锁着（locked = true，App 显示「即将开放」）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';

export type Localized = Record<string, string>;
export type Series = {
  id: string; title: Localized; synopsis: Localized; category: string | null; tags: string[];
  orientation: 'portrait' | 'landscape'; aiGenerated: boolean; coverUrl: string | null; bannerUrl: string | null;
  completed: boolean; episodeCount: number; totalEpisodes: number; freeEpisodes: number; episodeCredits: number;
  skipIntroSec: number; skipOutroSec: number; stats: { plays: number; favorites: number; likes: number };
  hotRank: number | null; publishedAt: string | null;
};
export type Episode = { id: string; idx: number; title: Localized; durationSec: number | null; likes: number; locked: boolean };
export type History = { episodeIdx: number; positionSec: number; ended: boolean; updatedAt: string };
export type MeState = { favorited: boolean; history: History | null };
export type FeedItem = { series: Series; episode: Episode & { liked: boolean }; startAt: number; me: MeState };
export type Stream = { definition: string; url: string; width: number; height: number; bitrate: number };
export type PlayInfo = { episodeId: string; streams: Stream[]; durationSec: number | null; expiresAt: string };
export type SeriesDetail = { series: Series; episodes: Episode[]; me: MeState & { likedEpisodeIds: string[] }; related: Series[] };
export type Theater = { banners: Series[]; hot: Series[]; new: Series[]; favorites: Series[]; categories: { id: string; name: Localized; items: Series[] }[] };
export type HistoryItem = { series: Series; episodeIdx: number; positionSec: number; ended: boolean; finished: boolean; updatedAt: string };
export type Page<T> = { items: T[]; page: number; total?: number; hasMore?: boolean };

export const playApi = {
  feed: (tab: string, page: number) => api.get<Page<FeedItem>>(`/play/feed?tab=${encodeURIComponent(tab)}&page=${page}`),
  theater: () => api.get<Theater>('/play/theater'),
  list: (p: { category?: string; sort?: string; q?: string; page?: number }) => {
    const qs = Object.entries(p).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
    return api.get<Page<Series>>(`/play/series?${qs}`);
  },
  series: (id: string) => api.get<SeriesDetail>(`/play/series/${id}`),
  play: (episodeId: string) => api.get<PlayInfo>(`/play/episodes/${episodeId}/play`),
  progress: (episodeId: string, body: { positionSec: number; start?: boolean; ended?: boolean; history?: boolean }) =>
    api.post<null>(`/play/episodes/${episodeId}/progress`, body).catch(() => null),
  favorite: (seriesId: string, on: boolean) =>
    (on ? api.put : api.del)<{ favorited: boolean; favorites: number }>(`/play/series/${seriesId}/favorite`),
  like: (episodeId: string, on: boolean) =>
    (on ? api.put : api.del)<{ liked: boolean; likes: number }>(`/play/episodes/${episodeId}/like`),
  history: (filter: string, page: number) => api.get<Page<HistoryItem>>(`/play/me/history?filter=${filter}&page=${page}`),
  removeHistory: (seriesIds?: string[]) => api.post<null>('/play/me/history/remove', seriesIds ? { seriesIds } : {}),
  favorites: (page: number) => api.get<Page<{ series: Series; history: History | null }>>(`/play/me/favorites?page=${page}`),
  likes: (page: number) => api.get<Page<{ series: Series; likedEpisodes: number }>>(`/play/me/likes?page=${page}`),
};

/** 简单的「加载一次 + 可刷新」 */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true); setError(null);
    try { const d = await fn(); if (my === seq.current) setData(d); } catch (e) {
      if (my === seq.current) setError(e instanceof ApiError ? e : new ApiError('INTERNAL', 'errors.internal', 0));
    } finally { if (my === seq.current) setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, error, loading, reload };
}

/** 分页列表：滚到底加载下一页 */
export function usePaged<T>(fn: (page: number) => Promise<Page<T>>, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const seq = useRef(0);
  const load = useCallback(async (p: number) => {
    const my = ++seq.current;
    setLoading(true); setError(null);
    try {
      const r = await fn(p);
      if (my !== seq.current) return;
      setItems((old) => (p === 0 ? r.items : [...old, ...r.items]));
      setPage(p);
      setMore(r.hasMore ?? (r.total !== undefined ? (p + 1) * 24 < r.total : r.items.length > 0));
    } catch (e) { if (my === seq.current) setError(e instanceof ApiError ? e : new ApiError('INTERNAL', 'errors.internal', 0)); }
    finally { if (my === seq.current) setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { setItems([]); setMore(true); void load(0); }, [load]);
  const next = useCallback(() => { if (!loading && more && !error) void load(page + 1); }, [loading, more, error, load, page]);
  return { items, setItems, loading, error, more, refresh: () => load(0), next };
}

/** 数字缩写：中文 / 高棉语用「万」，英文用 K / M */
export function compact(n: number, lang: string): string {
  const r = (x: number) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toString();
  if (lang === 'zh' || lang === 'km') {
    const wan = lang === 'zh' ? '万' : ' ម៉ឺន', yi = lang === 'zh' ? '亿' : ' រយលាន';
    if (n >= 1e8) return r(n / 1e8) + yi;
    if (n >= 1e4) return r(n / 1e4) + wan;
    return n.toLocaleString('en-US');
  }
  if (n >= 1e6) return `${r(n / 1e6)}M`;
  if (n >= 1e3) return `${r(n / 1e3)}K`;
  return String(n);
}

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const mm = String(m).padStart(2, '0'), ss = String(x).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};
