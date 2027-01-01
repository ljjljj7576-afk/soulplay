/** 全 App 统一的文字组件：自动用高棉文字体，行高放宽（高棉文上下标多，行高太小会被裁掉） */
import { Text, type TextProps } from 'react-native';
import { colors, fonts } from '../lib/theme';

export function Txt({ style, bold, size = 15, color = colors.text, ...rest }: TextProps & { bold?: boolean; size?: number; color?: string }) {
  return (
    <Text
      {...rest}
      style={[{ fontFamily: bold ? fonts.bold : fonts.regular, fontSize: size, lineHeight: Math.round(size * 1.6), color }, style]}
    />
  );
}
