/**
 * 一集的播放区：封面 → 拿播放地址 → 播放。首页刷剧和剧集播放页共用。
 * - 点一下暂停 / 继续；长按 2 倍速（松手恢复）
 * - 底部细进度条可以拖动
 * - 跳过片头片尾（播放设置里开关，每部剧在后台设秒数）
 * - 登录了就每 10 秒报一次进度（换设备也能接着看）；开始播放算 1 次播放
 * - 锁着的集不拿地址，显示「即将开放」
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { Txt } from '../../components/Txt';
import { pickText, useI18n } from '../../i18n';
import { ApiError } from '../../lib/api';
import { fmtTime, playApi, type Episode, type PlayInfo, type Series } from '../../lib/play';
import { pickStream, usePrefs } from '../../lib/prefs';
import { useSession } from '../../lib/session';
import { colors } from '../../lib/theme';
import { Video } from './Video';
import type { VideoHandle } from './types';

export type PlayerCoreProps = {
  series: Series;
  episode: Episode;
  /** 这一条在屏幕上（可以播放） */
  active: boolean;
  /** 在相邻位置：提前拿好播放地址 */
  near?: boolean;
  /** 外部要求暂停（比如弹出了选集面板、睡眠定时到了） */
  hold?: boolean;
  startAt?: number;
  loop?: boolean;
  /** false = 只计播放，不改观看记录（首页刷到已经看过后面几集的剧） */
  saveHistory?: boolean;
  /** 底部进度条离屏幕底边的距离 */
  barBottom?: number;
  showTimes?: boolean;
  onEnded?: () => void;
  onPosition?: (pos: number, dur: number) => void;
  /** 锁定集的提示区里额外显示的东西（比如「看完整剧」按钮） */
  lockedExtra?: React.ReactNode;
};
export type PlayerCoreHandle = { seek: (s: number) => void; fullscreen: () => void };

const infoCache = new Map<string, PlayInfo>();
const fresh = (p: PlayInfo | undefined) => !!p && new Date(p.expiresAt).getTime() - Date.now() > 10 * 60_000;

