/** 首页一屏：视频 + 右侧（追剧 / 点赞 / 分享 / 选集）+ 左下剧名简介 + 底部「看完整剧」 */
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Fade } from '../../components/Fade';
import { Icon, type IconName } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import { useConfig } from '../../lib/config';
import { compact, playApi, type Episode, type FeedItem } from '../../lib/play';
import { useSession } from '../../lib/session';
import { colors } from '../../lib/theme';
import { PlayerCore } from '../player/PlayerCore';
import { EpisodeSheet } from '../watch/EpisodeSheet';
import { shareSeries, toggleFavorite, toggleLike } from '../watch/actions';

export function FeedCard({ item, active, near, onPatch, onEnded }: {
  item: FeedItem; active: boolean; near: boolean; onPatch: (fn: (x: FeedItem) => FeedItem) => void; onEnded: () => void;
}) {
  const { t, lang } = useI18n();
  const cfg = useConfig();
  const { me } = useSession();
  const { series, episode } = item;
  const title = pickText(series.title, lang);
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [eps, setEps] = useState<Episode[] | null>(null);
  const [toast, setToast] = useState('');
  const pos = useRef(0);
  const cat = cfg.categories.find((c) => c.id === series.category);
  const hist = item.me.history;

  const watch = (idx?: number, t0?: number) => {
    const ep = idx ?? (hist ? hist.episodeIdx : episode.idx);
    const at = t0 ?? (idx === undefined ? (hist && !hist.ended ? hist.positionSec : ep === episode.idx ? pos.current : 0) : 0);
    router.push({ pathname: '/watch/[id]', params: { id: series.id, ep: String(ep), t: String(Math.floor(at)) } });
  };
  const openSheet = async () => {
    setSheet(true);
    if (!eps) try { setEps((await playApi.series(series.id)).episodes); } catch { /* 面板里显示空 */ }
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <PlayerCore
        series={series} episode={episode} active={active && !sheet} near={near || active} startAt={item.startAt}
        barBottom={62} onEnded={onEnded} saveHistory={!hist || episode.idx >= hist.episodeIdx} onPosition={(p) => { pos.current = p; }}
        lockedExtra={<Pressable style={s.cta2} onPress={() => watch(1, 0)}><Txt bold size={13}>{t('feed.watchFromStart')}</Txt></Pressable>}
      />

      <Fade height={300} to="bottom" max={0.7} style={{ bottom: 0 }} />
      {/* 右侧按钮 */}
      <View style={s.side} pointerEvents="box-none">
        <Side icon={item.me.favorited ? 'starFill' : 'star'} color={item.me.favorited ? colors.gold : '#fff'}
          label={item.me.favorited ? t('feed.followed') : t('feed.follow')}
          onPress={() => toggleFavorite(!!me, series.id, item.me.favorited, (on, n) => onPatch((x) => ({ ...x, me: { ...x.me, favorited: on }, series: { ...x.series, stats: { ...x.series.stats, favorites: n ?? x.series.stats.favorites + (on ? 1 : -1) } } })))} />
        <Side icon={episode.liked ? 'heartFill' : 'heart'} color={episode.liked ? colors.brand : '#fff'} label={compact(episode.likes, lang)}
          onPress={() => toggleLike(!!me, episode.id, episode.liked, (on, n) => onPatch((x) => ({ ...x, episode: { ...x.episode, liked: on, likes: n ?? Math.max(0, x.episode.likes + (on ? 1 : -1)) } })))} />
        <Side icon="share" label={t('feed.share')} onPress={async () => { if ((await shareSeries(series.id, title)) === 'copied') { setToast(t('feed.linkCopied')); setTimeout(() => setToast(''), 1800); } }} />
        <Side icon="list" label={t('feed.episodes')} onPress={openSheet} />
      </View>

      {/* 左下：榜单 / 剧名 / 标签 / 简介 */}
      <View style={s.info} pointerEvents="box-none">
        {series.hotRank && (
          <Pressable style={s.rank} onPress={() => router.push('/(tabs)/theater')}>
            <Icon name="fire" size={13} color={colors.gold} />
            <Txt bold size={12} color={colors.gold}>{t('rank.hotNo', { n: series.hotRank })} ›</Txt>
          </Pressable>
        )}
        <Pressable onPress={() => router.push({ pathname: '/series/[id]', params: { id: series.id } })}>
          <Txt bold size={17} numberOfLines={1} style={s.shadow}>{title} ›</Txt>
        </Pressable>
        <View style={s.tags}>
          {cat && <View style={s.tag}><Txt size={11}>{pickText(cat.name, lang)}</Txt></View>}
          {series.tags.slice(0, 3).map((x) => <View key={x} style={s.tag}><Txt size={11}>{x}</Txt></View>)}
        </View>
        <Pressable onPress={() => setMore((m) => !m)}>
          <Txt size={13} numberOfLines={more ? 6 : 2} style={s.shadow}>
            {t('feed.episode', { n: episode.idx })}｜{pickText(series.synopsis, lang) || pickText(episode.title, lang)}
          </Txt>
        </Pressable>
        {series.aiGenerated && <Txt size={11} color="rgba(255,255,255,0.6)">{t('feed.aiMade')}</Txt>}
      </View>

      {/* 底部：看完整剧 */}
      <Pressable style={s.cta} onPress={() => watch()} accessibilityRole="button">
        <Icon name="theater" size={20} />
        <View style={{ flex: 1 }}>
          <Txt bold size={14} numberOfLines={1}>{t('feed.watchFull', { n: series.totalEpisodes })}</Txt>
          {hist && <Txt size={11} color={colors.sub} numberOfLines={1}>{t('feed.resume', { n: hist.episodeIdx })}</Txt>}
        </View>
        <View style={[s.state, series.completed && { borderColor: colors.sub }]}>
          <Txt size={11} color={series.completed ? colors.sub : colors.brand}>{t(series.completed ? 'series.completed' : 'series.ongoing')}</Txt>
        </View>
        <Icon name="chevron" size={16} color={colors.sub} />
      </Pressable>

      {!!toast && <View style={s.toast} pointerEvents="none"><Txt size={13}>{toast}</Txt></View>}

      <EpisodeSheet
        open={sheet} onClose={() => setSheet(false)} series={series} episodes={eps ?? []}
        current={episode.idx} watched={hist?.episodeIdx ?? 0}
        onPick={(e) => { setSheet(false); watch(e.idx, 0); }}
      />
    </View>
  );
}

function Side({ icon, label, onPress, color = '#fff' }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={s.sideBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={32} color={color} />
      <Txt size={12} style={s.shadow} numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bottomScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 260, backgroundColor: 'rgba(0,0,0,0.22)' },
  side: { position: 'absolute', right: 8, bottom: 150, alignItems: 'center', gap: 18 },
  sideBtn: { alignItems: 'center', gap: 2, minWidth: 52 },
  info: { position: 'absolute', left: 14, right: 80, bottom: 76, gap: 4 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  tags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 4, paddingHorizontal: 6 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  cta: { position: 'absolute', left: 10, right: 10, bottom: 8, height: 50, borderRadius: 12, backgroundColor: 'rgba(30,29,38,0.92)', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  cta2: { marginTop: 6, backgroundColor: colors.brand, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 6 },
  state: { borderWidth: 1, borderColor: colors.brand, borderRadius: 10, paddingHorizontal: 6 },
  toast: { position: 'absolute', top: '45%', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 },
});
