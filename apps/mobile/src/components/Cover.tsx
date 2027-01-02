/** 封面图：没有图时显示渐变底 + 剧名，图片加载失败也一样 */
import { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Txt } from './Txt';
import { colors } from '../lib/theme';

const TINTS = ['#3b1d2e', '#1d2a3b', '#2e2a1d', '#1d3b33', '#2b1d3b'];
const tintOf = (s: string) => TINTS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];

export function Cover({ uri, title, style, radius = 10, children }: { uri: string | null | undefined; title?: string; style?: StyleProp<ViewStyle>; radius?: number; children?: React.ReactNode }) {
  const [bad, setBad] = useState(false);
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: tintOf(title ?? '') }, style]}>
      {uri && !bad
        ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setBad(true)} />
        : <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 8 }]}>
            <Txt bold size={13} color={colors.text} numberOfLines={3} style={{ textAlign: 'center', opacity: 0.8 }}>{title}</Txt>
          </View>}
      {children}
    </View>
  );
}
