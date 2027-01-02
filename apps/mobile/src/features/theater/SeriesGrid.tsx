/** 3 列封面网格（剧场分类、相关推荐、搜索结果、我的） */
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Cover } from '../../components/Cover';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import type { Series } from '../../lib/play';
import { useAppSize } from '../../lib/layout';
import { colors } from '../../lib/theme';

export type GridExtra = { sub?: string; badge?: string; onPress?: () => void; onLongPress?: () => void; selected?: boolean; dim?: boolean };

export function useGridWidth(padding = 32, cols = 3, gap = 10) {
  const { width } = useAppSize();
  const w = Math.min(width, 720);
  return Math.floor((w - padding - gap * (cols - 1)) / cols);
}

export function SeriesGrid({ items, extra, replace }: { items: Series[]; extra?: (s: Series) => GridExtra; replace?: boolean }) {
  const { t, lang } = useI18n();
  const w = useGridWidth();
  return (
    <View style={st.grid}>
      {items.map((s) => {
        const x = extra?.(s) ?? {};
        const title = pickText(s.title, lang);
        const open = x.onPress ?? (() => (replace ? router.replace : router.push)({ pathname: '/series/[id]', params: { id: s.id } }));
        return (
          <Pressable key={s.id} style={{ width: w, opacity: x.dim ? 0.5 : 1 }} onPress={open} onLongPress={x.onLongPress} accessibilityLabel={title}>
            <Cover uri={s.coverUrl} title={title} style={{ width: w, height: Math.round(w * 4 / 3) }} radius={8}>
              {x.badge && <View style={st.badge}><Txt size={10} bold>{x.badge}</Txt></View>}
              <View style={st.count}><Txt size={10} color="#eee">{t(s.completed ? 'series.allEps' : 'series.updatedTo', { n: s.completed ? s.totalEpisodes : s.episodeCount })}</Txt></View>
              {x.selected !== undefined && (
                <View style={[st.check, x.selected && { backgroundColor: colors.brand, borderColor: colors.brand }]} />
              )}
            </Cover>
            <Txt size={13} numberOfLines={2} style={{ marginTop: 4 }}>{title}</Txt>
            {!!x.sub && <Txt size={11} color={colors.sub} numberOfLines={1}>{x.sub}</Txt>}
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, rowGap: 14 },
  badge: { position: 'absolute', top: 0, left: 0, backgroundColor: colors.brand, borderBottomRightRadius: 8, paddingHorizontal: 6 },
  count: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0,0,0,0.45)' },
  check: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#fff', backgroundColor: 'rgba(0,0,0,0.3)' },
});
