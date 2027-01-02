/** 手机版播放器：expo-video（Android ExoPlayer / iOS AVPlayer，原生支持 HLS） */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { VideoHandle, VideoProps } from './types';

export const Video = forwardRef<VideoHandle, VideoProps>(function Video(p, ref) {
  const view = useRef<VideoView>(null);
  const cb = useRef(p); cb.current = p;
  const player = useVideoPlayer(null, (pl) => { pl.timeUpdateEventInterval = 0.5; });
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (!p.uri) return;
    started.current = null;
    void player.replaceAsync({ uri: p.uri, contentType: 'hls' }).catch(() => cb.current.onError?.());
  }, [p.uri, player]);
  useEffect(() => { player.loop = !!p.loop; }, [p.loop, player]);
  useEffect(() => { player.playbackRate = p.rate; }, [p.rate, player]);
  useEffect(() => { if (p.playing) player.play(); else player.pause(); }, [p.playing, p.uri, player]);

  useEffect(() => {
    const subs = [
      player.addListener('timeUpdate', (e) => cb.current.onTime?.(e.currentTime, player.duration || 0)),
      player.addListener('playToEnd', () => cb.current.onEnd?.()),
      player.addListener('playingChange', (e) => cb.current.onPlaying?.(e.isPlaying)),
      player.addListener('statusChange', (e) => {
        if (e.status === 'error') cb.current.onError?.();
        if (e.status === 'readyToPlay' && started.current !== cb.current.uri) {
          started.current = cb.current.uri;
          const at = cb.current.startAt ?? 0;
          if (at > 0) player.currentTime = at;
          if (cb.current.playing) player.play();
        }
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [player]);

  useImperativeHandle(ref, () => ({
    seek: (sec) => { player.currentTime = Math.max(0, sec); },
    fullscreen: () => { void view.current?.enterFullscreen(); },
    unmute: () => { player.muted = false; },
  }), [player]);

  return <VideoView ref={view} player={player} style={[StyleSheet.absoluteFill, p.style]} contentFit={p.fit} nativeControls={false} />;
});
