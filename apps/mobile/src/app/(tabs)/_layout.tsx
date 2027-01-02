/** 底部三个标签：首页（竖屏刷剧）/ 剧场 / 我的 */
import { Tabs } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { colors, fonts } from '../../lib/theme';

export default function TabsLayout() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, height: 58 + insets.bottom, paddingTop: 4 },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.sub,
        tabBarLabelStyle: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 18 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tab.home'), tabBarIcon: ({ color }) => <Icon name="home" size={22} color={String(color)} /> }} />
      <Tabs.Screen name="theater" options={{ title: t('tab.theater'), tabBarIcon: ({ color }) => <Icon name="theater" size={22} color={String(color)} /> }} />
      <Tabs.Screen name="me" options={{ title: t('tab.me'), tabBarIcon: ({ color }) => <Icon name="me" size={22} color={String(color)} /> }} />
    </Tabs>
  );
}
