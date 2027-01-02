/** 搜索 / 分类全部：按剧名、标签搜；从剧场「更多」进来时按分类列出 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Txt } from '../components/Txt';
import { pickText, useI18n } from '../i18n';
import { useConfig } from '../lib/config';
import { playApi, usePaged } from '../lib/play';
import { colors, fonts } from '../lib/theme';
import { SeriesGrid } from '../features/theater/SeriesGrid';

export default function SearchScreen() {
  const { category } = useLocalSearchParams<{ category?: string }>();
  const { t, lang } = useI18n();
  const cfg = useConfig();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setQ(text.trim()), 400); return () => clearTimeout(id); }, [text]);
  const cat = cfg.categories.find((c) => c.id === category);
  const enabled = !!q || !!category;
  const { items, loading, error, next, more } = usePaged(
    (p) => (enabled ? playApi.list({ q, category, sort: q ? 'hot' : 'recommend', page: p }) : Promise.resolve({ items: [], page: 0, hasMore: false })),
    [q, category, enabled],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[st.bar, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel={t('common.back')}><Icon name="back" size={22} /></Pressable>
        <View style={st.input}>
          <Icon name="search" size={18} color={colors.sub} />
          <TextInput
            value={text} onChangeText={setText} autoFocus={!category} returnKeyType="search" onSubmitEditing={() => setQ(text.trim())}
            placeholder={cat ? pickText(cat.name, lang) : t('search.placeholder')} placeholderTextColor={colors.sub}
            style={{ flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 0, ...({ outlineStyle: 'none' } as object) }}
          />
          {!!text && <Pressable onPress={() => setText('')} hitSlop={8}><Icon name="close" size={16} color={colors.sub} /></Pressable>}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        onScroll={(e) => { const n = e.nativeEvent; if (n.contentOffset.y + n.layoutMeasurement.height > n.contentSize.height - 300) next(); }}
        scrollEventThrottle={200}
      >
        {cat && !q && <Txt bold size={18}>{pickText(cat.name, lang)}</Txt>}
        {enabled && <SeriesGrid items={items} />}
        {loading && <ActivityIndicator color="#fff" style={{ marginTop: 20 }} />}
        {!loading && enabled && !items.length && <Txt color={colors.sub} style={{ textAlign: 'center', marginTop: 40 }}>{error ? t(error.messageKey) : t('search.none')}</Txt>}
        {!loading && enabled && items.length > 0 && !more && <Txt size={12} color={colors.dim} style={{ textAlign: 'center' }}>{t('common.end')}</Txt>}
      </ScrollView>
    </View>
  );
}
const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 8 },
  input: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 20, backgroundColor: colors.card2, paddingHorizontal: 14 },
});
