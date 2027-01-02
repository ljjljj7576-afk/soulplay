/**
 * 看剧：一部剧的所有集上下滑动（一屏一集），看完自动下一集。
 * 参数 ep = 从第几集开始，t = 从第几秒开始。锁着的集显示「即将开放」。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View, useWindowDimensions, type ListViewToken } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fade } from '../../components/Fade';
import { Icon, type IconName } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import { compact, playApi, useLoad, type Episode } from '../../lib/play';
import { usePrefs } from '../../lib/prefs';
import { useSession } from '../../lib/session';
import { colors } from '../../lib/theme';
import { PlayerCore, type PlayerCoreHandle } from '../../features/player/PlayerCore';
import { EpisodeSheet } from '../../features/watch/EpisodeSheet';
import { SettingsSheet, type Sleep } from '../../features/watch/SettingsSheet';
import { shareSeries, toggleFavorite, toggleLike } from '../../features/watch/actions';

export default function WatchScreen() {
  const { id, ep, t: t0 } = useLocalSearchParams<{ id: string; ep?: string; t?: string }>();
  const { t, lang } = useI18n();
  const { me } = useSession();
  const { prefs } = usePrefs();
  const insets = useSafeAreaInsets();
  const { height: h } = useWindowDimensions();
  const focused = useIsFocused();
  const { data, setData, error, reload } = useLoad(() => playApi.series(id), [id, me?.id]);
  const startIdx = Math.max(1, Number(ep) || 1);
  const [active, setActive] = useState(startIdx - 1);
  const [sheet, setSheet] = useState<'eps' | 'settings' | null>(null);
  const [sleep, setSleep] = useState<Sleep>('off');
  const [slept, setSlept] = useState(false);
  const list = useRef<FlatList<Episode>>(null);
  const players = useRef(new Map<number, PlayerCoreHandle>());

  // 睡眠定时（分钟）
  useEffect(() => {
    if (typeof sleep !== 'number') return;
    const timer = setTimeout(() => { setSlept(true); setSleep('off'); }, sleep * 60_000);
    return () => clearTimeout(timer);
  }, [sleep]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const v = viewableItems.find((x) => x.isViewable);
    if (v?.index != null) setActive(v.index);
  }).current;

  const eps = data?.episodes ?? [];
  const cur = eps[active];
  const series = data?.series;
  const liked = useMemo(() => new Set(data?.me.likedEpisodeIds ?? []), [data]);
  const go = (i: number) => { if (i >= 0 && i < eps.length) { list.current?.scrollToIndex({ index: i, animated: true }); setActive(i); } };

  if (!data || !series) {
    return (
      <View style={[st.fill, st.center]}>
        {error ? (
          <>
            <Txt color={colors.sub}>{t(error.messageKey)}</Txt>
            <Pressable style={st.btn} onPress={() => void reload()}><Txt bold>{t('common.retry')}</Txt></Pressable>
            <Pressable onPress={() => router.back()}><Txt color={colors.sub}>{t('common.back')}</Txt></Pressable>
          </>
        ) : <ActivityIndicator color="#fff" />}
      </View>
    );
  }
  const title = pickText(series.title, lang);
  const landscape = series.orientation === 'landscape';
  const isLiked = !!cur && liked.has(cur.id);

  return (
    <View style={st.fill}>
      <FlatList
        ref={list}
        data={eps}
        keyExtractor={(e) => e.id}
        initialScrollIndex={Math.min(startIdx - 1, Math.max(0, eps.length - 1))}
        getItemLayout={(_, i) => ({ length: h, offset: h * i, index: i })}
        renderItem={({ item, index }) => (
          <View style={{ height: h }}>
            <PlayerCore
              ref={(r) => { if (r) players.current.set(index, r); else players.current.delete(index); }}
              series={series} episode={item} active={focused && index === active} near={Math.abs(index - active) === 1}
              hold={!!sheet || slept} startAt={index === startIdx - 1 ? Number(t0) || 0 : 0}
              barBottom={insets.bottom + 56} showTimes
              onEnded={() => {
                if (sleep === 'ep') { setSlept(true); setSleep('off'); return; }
                go(index + 1);
              }}
              lockedExtra={<Pressable style={st.lockBtn} onPress={() => setSheet('eps')}><Txt bold size={13}>{t('feed.episodes')}</Txt></Pressable>}
            />
          </View>
        )}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        onScrollToIndexFailed={(e) => setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: false }), 100)}
      />

      <Fade height={insets.top + 80} to="top" max={0.55} style={{ top: 0 }} />
      <Fade height={220} to="bottom" max={0.6} style={{ bottom: 0 }} />
      {/* 顶部 */}
      <View style={[st.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12} style={st.iconBtn} accessibilityLabel={t('common.back')}>
          <Icon name="back" size={24} />
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/series/[id]', params: { id: series.id } })}>
          <Txt bold size={15} numberOfLines={1} style={st.shadow}>{title}</Txt>
          {cur && <Txt size={12} color="#ddd" style={st.shadow}>{t('feed.episode', { n: cur.idx })} / {t('series.totalN', { n: series.totalEpisodes })}</Txt>}
        </Pressable>
        <Pressable onPress={() => setSheet('settings')} hitSlop={12} style={st.iconBtn} accessibilityLabel={t('settings.title')}>
          <Icon name="more" size={24} />
        </Pressable>
      </View>

      {/* 右侧 */}
      <View style={[st.side, { bottom: insets.bottom + 140 }]} pointerEvents="box-none">
        <Side icon={data.me.favorited ? 'starFill' : 'star'} color={data.me.favorited ? colors.gold : '#fff'} label={data.me.favorited ? t('feed.followed') : t('feed.follow')}
          onPress={() => toggleFavorite(!!me, series.id, data.me.favorited, (on) => setData((d) => d && ({ ...d, me: { ...d.me, favorited: on } })))} />
        {cur && !cur.locked && (
          <Side icon={isLiked ? 'heartFill' : 'heart'} color={isLiked ? colors.brand : '#fff'} label={compact(cur.likes, lang)}
            onPress={() => toggleLike(!!me, cur.id, isLiked, (on, n) => setData((d) => d && ({
              ...d,
              me: { ...d.me, likedEpisodeIds: on ? [...new Set([...d.me.likedEpisodeIds, cur.id])] : d.me.likedEpisodeIds.filter((x) => x !== cur.id) },
              episodes: d.episodes.map((e) => (e.id === cur.id ? { ...e, likes: n ?? Math.max(0, e.likes + (on ? 1 : -1)) } : e)),
            })))} />
        )}
        <Side icon="share" label={t('feed.share')} onPress={() => void shareSeries(series.id, title)} />
        {landscape && <Side icon="fullscreen" label={t('player.fullscreen')} onPress={() => players.current.get(active)?.fullscreen()} />}
      </View>

      {/* 底部：选集 + 倍速 / 清晰度 */}
      <View style={[st.bottom, { paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
        <Pressable style={st.epsBtn} onPress={() => setSheet('eps')}>
          <Icon name="list" size={18} />
          <Txt size={13} style={{ flex: 1 }} numberOfLines={1}>
            {t('feed.episodes')} · {t(series.completed ? 'series.allEps' : 'series.updatedTo', { n: series.completed ? series.totalEpisodes : series.episodeCount })}
          </Txt>
          <Icon name="chevron" size={14} color={colors.sub} />
        </Pressable>
        <Pressable style={st.chip} onPress={() => setSheet('settings')}><Txt size={12}>{prefs.speed}x</Txt></Pressable>
        <Pressable style={st.chip} onPress={() => setSheet('settings')}><Txt size={12}>{prefs.quality === 'auto' ? t('settings.auto') : prefs.quality.toUpperCase()}</Txt></Pressable>
      </View>

      {slept && (
        <View style={[StyleSheet.absoluteFill, st.center, { backgroundColor: 'rgba(0,0,0,0.7)' }]}>
          <Txt size={16}>{t('settings.sleepDone')}</Txt>
          <Pressable style={st.btn} onPress={() => setSlept(false)}><Txt bold>{t('settings.sleepContinue')}</Txt></Pressable>
        </View>
      )}

      <EpisodeSheet
        open={sheet === 'eps'} onClose={() => setSheet(null)} series={series} episodes={eps}
        current={cur?.idx ?? null} watched={data.me.history?.episodeIdx ?? 0}
        onPick={(e) => { setSheet(null); go(e.idx - 1); }}
      />
      <SettingsSheet open={sheet === 'settings'} onClose={() => setSheet(null)} available={['360p', '540p', '720p']} sleep={sleep} setSleep={setSleep} />
    </View>
  );
}

function Side({ icon, label, onPress, color = '#fff' }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={{ alignItems: 'center', gap: 2, minWidth: 52 }} hitSlop={6} accessibilityLabel={label}>
      <Icon name={icon} size={30} color={color} />
      <Txt size={12} style={st.shadow} numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  btn: { backgroundColor: colors.brand, borderRadius: 22, paddingHorizontal: 24, paddingVertical: 8 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  iconBtn: { padding: 6 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  side: { position: 'absolute', right: 8, alignItems: 'center', gap: 18 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 },
  epsBtn: { flex: 1, height: 40, borderRadius: 10, backgroundColor: 'rgba(30,29,38,0.9)', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  chip: { height: 40, minWidth: 48, borderRadius: 10, backgroundColor: 'rgba(30,29,38,0.9)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  lockBtn: { marginTop: 6, backgroundColor: colors.brand, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 6 },
});
