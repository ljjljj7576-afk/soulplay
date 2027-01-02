/** 剧详情：大图 + 剧名 / 标签 / 榜单 + 继续看 / 追剧 + 简介 + 选集 + 看过的人还在看 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import { useConfig } from '../../lib/config';
import { compact, playApi, useLoad } from '../../lib/play';
import { useSession } from '../../lib/session';
import { useAppSize } from '../../lib/layout';
import { colors } from '../../lib/theme';
import { EpisodeSheet } from '../../features/watch/EpisodeSheet';
import { toggleFavorite } from '../../features/watch/actions';
import { SeriesGrid } from '../../features/theater/SeriesGrid';

export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const cfg = useConfig();
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const { width } = useAppSize();
  const { data, setData, error, reload } = useLoad(() => playApi.series(id), [id, me?.id]);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);

  if (!data) {
    return (
      <View style={[st.fill, st.center]}>
        {error ? (<><Txt color={colors.sub}>{t(error.messageKey)}</Txt><Pressable style={st.btn} onPress={() => void reload()}><Txt bold>{t('common.retry')}</Txt></Pressable></>)
          : <ActivityIndicator color="#fff" />}
      </View>
    );
  }
  const { series, episodes, me: mine } = data;
  const title = pickText(series.title, lang);
  const h = mine.history;
  const cat = cfg.categories.find((c) => c.id === series.category);
  const watch = (idx: number, at = 0) => router.push({ pathname: '/watch/[id]', params: { id: series.id, ep: String(idx), t: String(Math.floor(at)) } });
  const bannerH = Math.round(Math.min(width, 700) * 0.62);

  return (
    <View style={st.fill}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Cover uri={series.bannerUrl ?? series.coverUrl} title={title} radius={0} style={{ height: bannerH }}>
          <View style={st.bannerShade} />
        </Cover>
        <View style={st.body}>
          <View style={st.headRow}>
            <Cover uri={series.coverUrl} title={title} style={st.poster} radius={8} />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt bold size={19} numberOfLines={2}>{title}</Txt>
              <Txt size={12} color={colors.sub}>
                {[cat ? pickText(cat.name, lang) : null, ...series.tags.slice(0, 2), t('series.totalN', { n: series.totalEpisodes }), t(series.completed ? 'series.completed' : 'series.ongoing')].filter(Boolean).join(' · ')}
              </Txt>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {series.hotRank && <View style={st.rank}><Icon name="fire" size={12} color={colors.gold} /><Txt size={11} color={colors.gold}>{t('rank.hotNo', { n: series.hotRank })}</Txt></View>}
                <View style={st.rank}><Txt size={11} color={colors.sub}>{t('series.plays', { n: compact(series.stats.plays, lang) })}</Txt></View>
              </View>
            </View>
          </View>

          <View style={st.actions}>
            <Pressable style={st.primary} onPress={() => (h ? watch(h.episodeIdx, h.ended ? 0 : h.positionSec) : watch(1))}>
              <Icon name="play" size={18} />
              <Txt bold size={15}>{h ? t('series.continue', { n: h.episodeIdx }) : t('series.startWatch')}</Txt>
            </Pressable>
            <Pressable style={[st.secondary, mine.favorited && { borderColor: colors.gold }]}
              onPress={() => toggleFavorite(!!me, series.id, mine.favorited, (on) => setData((d) => d && ({ ...d, me: { ...d.me, favorited: on } })))}>
              <Icon name={mine.favorited ? 'starFill' : 'star'} size={18} color={mine.favorited ? colors.gold : '#fff'} />
              <Txt size={14} color={mine.favorited ? colors.gold : colors.text}>{mine.favorited ? t('feed.followed') : t('feed.follow')}</Txt>
            </Pressable>
          </View>

          {!!pickText(series.synopsis, lang) && (
            <Pressable onPress={() => setMore((m) => !m)}>
              <Txt size={14} color="#d8d6df" numberOfLines={more ? undefined : 3}>{pickText(series.synopsis, lang)}</Txt>
            </Pressable>
          )}
          {series.aiGenerated && <Txt size={11} color={colors.dim}>{t('feed.aiMade')}</Txt>}

          <Pressable style={st.sectionHead} onPress={() => setSheet(true)}>
            <Txt bold size={16}>{t('feed.episodes')}</Txt>
            <Txt size={13} color={colors.sub}>{t('series.allEpsMore', { n: episodes.length })} ›</Txt>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {episodes.map((e) => {
              const now = h?.episodeIdx === e.idx;
              return (
                <Pressable key={e.id} onPress={() => watch(e.idx)} style={[st.ep, now && { backgroundColor: colors.brand }, e.locked && { opacity: 0.6 }]}>
                  <Txt bold={now} size={15}>{e.idx}</Txt>
                  {e.locked && <View style={{ position: 'absolute', top: 3, right: 4 }}><Icon name="lock" size={10} color={colors.gold} /></View>}
                </Pressable>
              );
            })}
          </ScrollView>

          {data.related.length > 0 && (
            <>
              <Txt bold size={16} style={{ marginTop: 18 }}>{t('series.related')}</Txt>
              <SeriesGrid items={data.related} replace />
            </>
          )}
        </View>
      </ScrollView>

      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={[st.back, { top: insets.top + 6 }]} hitSlop={10} accessibilityLabel={t('common.back')}>
        <Icon name="back" size={22} />
      </Pressable>

      <EpisodeSheet open={sheet} onClose={() => setSheet(false)} series={series} episodes={episodes} current={h?.episodeIdx ?? null}
        watched={h?.episodeIdx ?? 0} onPick={(e) => { setSheet(false); watch(e.idx); }} />
    </View>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  btn: { backgroundColor: colors.brand, borderRadius: 22, paddingHorizontal: 24, paddingVertical: 8 },
  bannerShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(11,11,16,0.35)' },
  body: { paddingHorizontal: 16, gap: 12, marginTop: -56 },
  headRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  poster: { width: 96, height: 136, borderWidth: 2, borderColor: colors.bg },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.card2, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  primary: { flex: 1, height: 44, borderRadius: 22, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secondary: { height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  ep: { width: 52, height: 44, borderRadius: 10, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', left: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
});
