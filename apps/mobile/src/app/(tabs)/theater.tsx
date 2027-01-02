/** 剧场：搜索 + 推荐横幅 + 榜单（热播 / 新剧 / 追剧）+ 各分类 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import { compact, playApi, useLoad, type Series } from '../../lib/play';
import { useAppSize } from '../../lib/layout';
import { colors } from '../../lib/theme';
import { SeriesGrid } from '../../features/theater/SeriesGrid';

type RankKey = 'hot' | 'new' | 'favorites';

export default function TheaterScreen() {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useAppSize();
  const { data, error, loading, reload } = useLoad(() => playApi.theater(), []);
  const [rank, setRank] = useState<RankKey>('hot');
  const bw = Math.min(width, 720) - 32;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[st.header, { paddingTop: insets.top + 8 }]}>
        <Txt bold size={22}>{t('theater.title')}</Txt>
        <Pressable style={st.search} onPress={() => router.push('/search')}>
          <Icon name="search" size={18} color={colors.sub} />
          <Txt size={14} color={colors.sub}>{t('search.placeholder')}</Txt>
        </Pressable>
      </View>
      {!data ? (
        <View style={st.center}>
          {error ? (<><Txt color={colors.sub}>{t(error.messageKey)}</Txt><Pressable style={st.btn} onPress={() => void reload()}><Txt bold>{t('common.retry')}</Txt></Pressable></>) : <ActivityIndicator color="#fff" />}
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor="#fff" />}>
          {data.banners.length === 0 && <Txt color={colors.sub} style={{ textAlign: 'center', marginTop: 40 }}>{t('feed.empty')}</Txt>}
          {data.banners.length > 0 && (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width: bw, alignSelf: 'center' }}>
              {data.banners.map((s) => (
                <Pressable key={s.id} onPress={() => router.push({ pathname: '/series/[id]', params: { id: s.id } })}>
                  <Cover uri={s.bannerUrl ?? s.coverUrl} title={pickText(s.title, lang)} style={{ width: bw, height: Math.round(bw * 0.5) }} radius={12}>
                    <View style={st.bannerText}>
                      <Txt bold size={17} numberOfLines={1}>{pickText(s.title, lang)}</Txt>
                      <Txt size={12} color="#ddd" numberOfLines={1}>{pickText(s.synopsis, lang)}</Txt>
                    </View>
                  </Cover>
                </Pressable>
              ))}
            </ScrollView>
          )}

          {data.hot.length > 0 && (
            <View style={st.card}>
              <View style={st.rankTabs}>
                {(['hot', 'new', 'favorites'] as RankKey[]).map((k) => (
                  <Pressable key={k} onPress={() => setRank(k)}>
                    <Txt bold={rank === k} size={rank === k ? 16 : 14} color={rank === k ? colors.text : colors.sub}>{t(`rank.${k}`)}</Txt>
                  </Pressable>
                ))}
              </View>
              {data[rank].map((s, i) => <RankRow key={s.id} s={s} n={i + 1} />)}
            </View>
          )}

          {data.categories.filter((c) => c.items.length).map((c) => (
            <View key={c.id} style={{ gap: 10 }}>
              <Pressable style={st.sectionHead} onPress={() => router.push({ pathname: '/search', params: { category: c.id } })}>
                <Txt bold size={17}>{pickText(c.name, lang)}</Txt>
                <Txt size={13} color={colors.sub}>{t('common.more')} ›</Txt>
              </Pressable>
              <SeriesGrid items={c.items} />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function RankRow({ s, n }: { s: Series; n: number }) {
  const { t, lang } = useI18n();
  const color = n === 1 ? '#ff4d4f' : n === 2 ? '#ff8a3d' : n === 3 ? colors.gold : colors.sub;
  return (
    <Pressable style={st.rankRow} onPress={() => router.push({ pathname: '/series/[id]', params: { id: s.id } })}>
      <Txt bold size={18} color={color} style={{ width: 26, textAlign: 'center' }}>{n}</Txt>
      <Cover uri={s.coverUrl} title={pickText(s.title, lang)} style={{ width: 54, height: 72 }} radius={6} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt bold size={15} numberOfLines={1}>{pickText(s.title, lang)}</Txt>
        <Txt size={12} color={colors.sub} numberOfLines={1}>{pickText(s.synopsis, lang)}</Txt>
        <Txt size={11} color={colors.dim}>{t('series.plays', { n: compact(s.stats.plays, lang) })} · {t('series.totalN', { n: s.totalEpisodes })}</Txt>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  header: { paddingHorizontal: 16, gap: 10, paddingBottom: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 19, backgroundColor: colors.card2, paddingHorizontal: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  btn: { backgroundColor: colors.brand, borderRadius: 22, paddingHorizontal: 24, paddingVertical: 8 },
  bannerText: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 12, gap: 12 },
  rankTabs: { flexDirection: 'row', gap: 20, alignItems: 'flex-end' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
