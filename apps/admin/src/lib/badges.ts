/** 菜单红点：每 20 秒拉一次 /admin/badges（页面在后台时不拉），和 SoulFrame 后台同样的规则 */
import { useEffect, useState } from 'react';
import { api } from './api';

export type Badges = { counts: Record<string, number>; total: number };
const EMPTY: Badges = { counts: {}, total: 0 };

export function useBadges(enabled: boolean) {
  const [b, setB] = useState<Badges>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = () => {
      if (document.hidden) return;
      api.get<Badges>('/admin/badges').then((r) => alive && setB(r)).catch(() => {});
    };
    tick();
    const id = setInterval(tick, 20_000);
    const onVis = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('sp:badges-refresh', tick);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('sp:badges-refresh', tick); };
  }, [enabled]);
  return b;
}
