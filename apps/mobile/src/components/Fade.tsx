/** 简易渐变遮罩（多条半透明横条叠出来，不用额外装渐变库）：to = 'bottom' 越往下越暗 */
import { View, type StyleProp, type ViewStyle } from 'react-native';

export function Fade({ height, to = 'bottom', max = 0.6, style }: { height: number; to?: 'top' | 'bottom'; max?: number; style?: StyleProp<ViewStyle> }) {
  const n = 12;
  const bands = Array.from({ length: n }, (_, i) => {
    const k = to === 'bottom' ? (i + 1) / n : (n - i) / n;
    return <View key={i} style={{ flex: 1, backgroundColor: `rgba(0,0,0,${(max * k * k).toFixed(3)})` }} />;
  });
  return <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, height }, style]}>{bands}</View>;
}
