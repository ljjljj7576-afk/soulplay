/** 底部三个标签：首页（竖屏滑动）/ 剧场 / 我的 */
import { Tabs } from 'expo-router/tabs';
import { useI18n } from '../../i18n';
import { colors, fonts } from '../../lib/theme';

export default function TabsLayout() {
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.sub,
        tabBarLabelStyle: { fontFamily: fonts.regular, fontSize: 12 },
        tabBarIconStyle: { display: 'none' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tab.home') }} />
      <Tabs.Screen name="theater" options={{ title: t('tab.theater') }} />
      <Tabs.Screen name="me" options={{ title: t('tab.me') }} />
    </Tabs>
  );
}
