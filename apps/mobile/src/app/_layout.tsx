/** 根布局：字体 → 远程配置 → 多语言 → 强制更新检查 → 登录状态 → 播放设置 → 页面 */
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { MAX_APP_WIDTH } from '../lib/layout';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { NotoSansKhmer_400Regular, NotoSansKhmer_700Bold } from '@expo-google-fonts/noto-sans-khmer';
import Constants from 'expo-constants';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConfigProvider, versionLess } from '../lib/config';
import { I18nProvider, useI18n } from '../i18n';
import { SessionProvider } from '../lib/session';
import { PrefsProvider } from '../lib/prefs';
import { Txt } from '../components/Txt';
import { colors } from '../lib/theme';

/** 网页版在电脑上：App 居中，最宽 480，两边深色 */
function Frame({ children }: { children: React.ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return <View style={{ flex: 1, backgroundColor: '#050508', alignItems: 'center' }}><View style={{ flex: 1, width: '100%', maxWidth: MAX_APP_WIDTH, overflow: 'hidden' }}>{children}</View></View>;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ NotoSansKhmer_400Regular, NotoSansKhmer_700Bold });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Frame>
      <ConfigProvider>
        {(cfg) => (
          <I18nProvider enabled={cfg.languages.enabled} defaultLang={cfg.languages.default}>
            {versionLess(Constants.expoConfig?.version ?? '0.0.0', cfg.app.minVersion)
              ? <ForceUpdate apkUrl={cfg.app.apkUrl} />
              : (
                <SessionProvider>
                  <PrefsProvider>
                    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
                      <Stack.Screen name="(tabs)" />
                      <Stack.Screen name="watch/[id]" options={{ contentStyle: { backgroundColor: '#000' }, animation: 'slide_from_bottom' }} />
                      <Stack.Screen name="series/[id]" />
                      <Stack.Screen name="search" />
                      <Stack.Screen name="language" />
                      <Stack.Screen name="login" options={{ presentation: 'modal' }} />
                    </Stack>
                  </PrefsProvider>
                </SessionProvider>
              )}
          </I18nProvider>
        )}
      </ConfigProvider>
      </Frame>
    </SafeAreaProvider>
  );
}

/** 后台把最低版本调高后，旧版本 App 会停在这一页 */
function ForceUpdate({ apkUrl }: { apkUrl: string }) {
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <Txt bold size={18} style={{ textAlign: 'center' }}>{t('update.required')}</Txt>
      {!!apkUrl && (
        <Pressable style={styles.btn} onPress={() => Linking.openURL(apkUrl)}>
          <Txt bold>{t('update.button')}</Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 },
  btn: { backgroundColor: colors.brand, borderRadius: 24, paddingHorizontal: 28, paddingVertical: 10 },
});
