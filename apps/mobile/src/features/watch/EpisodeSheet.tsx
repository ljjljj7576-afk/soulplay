/** 选集面板：每 30 集一段；正在看 / 已看 / 可看 / 锁定 四种样子 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import type { Episode, Series } from '../../lib/play';
import { colors } from '../../lib/theme';

const SPAN = 30;

export function EpisodeSheet({ open, onClose, series, episodes, current, watched, onPick }: {
  open: boolean; onClose: () => void; series: Series; episodes: Episode[]; current: number | null; watched: number; onPick: (e: Episode) => void;
}) {
  const { t, lang } = useI18n();
  const ranges = useMemo(() => {
    const out: [number, number][] = [];
    for (let a = 1; a <= Math.max(1, episodes.length); a += SPAN) out.push([a, Math.min(episodes.length, a + SPAN - 1)]);
    return out;
  }, [episodes.length]);
  const [range, setRange] = useState(0);
  useEffect(() => { if (open && current) setRange(Math.floor((current - 1) / SPAN)); }, [open, current]);
  const [a, b] = ranges[Math.min(range, ranges.length - 1)] ?? [1, 0];
  const firstLocked = episodes.find((e) => e.locked);

  return (
    <Sheet open={open} onClose={onClose}>
      <View style={st.head}>
        <Cover uri={series.coverUrl} title={pickText(series.title, lang)} style={st.cover} radius={6} />
        <View style={{ flex: 1 }}>
          <Txt bold size={16} numberOfLines={1}>{pickText(series.title, lang)}</Txt>
          <Txt size={12} color={colors.sub}>
            {t(series.completed ? 'series.allEps' : 'series.updatedTo', { n: series.completed ? series.totalEpisodes : series.episodeCount })}
            {series.freeEpisodes > 0 ? ` · ${t('series.freeFirst', { n: series.freeEpisodes })}` : ''}
          </Txt>
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('common.close')}><Icon name="close" size={22} color={colors.sub} /></Pressable>
      </View>
      {ranges.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingVertical: 6 }}>
          {ranges.map(([x, y], i) => (
            <Pressable key={x} onPress={() => setRange(i)}>
              <Txt bold={i === range} size={14} color={i === range ? colors.text : colors.sub}>{x}-{y}</Txt>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <ScrollView style={{ marginTop: 8 }} contentContainerStyle={st.grid}>
        {episodes.slice(a - 1, b).map((e) => {
          const playing = e.idx === current;
          const done = !playing && e.idx < watched;
          return (
            <Pressable key={e.id} onPress={() => onPick(e)}
              style={[st.ep, playing ? st.epPlay : done ? st.epDone : e.locked ? st.epLock : st.epFree]}
              accessibilityLabel={t('feed.episode', { n: e.idx }) + (e.locked ? ` · ${t('player.locked')}` : '')}>
              <Txt bold={playing} size={15} color={playing ? '#fff' : done ? '#a9a6b5' : e.locked ? colors.dim : colors.text}>{e.idx}</Txt>
              {e.locked && <View style={st.lockTag}><Icon name="lock" size={10} color={colors.gold} /></View>}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={st.legend}>
        <View style={st.legendItem}><View style={[st.dot, { backgroundColor: colors.brand }]} /><Txt size={11} color={colors.sub}>{t('eps.playing')}</Txt></View>
        <View style={st.legendItem}><View style={[st.dot, { backgroundColor: '#2b2a35' }]} /><Txt size={11} color={colors.sub}>{t('eps.watched')}</Txt></View>
        <View style={st.legendItem}><View style={[st.dot, { borderWidth: 1, borderColor: '#4a4957' }]} /><Txt size={11} color={colors.sub}>{t('eps.free')}</Txt></View>
        <View style={st.legendItem}><Icon name="lock" size={11} color={colors.gold} /><Txt size={11} color={colors.sub}>{t('eps.locked')}</Txt></View>
      </View>
      {firstLocked && (
        <View style={st.unlock}>
          <View style={{ flex: 1 }}>
            <Txt bold size={13}>{t('eps.lockFrom', { n: firstLocked.idx })}</Txt>
            <Txt size={11} color={colors.sub}>{t('eps.lockHow', { n: series.episodeCredits })}</Txt>
          </View>
          <View style={st.soon}><Txt bold size={12} color={colors.gold}>{t('common.soon')}</Txt></View>
        </View>
      )}
    </Sheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  cover: { width: 40, height: 56 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  ep: { width: '18.4%', height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  epPlay: { backgroundColor: colors.brand },
  epDone: { backgroundColor: '#2b2a35' },
  epLock: { backgroundColor: colors.card2 },
  epFree: { backgroundColor: colors.card2, borderWidth: 1, borderColor: '#4a4957' },
  lockTag: { position: 'absolute', top: 4, right: 5 },
  legend: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', paddingVertical: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  unlock: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card2, borderRadius: 12, padding: 12, marginTop: 4 },
  soon: { borderWidth: 1, borderColor: colors.gold, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 3 },
});
