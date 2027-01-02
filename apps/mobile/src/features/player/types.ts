import type { StyleProp, ViewStyle } from 'react-native';

export type VideoProps = {
  uri: string | null;
  playing: boolean;
  rate: number;
  /** 开始位置（秒）：每换一个 uri 生效一次 */
  startAt?: number;
  fit: 'cover' | 'contain';
  loop?: boolean;
  style?: StyleProp<ViewStyle>;
  onTime?: (pos: number, dur: number) => void;
  onEnd?: () => void;
  onPlaying?: (playing: boolean) => void;
  onError?: () => void;
  /** 浏览器不让有声自动播放：已静音播放，提示用户点一下开声音 */
  onMutedAutoplay?: (muted: boolean) => void;
};
export type VideoHandle = { seek: (sec: number) => void; fullscreen: () => void; unmute: () => void };
