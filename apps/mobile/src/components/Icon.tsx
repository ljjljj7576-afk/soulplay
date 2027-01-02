/** 线条图标（react-native-svg），24×24 画布 */
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { colors } from '../lib/theme';

export type IconName =
  | 'home' | 'theater' | 'me' | 'heart' | 'heartFill' | 'star' | 'starFill' | 'share' | 'list' | 'play' | 'pause' | 'back'
  | 'chevron' | 'lock' | 'search' | 'more' | 'check' | 'close' | 'fullscreen' | 'fire' | 'trash' | 'globe' | 'volumeOff';

const P: Record<IconName, (c: string) => React.ReactNode> = {
  home: (c) => <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" stroke={c} strokeWidth={1.8} fill="none" strokeLinejoin="round" />,
  theater: (c) => <><Rect x={3} y={5} width={18} height={14} rx={2.5} stroke={c} strokeWidth={1.8} fill="none" /><Path d="M10 9.5v5l4.5-2.5z" fill={c} /></>,
  me: (c) => <><Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={1.8} fill="none" /><Path d="M4 21c1.2-4 4.2-6 8-6s6.8 2 8 6" stroke={c} strokeWidth={1.8} fill="none" strokeLinecap="round" /></>,
  heart: (c) => <Path d="M12 20.5s-8-4.9-8-11A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 20 9.5c0 6.1-8 11-8 11z" stroke={c} strokeWidth={1.8} fill="none" strokeLinejoin="round" />,
  heartFill: (c) => <Path d="M12 20.5s-8-4.9-8-11A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 20 9.5c0 6.1-8 11-8 11z" fill={c} />,
  star: (c) => <Path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" stroke={c} strokeWidth={1.8} fill="none" strokeLinejoin="round" />,
  starFill: (c) => <Path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill={c} />,
  share: (c) => <Path d="M14 5l6 6-6 6M20 11h-8a8 8 0 0 0-8 8" stroke={c} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  list: (c) => <Path d="M4 6h16M4 12h16M4 18h10" stroke={c} strokeWidth={1.8} strokeLinecap="round" />,
  play: (c) => <Path d="M7 4.5v15l12.5-7.5z" fill={c} />,
  pause: (c) => <><Rect x={6} y={4.5} width={4} height={15} rx={1} fill={c} /><Rect x={14} y={4.5} width={4} height={15} rx={1} fill={c} /></>,
  back: (c) => <Path d="M15 4l-8 8 8 8" stroke={c} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  chevron: (c) => <Path d="M9 5l7 7-7 7" stroke={c} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  lock: (c) => <><Rect x={5} y={10.5} width={14} height={10} rx={2} stroke={c} strokeWidth={1.8} fill="none" /><Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke={c} strokeWidth={1.8} fill="none" /></>,
  search: (c) => <><Circle cx={11} cy={11} r={6.5} stroke={c} strokeWidth={1.8} fill="none" /><Path d="m16 16 4.5 4.5" stroke={c} strokeWidth={1.8} strokeLinecap="round" /></>,
  more: (c) => <><Circle cx={5} cy={12} r={1.8} fill={c} /><Circle cx={12} cy={12} r={1.8} fill={c} /><Circle cx={19} cy={12} r={1.8} fill={c} /></>,
  check: (c) => <Path d="m5 12.5 4.5 4.5L19 7.5" stroke={c} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  close: (c) => <Path d="M6 6l12 12M18 6 6 18" stroke={c} strokeWidth={2} strokeLinecap="round" />,
  fullscreen: (c) => <Path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke={c} strokeWidth={1.8} fill="none" strokeLinecap="round" />,
  fire: (c) => <Path d="M12 21c-4 0-7-2.7-7-6.6 0-3.4 2.4-5.4 3.6-8.4.5 2 1.6 3 2.6 3.4C11 6 12.6 4 14.8 3c-.4 2.9 1.2 4.6 2.6 6.4 1 1.3 1.6 2.9 1.6 4.9C19 18.3 16 21 12 21z" fill={c} />,
  trash: (c) => <Path d="M5 7h14M10 7V4.5h4V7M6.5 7l1 13h9l1-13" stroke={c} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  globe: (c) => <><Circle cx={12} cy={12} r={8.5} stroke={c} strokeWidth={1.8} fill="none" /><Path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.5 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.5-3.5-8.5s1-5.9 3.5-8.5z" stroke={c} strokeWidth={1.6} fill="none" /></>,
  volumeOff: (c) => <><Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill={c} /><Path d="m15.5 9.5 5 5M20.5 9.5l-5 5" stroke={c} strokeWidth={1.8} strokeLinecap="round" /></>,
};

export function Icon({ name, size = 24, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">{P[name](color)}</Svg>;
}
