/** 语言设置：高棉语默认；切换后整个 App 立即换语言 */
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Txt } from '../components/Txt';
import { LANG_NAMES, dicts, useI18n } from '../i18n';
import { useConfig } from '../lib/config';
import { colors } from '../lib/theme';

const SUB: Record<string, Record<string, string>> = { km: { zh: '高棉语', en: 'Khmer', km: 'ភាសាខ្មែរ' }, zh: { zh: '中文', en: 'Chinese', km: 'ភាសាចិន' }, en: { zh: '英文', en: 'English', km: 'ភាសាអង់គ្លេស' } };

export default function LanguageScreen() {
  const { t, lang, setLang } = useI18n();
  const cfg = useConfig();
  const insets = useSafeAreaInsets();
  const langs = cfg.languages.enabled.filter((l) => dicts[l]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      <View style={st.bar}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel={t('common.back')}><Icon name="back" size={22} /></Pressable>
        <Txt bold size={17}>ភាសា · 语言 · Language</Txt>
      </View>
      <View style={st.card}>
        {langs.map((l, i) => {
          const on = l === lang;
          return (
            <Pressable key={l} onPress={() => setLang(l)} style={[st.row, i > 0 && st.sep]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
              <View style={{ flex: 1 }}>
                <Txt size={16}>{LANG_NAMES[l] ?? l}</Txt>
                <Txt size={12} color={colors.sub}>{(SUB[l]?.[lang] ?? l) + (l === cfg.languages.default ? ` · ${t('lang.default')}` : '')}</Txt>
              </View>
              <View style={[st.dot, on && { borderColor: colors.brand }]}>{on && <View style={st.inner} />}</View>
            </Pressable>
          );
        })}
      </View>
      <Txt size={12} color={colors.sub} style={{ paddingHorizontal: 20, marginTop: 12 }}>{t('lang.note')}</Txt>
    </View>
  );
}
const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  card: { marginHorizontal: 16, backgroundColor: colors.card, borderRadius: 14 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#4a4957', alignItems: 'center', justifyContent: 'center' },
  inner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
});
