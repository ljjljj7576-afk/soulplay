/** 剧场：分类 / 榜单 / 专题（第二步接接口） */
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../../components/Txt';
import { useI18n } from '../../i18n';
import { colors } from '../../lib/theme';

export default function TheaterScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingHorizontal: 16 }}>
      <Txt bold size={22}>{t('theater.title')}</Txt>
      <Txt color={colors.sub} style={{ marginTop: 12 }}>{t('theater.soon')}</Txt>
    </View>
  );
}