export const PlayerCore = forwardRef<PlayerCoreHandle, PlayerCoreProps>(function PlayerCore(p, ref) {
  const { t, lang } = useI18n();
  const { prefs } = usePrefs();
  const { me } = useSession();
  const video = useRef<VideoHandle>(null);
  const [info, setInfo] = useState<PlayInfo | null>(() => (fresh(infoCache.get(p.episode.id)) ? infoCache.get(p.episode.id)! : null));
  const [err, setErr] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [boost, setBoost] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pos, setPos] = useState({ at: 0, dur: p.episode.durationSec ?? 0 });
  const [started, setStarted] = useState(false);
  const title = pickText(p.series.title, lang);

  // 播放地址
  const want = p.active || p.near;
  useEffect(() => {
    if (!want || p.episode.locked || fresh(info ?? undefined)) return;
    let alive = true;
    setErr(null);
    playApi.play(p.episode.id).then((r) => { infoCache.set(p.episode.id, r); if (alive) setInfo(r); })
      .catch((e) => { if (alive) setErr(e instanceof ApiError ? e.messageKey : 'errors.internal'); });
    return () => { alive = false; };
  }, [want, p.episode.id, p.episode.locked, info]);

  // 离开屏幕：回到未暂停状态，下次回来自动播放
  useEffect(() => { if (!p.active) { setPaused(false); setBoost(false); } }, [p.active]);

  const stream = info ? pickStream(info.streams, prefs) : null;
  const skip = prefs.skipIntro;
  const startAt = p.startAt && p.startAt > 0 ? p.startAt : skip ? p.series.skipIntroSec : 0;
  const playing = p.active && !p.hold && !paused;

  // 进度上报
  const last = useRef({ at: 0, sent: 0 });
  const report = useCallback((extra: { start?: boolean; ended?: boolean } = {}) => {
    const keep = p.saveHistory !== false;
    if ((!me || !keep) && !extra.start) return;
    last.current.sent = Date.now();
    void playApi.progress(p.episode.id, { positionSec: Math.max(0, last.current.at), ...extra, history: keep });
  }, [me, p.episode.id, p.saveHistory]);
  useEffect(() => { if (!p.active && started) { report(); setStarted(false); } }, [p.active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (last.current.at > 0 && me && p.saveHistory !== false) void playApi.progress(p.episode.id, { positionSec: last.current.at }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const endedOnce = useRef(false);
  const onTime = (at: number, dur: number) => {
    last.current.at = at;
    setPos({ at, dur: dur || p.episode.durationSec || 0 });
    p.onPosition?.(at, dur);
    if (!started && at > 0.3) { setStarted(true); endedOnce.current = false; report({ start: true }); }
    if (Date.now() - last.current.sent > 10_000 && me) report();
    const outro = skip ? p.series.skipOutroSec : 0;
    if (outro > 0 && dur > outro + 5 && at >= dur - outro && !endedOnce.current) finish();
  };
  const finish = () => {
    if (endedOnce.current) return;
    endedOnce.current = true;
    report({ ended: true });
    p.onEnded?.();
  };

  useImperativeHandle(ref, () => ({ seek: (s) => video.current?.seek(s), fullscreen: () => video.current?.fullscreen() }), []);

  // 进度条拖动
  const bar = useRef<ComponentRef<typeof View>>(null);
  const barBox = useRef({ x: 0, w: 1 });
  const seekFromEvent = (e: GestureResponderEvent) => {
    const r = Math.min(1, Math.max(0, (e.nativeEvent.pageX - barBox.current.x) / barBox.current.w));
    if (pos.dur > 0) { video.current?.seek(r * pos.dur); setPos((o) => ({ ...o, at: r * o.dur })); }
  };
  const [dragging, setDragging] = useState(false);

  const fit = p.series.orientation === 'landscape' ? 'contain' : 'cover';
  const loading = p.active && !p.episode.locked && !err && (!stream || !started);

  return (
    <View style={StyleSheet.absoluteFill}>
      {!started || !p.active ? <Cover uri={p.series.coverUrl} title={title} radius={0} style={[StyleSheet.absoluteFill, fit === 'contain' && s.dim]} /> : null}
      {p.active && stream && !p.episode.locked && (
        <Video
          ref={video} uri={stream.url} playing={playing} rate={boost ? 2 : prefs.speed} startAt={startAt} fit={fit} loop={p.loop}
          style={{ opacity: started ? 1 : 0 }}
          onTime={onTime} onEnd={finish} onError={() => setErr('errors.playUnavailable')} onMutedAutoplay={setMuted}
        />
      )}

      {/* 手势层：点一下暂停，长按 2 倍速 */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => { if (muted) { video.current?.unmute(); return; } setPaused((x) => !x); }}
        onLongPress={() => !p.episode.locked && setBoost(true)}
        onPressOut={() => setBoost(false)}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={t(paused ? 'player.play' : 'player.pause')}
      />

      {p.episode.locked && (
        <View style={s.center} pointerEvents="box-none">
          <View style={s.lockBox}>
            <Icon name="lock" size={30} color={colors.gold} />
            <Txt bold size={17} style={{ textAlign: 'center' }}>{t('player.lockedTitle', { n: p.episode.idx })}</Txt>
            <Txt size={13} color={colors.sub} style={{ textAlign: 'center' }}>{t('player.lockedSoon')}</Txt>
            {p.lockedExtra}
          </View>
        </View>
      )}
      {!!err && !p.episode.locked && (
        <View style={s.center} pointerEvents="box-none">
          <View style={s.lockBox}>
            <Txt size={14} style={{ textAlign: 'center' }}>{t(err)}</Txt>
            <Pressable style={s.retry} onPress={() => { infoCache.delete(p.episode.id); setInfo(null); setErr(null); }}>
              <Txt bold size={14}>{t('common.retry')}</Txt>
            </Pressable>
          </View>
        </View>
      )}
      {loading && <View style={s.center} pointerEvents="none"><ActivityIndicator color="#fff" /></View>}
      {paused && p.active && !p.episode.locked && (
        <View style={s.center} pointerEvents="none"><View style={s.bigPlay}><Icon name="play" size={34} color="#fff" /></View></View>
      )}
      {boost && (
        <View style={s.boost} pointerEvents="none"><Txt bold size={13}>{t('player.boost')}</Txt></View>
      )}
      {muted && p.active && (
        <Pressable style={s.muted} onPress={() => video.current?.unmute()}>
          <Icon name="volumeOff" size={16} /><Txt size={12}>{t('player.tapUnmute')}</Txt>
        </Pressable>
      )}

      {/* 进度条 */}
      {p.active && !p.episode.locked && (
        <View style={[s.barWrap, { bottom: p.barBottom ?? 0 }]} pointerEvents="box-none">
          {(p.showTimes || dragging || paused) && pos.dur > 0 && (
            <Txt size={11} color="#ddd" style={s.times}>{fmtTime(pos.at)} / {fmtTime(pos.dur)}</Txt>
          )}
          <View
            ref={bar}
            style={s.barHit}
            onStartShouldSetResponder={() => true}
            onResponderGrant={(e) => {
              setDragging(true);
              const ev = e.nativeEvent.pageX;
              bar.current?.measureInWindow((x, _y, w) => { barBox.current = { x, w: w || 1 }; seekFromEvent({ nativeEvent: { pageX: ev } } as GestureResponderEvent); });
            }}
            onResponderMove={seekFromEvent}
            onResponderRelease={() => setDragging(false)}
            onResponderTerminate={() => setDragging(false)}
          >
            <View style={[s.track, dragging && { height: 4 }]}>
              <View style={[s.fill, { width: `${pos.dur > 0 ? Math.min(100, (pos.at / pos.dur) * 100) : 0}%` }]} />
            </View>
          </View>
        </View>
      )}
    </View>
  );
});

const s = StyleSheet.create({
  dim: { opacity: 0.35 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  lockBox: { alignItems: 'center', gap: 8, backgroundColor: 'rgba(15,15,22,0.85)', padding: 20, borderRadius: 16, marginHorizontal: 40 },
  retry: { marginTop: 6, backgroundColor: colors.brand, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 6 },
  bigPlay: { width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
  boost: { position: 'absolute', top: '42%', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 5 },
  muted: { position: 'absolute', top: '30%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  barWrap: { position: 'absolute', left: 0, right: 0 },
  times: { alignSelf: 'flex-end', marginRight: 12, marginBottom: 2, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 3 },
  barHit: { height: 18, justifyContent: 'flex-end', paddingHorizontal: 0 },
  track: { height: 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  fill: { height: '100%', backgroundColor: '#fff' },
});
