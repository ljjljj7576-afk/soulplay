/** 我的：登录、VIP、金币、创作者中心、语言、协议（登录 / 支付 / 创作者在后续步骤接入） */
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../../components/Txt';
import { LANG_NAMES, dicts, pickText, useI18n } from '../../i18n';
import { useConfig } from '../../lib/config';
import { useSession } from '../../lib/session';
import { colors } from '../../lib/theme';

export default function MeScreen() {
  const { t, lang, setLang } = useI18n();
  const { me, logout, update } = useSession();
  const chooseLang = (l: string) => {
    setLang(l);
    if (me && me.lang !== l) update({ lang: l }).catch(() => {});
  };
  const cfg = useConfig();
  const insets = useSafeAreaInsets();
  const langs = cfg.languages.enabled.filter((l) => dicts[l]);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, padding: 16, gap: 12 }}>
      <Txt bold size={22}>{t('me.title')}</Txt>

      {me ? (
        <View style={styles.card}>
          <Txt bold size={17}>{me.nickname || me.email}</Txt>
          {!!me.nickname && <Txt size={13} color={colors.sub}>{me.email}</Txt>}
          <Pressable onPress={logout} style={styles.ghost}><Txt size={14}>{t('me.logout')}</Txt></Pressable>
        </View>
      ) : (
        <Pressable style={styles.card} onPress={() => router.push('/login')}>
          <Txt bold>{t('me.login')}</Txt>
          <Txt size={13} color={colors.sub}>{t('me.loginHint')}</Txt>
        </Pressable>
      )}

      <View style={styles.card}>
        <Txt bold color={colors.gold}>{t('me.vip')}</Txt>
        {cfg.store.vipPlans.map((p) => (
          <View key={p.id} style={styles.row}>
            <Txt>{pickText(p.name, lang) || p.id} · {t('store.perDays', { days: p.days })}</Txt>
            <Txt bold>${p.usd.toFixed(2)}</Txt>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Txt bold>{t('me.coins')}</Txt>
        {cfg.store.coinPacks.map((p) => (
          <View key={p.id} style={styles.row}>
            <Txt>{p.coins}{p.bonus ? `  ${t('store.coinsBonus', { n: p.bonus })}` : ''}</Txt>
            <Txt bold>${p.usd.toFixed(2)}</Txt>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Txt bold>{t('me.creator')}</Txt>
        <Txt size={13} color={colors.sub}>{t('common.soon')}</Txt>
      </View>

      {langs.length > 1 && (
        <View style={styles.card}>
          <Txt bold>{t('me.language')}</Txt>
          <View style={styles.langs}>
            {langs.map((l) => (
              <Pressable key={l} onPress={() => chooseLang(l)} style={[styles.chip, l === lang && styles.chipOn]}>
                <Txt size={14}>{LANG_NAMES[l] ?? l}</Txt>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <View style={styles.card}>
        <Pressable onPress={() => Linking.openURL(cfg.app.termsUrl)}><Txt>{t('me.terms')}</Txt></Pressable>
        <Pressable onPress={() => Linking.openURL(cfg.app.privacyUrl)}><Txt>{t('me.privacy')}</Txt></Pressable>
      </View>
      <Txt size={12} color={colors.sub} style={{ textAlign: 'center' }}>{t('me.version', { v: Constants.expoConfig?.version ?? '' })}</Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  ghost: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4, marginTop: 4 },
  chipOn: { borderColor: colors.brand, backgroundColor: '#ff3d7f22' },
});
