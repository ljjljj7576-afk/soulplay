/**
 * 我的：SoulFrame 账号、积分（和网页同一个钱包）、VIP、语言，以及 历史 / 追剧 / 点赞。
 * 充值：官网 APK 版打开 SoulFrame 充值网页；Google Play 版不显示任何充值入口（见 lib/channel.ts）。
 * 短剧只能用「充值积分 + 收益积分」，赠送积分只能在 SoulFrame 生成视频。
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { LANG_NAMES, useI18n } from '../../i18n';
import { canRecharge } from '../../lib/channel';
import { useConfig } from '../../lib/config';
import { playApi, type Series } from '../../lib/play';
import { playableCredits, useSession } from '../../lib/session';
import { colors } from '../../lib/theme';
import { SeriesGrid, type GridExtra } from '../../features/theater/SeriesGrid';

type Tab = 'history' | 'favorites' | 'likes';
type Filter = 'all' | 'unfinished' | 'finished';
type Row = { series: Series; sub: string; badge?: string; ep?: number; at?: number };

export default function MeScreen() {
  const { t, lang } = useI18n();
  const { me, wallets, logout, refreshWallets } = useSession();
  const cfg = useConfig();
  const insets = useSafeAreaInsets();
  const showRecharge = canRecharge && !!cfg.app.rechargeUrl;
  const [tab, setTab] = useState<Tab>('history');
  const [filter, setFilter] = useState<Filter>('all');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [manage, setManage] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    if (!me) { setRows([]); return; }
    try {
      if (tab === 'history') {
        const r = await playApi.history(filter, 0);
        setRows(r.items.map((x) => ({
          series: x.series, ep: x.episodeIdx, at: x.ended ? 0 : x.positionSec,
          sub: x.finished ? t('me.finishedN', { n: x.series.totalEpisodes }) : t('me.progress', { a: x.episodeIdx, b: x.series.totalEpisodes }),
        })));
      } else if (tab === 'favorites') {
        const r = await playApi.favorites(0);
        setRows(r.items.map((x) => ({
          series: x.series, ep: x.history?.episodeIdx, at: x.history && !x.history.ended ? x.history.positionSec : 0,
          sub: x.history ? t('me.progress', { a: x.history.episodeIdx, b: x.series.totalEpisodes }) : t('me.notStarted'),
          badge: x.history && x.series.episodeCount > x.history.episodeIdx ? t('me.newEps', { n: x.series.episodeCount - x.history.episodeIdx }) : undefined,
        })));
      } else {
        const r = await playApi.likes(0);
        setRows(r.items.map((x) => ({ series: x.series, sub: t('me.likedN', { n: x.likedEpisodes }) })));
      }
    } catch { setRows([]); }
  }, [me, tab, filter, t]);
  useEffect(() => { setRows(null); setManage(false); setPicked(new Set()); void load(); }, [load]);
  useFocusEffect(useCallback(() => { void load(); if (me) void refreshWallets(); }, [load, me, refreshWallets]));

  const removePicked = async () => {
    if (!picked.size) return;
    await playApi.removeHistory([...picked]).catch(() => {});
    setManage(false); setPicked(new Set()); void load();
  };
  const soon = () => { setToast(t('common.soon')); setTimeout(() => setToast(''), 1500); };

  const extra = (s: Series): GridExtra => {
    const r = rows?.find((x) => x.series.id === s.id);
    if (manage) return { sub: r?.sub, selected: picked.has(s.id), onPress: () => setPicked((p) => { const n = new Set(p); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; }) };
    return {
      sub: r?.sub, badge: r?.badge,
      onPress: r?.ep ? () => router.push({ pathname: '/watch/[id]', params: { id: s.id, ep: String(r.ep), t: String(Math.floor(r.at ?? 0)) } }) : undefined,
    };
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, padding: 16, gap: 14, paddingBottom: 40 }}>
      {/* 账号 */}
      {me ? (
        <View style={st.profile}>
          <View style={st.avatar}><Txt bold size={22}>{(me.displayName || me.email).slice(0, 1).toUpperCase()}</Txt></View>
          <View style={{ flex: 1 }}>
            <Txt bold size={18} numberOfLines={1}>{me.displayName || me.email}</Txt>
            <Txt size={12} color={colors.sub}>{t('me.syncNote')}</Txt>
          </View>
        </View>
      ) : (
        <Pressable style={st.profile} onPress={() => router.push('/login')}>
          <View style={st.avatar}><Icon name="me" size={26} color={colors.sub} /></View>
          <View style={{ flex: 1 }}>
            <Txt bold size={18}>{t('me.login')}</Txt>
            <Txt size={12} color={colors.sub}>{t('me.loginHint')}</Txt>
          </View>
          <Icon name="chevron" size={18} color={colors.sub} />
        </Pressable>
      )}

      {/* 积分 / VIP / 充值 */}
      {me && (
        <View style={st.wallet}>
          <View style={{ flex: 1 }}>
            <Txt size={12} color={colors.sub}>{t('me.credits')}</Txt>
            <Txt bold size={20} color={colors.gold}>{wallets ? playableCredits(wallets).toLocaleString('en-US') : '—'}</Txt>
          </View>
          <Pressable style={{ flex: 1 }} onPress={soon}>
            <Txt size={12} color={colors.sub}>VIP</Txt>
            <Txt bold size={15}>{t('me.vipNone')}</Txt>
          </Pressable>
          {showRecharge && (
            <Pressable style={st.recharge} onPress={() => Linking.openURL(cfg.app.rechargeUrl)}>
              <Txt bold size={14}>{t('me.recharge')}</Txt>
            </Pressable>
          )}
        </View>
      )}
      {me && wallets && wallets.bonus.available > 0 && (
        <Txt size={11} color={colors.dim}>{t('me.creditsBonusNote', { n: wallets.bonus.available.toLocaleString('en-US') })}</Txt>
      )}

      <Pressable style={st.rowLink} onPress={() => router.push('/language')}>
        <Icon name="globe" size={20} color={colors.sub} />
        <Txt size={15} style={{ flex: 1 }}>{t('me.languageRow')}</Txt>
        <Txt size={14} color={colors.sub}>{LANG_NAMES[lang] ?? lang}</Txt>
        <Icon name="chevron" size={16} color={colors.sub} />
      </Pressable>

      {/* 历史 / 追剧 / 点赞 */}
      {me && (
        <View style={{ gap: 12 }}>
          <View style={st.tabs}>
            {(['history', 'favorites', 'likes'] as Tab[]).map((k) => (
              <Pressable key={k} onPress={() => setTab(k)} style={{ alignItems: 'center' }}>
                <Txt bold={tab === k} size={tab === k ? 17 : 15} color={tab === k ? colors.text : colors.sub}>{t(`me.tab.${k}`)}</Txt>
                <View style={[st.underline, tab === k && { backgroundColor: colors.brand }]} />
              </Pressable>
            ))}
          </View>
          {tab === 'history' && (
            <View style={st.filters}>
              {(['all', 'unfinished', 'finished'] as Filter[]).map((f) => (
                <Pressable key={f} onPress={() => setFilter(f)} style={[st.filter, filter === f && st.filterOn]}>
                  <Txt size={13} color={filter === f ? colors.text : colors.sub}>{t(`me.filter.${f}`)}</Txt>
                </Pressable>
              ))}
              <View style={{ flex: 1 }} />
              {!!rows?.length && (
                <Pressable onPress={() => { setManage((m) => !m); setPicked(new Set()); }} hitSlop={8}>
                  <Txt size={13} color={manage ? colors.brand : colors.sub}>{manage ? t('common.done') : t('me.manage')}</Txt>
                </Pressable>
              )}
            </View>
          )}
          {manage && (
            <View style={st.manageBar}>
              <Pressable onPress={() => setPicked(new Set(picked.size === rows?.length ? [] : rows?.map((r) => r.series.id)))}>
                <Txt size={13}>{t('me.selectAll')}</Txt>
              </Pressable>
              <Pressable onPress={removePicked} style={[st.del, !picked.size && { opacity: 0.4 }]} disabled={!picked.size}>
                <Icon name="trash" size={16} /><Txt size={13}>{t('me.deleteN', { n: picked.size })}</Txt>
              </Pressable>
            </View>
          )}
          {rows === null ? <ActivityIndicator color="#fff" /> : rows.length === 0
            ? <Txt color={colors.sub} style={{ textAlign: 'center', paddingVertical: 30 }}>{t(`me.empty.${tab}`)}</Txt>
            : <SeriesGrid items={rows.map((r) => r.series)} extra={extra} />}
        </View>
      )}

      <View style={st.links}>
        <Pressable onPress={() => Linking.openURL(cfg.app.termsUrl)}><Txt size={14} color={colors.sub}>{t('me.terms')}</Txt></Pressable>
        <Pressable onPress={() => Linking.openURL(cfg.app.privacyUrl)}><Txt size={14} color={colors.sub}>{t('me.privacy')}</Txt></Pressable>
        {me && <Pressable onPress={logout}><Txt size={14} color={colors.sub}>{t('me.logout')}</Txt></Pressable>}
      </View>
      <Txt size={12} color={colors.dim} style={{ textAlign: 'center' }}>{t('me.version', { v: Constants.expoConfig?.version ?? '' })}</Txt>
      {!!toast && <View style={st.toast}><Txt size={13}>{toast}</Txt></View>}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 14, padding: 14 },
  recharge: { backgroundColor: colors.brand, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 7 },
  rowLink: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 50 },
  tabs: { flexDirection: 'row', gap: 26 },
  underline: { width: 20, height: 3, borderRadius: 2, marginTop: 2 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filter: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 3, backgroundColor: colors.card2 },
  filterOn: { backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.brand },
  manageBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  del: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.card2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 10 },
  toast: { alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.75)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 },
});
