/** 追剧 / 点赞 / 分享（没登录先去登录；按下立即变色，失败再改回来） */
import { Share } from 'react-native';
import { router } from 'expo-router';
import { playApi } from '../../lib/play';

export const SHARE_BASE = 'https://soulframe.com.ai/play/series/';

export async function toggleFavorite(loggedIn: boolean, seriesId: string, now: boolean, apply: (on: boolean, count?: number) => void) {
  if (!loggedIn) { router.push('/login'); return; }
  apply(!now);
  try { const r = await playApi.favorite(seriesId, !now); apply(r.favorited, r.favorites); } catch { apply(now); }
}
export async function toggleLike(loggedIn: boolean, episodeId: string, now: boolean, apply: (on: boolean, count?: number) => void) {
  if (!loggedIn) { router.push('/login'); return; }
  apply(!now);
  try { const r = await playApi.like(episodeId, !now); apply(r.liked, r.likes); } catch { apply(now); }
}
export async function shareSeries(seriesId: string, title: string) {
  const url = SHARE_BASE + seriesId;
  try {
    const nav = globalThis.navigator as (Navigator & { clipboard?: Clipboard }) | undefined;
    if (typeof document !== 'undefined' && !nav?.share && nav?.clipboard) { await nav.clipboard.writeText(`${title} ${url}`); return 'copied'; }
    await Share.share({ message: `${title} ${url}`, url });
  } catch { /* 用户取消 */ }
  return 'shared';
}
