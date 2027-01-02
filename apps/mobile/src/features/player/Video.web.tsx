/**
 * 网页版播放器：浏览器自带 HLS（Safari、安卓 Chrome）就直接用；不支持的（电脑 Chrome / Edge / Firefox）用 hls.js。
 * 浏览器不允许「有声自动播放」时先静音播放，提示用户点一下开声音。
 */
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { VideoHandle, VideoProps } from './types';

type HlsT = import('hls.js').default;

export const Video = forwardRef<VideoHandle, VideoProps>(function Video(p, ref) {
  const el = useRef<HTMLVideoElement | null>(null);
  const hls = useRef<HlsT | null>(null);
  const cb = useRef(p); cb.current = p;

  const tryPlay = () => {
    const v = el.current; if (!v) return;
    v.play().then(() => cb.current.onMutedAutoplay?.(v.muted)).catch(() => {
      if (!v.muted) { v.muted = true; v.play().then(() => cb.current.onMutedAutoplay?.(true)).catch(() => {}); }
    });
  };

  useEffect(() => {
    const v = el.current; if (!v || !p.uri) return;
    let cancelled = false;
    hls.current?.destroy(); hls.current = null;
    const at = p.startAt ?? 0;
    const onMeta = () => { if (at > 0) v.currentTime = at; if (cb.current.playing) tryPlay(); };
    v.addEventListener('loadedmetadata', onMeta, { once: true });
    if (v.canPlayType('application/vnd.apple.mpegurl')) { v.src = p.uri; }
    else {
      void import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) { cb.current.onError?.(); return; }
        const h = new Hls({ maxBufferLength: 20 });
        h.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) cb.current.onError?.(); });
        h.loadSource(p.uri!); h.attachMedia(v); hls.current = h;
      });
    }
    return () => { cancelled = true; v.removeEventListener('loadedmetadata', onMeta); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.uri]);
  useEffect(() => () => { hls.current?.destroy(); }, []);
  useEffect(() => { const v = el.current; if (!v) return; if (p.playing) { if (v.readyState >= 1) tryPlay(); } else v.pause(); }, [p.playing]);
  useEffect(() => { if (el.current) el.current.playbackRate = p.rate; }, [p.rate]);
  useEffect(() => { if (el.current) el.current.loop = !!p.loop; }, [p.loop]);

  useImperativeHandle(ref, () => ({
    seek: (sec) => { if (el.current) el.current.currentTime = Math.max(0, sec); },
    fullscreen: () => { void el.current?.requestFullscreen?.().catch(() => {}); },
    unmute: () => { if (el.current) { el.current.muted = false; cb.current.onMutedAutoplay?.(false); } },
  }), []);

  return (
    <View style={[StyleSheet.absoluteFill, p.style]} pointerEvents="none">
      {createElement('video', {
        ref: el, playsInline: true, preload: 'auto', 'webkit-playsinline': 'true', disablePictureInPicture: true, controlsList: 'nodownload',
        onContextMenu: (e: Event) => e.preventDefault(),
        style: { width: '100%', height: '100%', objectFit: p.fit, backgroundColor: '#000', display: 'block' },
        onTimeUpdate: (e: { currentTarget: HTMLVideoElement }) => cb.current.onTime?.(e.currentTarget.currentTime, e.currentTarget.duration || 0),
        onEnded: () => cb.current.onEnd?.(),
        onPlay: () => cb.current.onPlaying?.(true),
        onPause: () => cb.current.onPlaying?.(false),
        onError: () => { if (!hls.current) cb.current.onError?.(); },
      })}
    </View>
  );
});
