/**
 * 首页竖屏滑动：一屏一条，只有当前这一条在播放，上下相邻的预先加载。
 * 每 feedEvery 条插一个广告位（后台设置，0 = 关闭）。广告联盟第二步接入，现在先占位。
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions, type ListViewToken } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from 'expo-router/tabs';
import { Txt } from '../../components/Txt';
import { colors } from '../../lib/theme';
import { useConfig } from '../../lib/config';
import { pickText, useI18n } from '../../i18n';
import { DEMO_FEED, type FeedItem } from './demo';

type Row = { kind: 'video'; item: FeedItem } | { kind: 'ad'; id: string };

/** 把广告位插进列表：每 every 条视频后面插 1 条 */
export function withAds(items: FeedItem[], every: number): Row[] {
  const out: Row[] = [];
  items.forEach((item, i) => {
    out.push({ kind: 'video', item });
    if (every > 0 && (i + 1) % every === 0) out.push({ kind: 'ad', id: `ad-${i}` });
  });
  return out;
}

export function Feed() {
  const { height: winH } = useWindowDimensions();
  const tabH = useBottomTabBarHeight();
  const h = winH - tabH;
  const cfg = useConfig();
  const focused = useIsFocused();
  const rows = useMemo(() => withAds(DEMO_FEED, cfg.ads.feedEvery), [cfg.ads.feedEvery]);
  const [active, setActive] = useState(0);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const v = viewableItems.find((x) => x.isViewable);
    if (v?.index != null) setActive(v.index);
  }).current;

  const renderItem = useCallback(({ item, index }: { item: Row; index: number }) => (
    <View style={{ height: h }}>
      {item.kind === 'ad'
        ? <AdSlot />
        : <VideoCard item={item.item} playing={focused && index === active} preload={Math.abs(index - active) === 1} />}
    </View>
  ), [h, active, focused]);

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => (r.kind === 'ad' ? r.id : r.item.id)}
      renderItem={renderItem}
      pagingEnabled
      showsVerticalScrollIndicator={false}
      decelerationRate="fast"
      getItemLayout={(_, i) => ({ length: h, offset: h * i, index: i })}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
      windowSize={3}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      removeClippedSubviews
      style={{ backgroundColor: '#000' }}
    />
  );
}

/** 只有当前条 / 相邻条才创建播放器，其余只显示占位，省内存和流量 */
const VideoCard = memo(function VideoCard({ item, playing, preload }: { item: FeedItem; playing: boolean; preload: boolean }) {
  if (!playing && !preload) return <CardInfo item={item} />;
  return <LivePlayer item={item} playing={playing} />;
});

function LivePlayer({ item, playing }: { item: FeedItem; playing: boolean }) {
  const player = useVideoPlayer(item.videoUrl, (p) => { p.loop = true; });
  useEffect(() => { if (playing) player.play(); else player.pause(); }, [playing, player]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      <CardInfo item={item} />
    </View>
  );
}

function CardInfo({ item }: { item: FeedItem }) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.info, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
      <Txt size={11} color={colors.gold}>{t('feed.demo')}</Txt>
      <View style={{ flex: 1 }} />
      <Txt bold size={17}>{pickText(item.title, lang)}</Txt>
      <Txt size={13} color={colors.sub}>{t('feed.episode', { n: item.episode })}</Txt>
      <View style={styles.cta}><Txt bold size={14}>{t('feed.watchFull')}</Txt></View>
    </View>
  );
}

function AdSlot() {
  const { t } = useI18n();
  return (
    <View style={styles.ad}>
      <Txt size={12} color={colors.sub}>{t('feed.ad')}</Txt>
      <Txt bold size={18}>{t('feed.adPlaceholder')}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  info: { ...StyleSheet.absoluteFill, padding: 16, paddingBottom: 20 },
  cta: { marginTop: 10, alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6 },
  ad: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, gap: 6 },
});
