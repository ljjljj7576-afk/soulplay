/** 网页版在电脑大屏上：App 放在中间，最宽 480（和手机一样的竖屏体验）。手机上就是屏幕宽度 */
import { Platform, useWindowDimensions } from 'react-native';

export const MAX_APP_WIDTH = 480;
export function useAppSize() {
  const { width, height } = useWindowDimensions();
  return { width: Platform.OS === 'web' ? Math.min(width, MAX_APP_WIDTH) : width, height };
}
