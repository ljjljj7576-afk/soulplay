/**
 * 我的：SoulFrame 账号、积分余额、VIP 套餐、创作者中心、语言、协议。
 * 积分和 SoulFrame 网页是同一个钱包：短剧只能用「充值积分 + 收益积分」，赠送积分只能在 SoulFrame 生成视频。
 * 充值：官网 APK 版打开 SoulFrame 充值网页；Google Play 版不显示任何充值入口（见 lib/channel.ts）。
 */
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../../components/Txt';
import { LANG_NAMES, dicts, pickText, useI18n } from '../../i18n';
import { canRecharge } from '../../lib/channel';
import { useConfig } from '../../lib/config';
import { playableCredits, useSession } from '../../lib/session';
import { colors } from '../../lib/theme';

const fmt = (n: number) => n.toLocaleString('en-US');

export default function MeScreen() {
  const { t, lang, setLang } = useI18n();
  const { me, wallets, logout } = useSession();
  const cfg = useConfig();
  const insets = useSafeAreaInsets();
  const langs = cfg.languages.enabled.filter((l) => dicts[l]);
  const showRecharge = canRecharge && !!cfg.app.rechargeUrl;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, padding: 16, gap: 12 }}>
      <Txt bold size={22}>{t('me.title')}</Txt>

      {me ? (
        <View style={styles.card}>
          <Txt bold size={17}>{me.displayName || me.email}</Txt>
          {!!me.displayName && <Txt size={13} color={colors.sub}>{me.email}</Txt>}
          <Txt size={12} color={colors.sub}>{t('me.sameAccount')}</Txt>
          <Pressable onPress={logout} style={styles.ghost}><Txt size={14}>{t('me.logout')}</Txt></Pressable>
        </View>
      ) : (
        <Pressable style={styles.card} onPress={() => router.push('/login')}>
          <Txt bold>{t('me.login')}</Txt>
          <Txt size={13} color={colors.sub}>{t('me.loginHint')}</Txt>
        </Pressable>
      )}

      {me && (
        <View style={styles.card}>
          <View style={styles.row}>
            <Txt bold>{t('me.credits')}</Txt>
            <Txt bold size={20} color={colors.gold}>{wallets ? fmt(playableCredits(wallets)) : '—'}</Txt>
          </View>
          {wallets && (
            <>
              <View style={styles.row}>
                <Txt size={13} color={colors.sub}>{t('me.creditsPaid')}</Txt>
                <Txt size={13} color={colors.sub}>{fmt(wallets.paid.available)}</Txt>
              </View>
              <View style={styles.row}>
                <Txt size={13} color={colors.sub}>{t('me.creditsEarnings')}</Txt>
                <Txt size={13} color={colors.sub}>{fmt(wallets.earnings.available)}</Txt>
              </View>
              {wallets.bonus.available > 0 && (
                <Txt size={12} color={colors.sub}>{t('me.creditsBonusNote', { n: fmt(wallets.bonus.available) })}</Txt>
              )}
            </>
          )}
          {showRecharge && (
            <Pressable style={styles.btn} onPress={() => Linking.openURL(cfg.app.rechargeUrl)}>
              <Txt bold>{t('me.recharge')}</Txt>
            </Pressable>
          )}
          {showRecharge && <Txt size={12} color={colors.sub}>{t('me.rechargeHint')}</Txt>}
        </View>
      )}

      {cfg.vip.plans.length > 0 && (
        <View style={styles.card}>
          <Txt bold color={colors.gold}>{t('me.vip')}</Txt>
          {cfg.vip.plans.map((p) => (
            <View key={p.id} style={styles.row}>
              <Txt>{pickText(p.name, lang) || p.id} · {t('store.perDays', { days: p.days })}</Txt>
              <Txt bold>{t('store.credits', { n: fmt(p.credits) })}</Txt>
            </View>
          ))}
          <Txt size={12} color={colors.sub}>{t('common.soon')}</Txt>
        </View>
      )}

      <View style={styles.card}>
        <Txt bold>{t('me.creator')}</Txt>
        <Txt size={13} color={colors.sub}>{t('common.soon')}</Txt>
      </View>

      {langs.length > 1 && (
        <View style={styles.card}>
          <Txt bold>{t('me.language')}</Txt>
          <View style={styles.langs}>
            {langs.map((l) => (
              <Pressable key={l} onPress={() => setLang(l)} style={[styles.chip, l === lang && styles.chipOn]}>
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
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  ghost: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4, marginTop: 4 },
  btn: { marginTop: 4, backgroundColor: colors.brand, borderRadius: 22, alignItems: 'center', paddingVertical: 10 },
  chipOn: { borderColor: colors.brand, backgroundColor: '#ff3d7f22' },
});
