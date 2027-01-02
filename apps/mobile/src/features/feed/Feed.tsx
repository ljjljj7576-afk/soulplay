/**
 * 首页：顶部「追剧 / 各分类 / 推荐」，每个都是竖屏一屏一部剧的刷剧流（从第 1 集开始播，追剧接着上次看）。
 * 只有当前这一条在播放；相邻的提前拿好播放地址。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ListViewToken } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from 'expo-router/tabs';
import { Fade } from '../../components/Fade';
import { Icon } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import { useConfig } from '../../lib/config';
import { playApi, usePaged, type FeedItem } from '../../lib/play';
import { useSession } from '../../lib/session';
import { colors } from '../../lib/theme';
import { FeedCard } from './FeedCard';

export function Feed() {
  const { t, lang } = useI18n();
  const cfg = useConfig();
  const insets = useSafeAreaInsets();
  const tabs = [{ id: 'follow', label: t('feed.tabFollow') }, ...cfg.categories.map((c) => ({ id: c.id, label: pickText(c.name, lang) })), { id: 'recommend', label: t('feed.tabRecommend') }];
  const [tab, setTab] = useState('recommend');
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FeedList key={tab} tab={tab} />
      <Fade height={insets.top + 80} to="top" max={0.55} style={{ top: 0 }} />
      <View style={[s.tabs, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={s.tabRow}>
          {tabs.map((x) => (
            <Pressable key={x.id} onPress={() => setTab(x.id)} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: tab === x.id }}>
              <Txt bold={tab === x.id} size={lang === 'km' ? 14 : 15} color={tab === x.id ? '#fff' : 'rgba(255,255,255,0.72)'} style={s.shadow} numberOfLines={1}>{x.label}</Txt>
              <View style={[s.underline, tab === x.id && { backgroundColor: '#fff' }]} />
            </Pressable>
          ))}
        </ScrollView>
        <Pressable onPress={() => router.push('/search')} style={s.search} hitSlop={10} accessibilityLabel={t('search.title')}>
          <Icon name="search" size={22} />
        </Pressable>
      </View>
    </View>
  );
}

function FeedList({ tab }: { tab: string }) {
  const { t } = useI18n();
  const { me, ready } = useSession();
  const { height: winH } = useWindowDimensions();
  const tabH = useBottomTabBarHeight();
  const h = winH - tabH;
  const focused = useIsFocused();
  const needLogin = tab === 'follow' && ready && !me;
  const { items, setItems, loading, error, refresh, next } = usePaged<FeedItem>((p) => (needLogin ? Promise.resolve({ items: [], page: 0, hasMore: false }) : playApi.feed(tab, p)), [tab, needLogin, me?.id]);
  const [active, setActive] = useState(0);
  const list = useRef<FlatList<FeedItem>>(null);

  // 回到首页时刷新「追剧」（可能在别处加了追剧）
  useEffect(() => { if (focused && tab === 'follow' && me) void refresh(); }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const v = viewableItems.find((x) => x.isViewable);
    if (v?.index != null) setActive(v.index);
  }).current;

  const patch = useCallback((id: string, fn: (x: FeedItem) => FeedItem) => setItems((old) => old.map((x) => (x.series.id === id ? fn(x) : x))), [setItems]);

  if (needLogin) {
    return (
      <View style={[s.empty, { height: h }]}>
        <Icon name="star" size={40} color={colors.sub} />
        <Txt size={15} color={colors.sub} style={{ textAlign: 'center' }}>{t('feed.followLogin')}</Txt>
        <Pressable style={s.btn} onPress={() => router.push('/login')}><Txt bold>{t('me.login')}</Txt></Pressable>
      </View>
    );
  }
  if (!items.length) {
    return (
      <View style={[s.empty, { height: h }]}>
        {loading ? <ActivityIndicator color="#fff" /> : (
          <>
            <Txt size={15} color={colors.sub} style={{ textAlign: 'center' }}>{error ? t(error.messageKey) : t(tab === 'follow' ? 'feed.followEmpty' : 'feed.empty')}</Txt>
            <Pressable style={s.btn} onPress={() => void refresh()}><Txt bold>{t('common.retry')}</Txt></Pressable>
          </>
        )}
      </View>
    );
  }
  return (
    <FlatList
      ref={list}
      data={items}
      keyExtractor={(x) => x.series.id}
      renderItem={({ item, index }) => (
        <View style={{ height: h }}>
          <FeedCard
            item={item} active={focused && index === active} near={Math.abs(index - active) === 1}
            onPatch={(fn) => patch(item.series.id, fn)}
            onEnded={() => { if (index + 1 < items.length) list.current?.scrollToIndex({ index: index + 1, animated: true }); }}
          />
        </View>
      )}
      pagingEnabled
      showsVerticalScrollIndicator={false}
      decelerationRate="fast"
      getItemLayout={(_, i) => ({ length: h, offset: h * i, index: i })}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
      onEndReached={next}
      onEndReachedThreshold={2}
      windowSize={3}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      removeClippedSubviews
      style={{ backgroundColor: '#000' }}
    />
  );
}

const s = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.28)' },
  tabs: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center' },
  tabRow: { flexGrow: 1, flexDirection: 'row', gap: 14, alignItems: 'flex-end', justifyContent: 'center', paddingLeft: 12, paddingRight: 8 },
  tab: { alignItems: 'center', paddingHorizontal: 2 },
  underline: { width: 18, height: 3, borderRadius: 2, marginTop: 2, backgroundColor: 'transparent' },
  shadow: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  search: { paddingHorizontal: 12, paddingBottom: 4 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32, backgroundColor: colors.bg },
  btn: { backgroundColor: colors.brand, borderRadius: 22, paddingHorizontal: 24, paddingVertical: 8 },
});
