/** 根布局：字体 → 远程配置 → 多语言 → 强制更新检查 → 登录状态 → 页面 */
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { NotoSansKhmer_400Regular, NotoSansKhmer_700Bold } from '@expo-google-fonts/noto-sans-khmer';
import Constants from 'expo-constants';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConfigProvider, versionLess } from '../lib/config';
import { I18nProvider, useI18n } from '../i18n';
import { SessionProvider } from '../lib/session';
import { Txt } from '../components/Txt';
import { colors } from '../lib/theme';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ NotoSansKhmer_400Regular, NotoSansKhmer_700Bold });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ConfigProvider>
        {(cfg) => (
          <I18nProvider enabled={cfg.languages.enabled} defaultLang={cfg.languages.default}>
            {versionLess(Constants.expoConfig?.version ?? '0.0.0', cfg.app.minVersion)
              ? <ForceUpdate apkUrl={cfg.app.apkUrl} />
              : (
                <SessionProvider>
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="login" options={{ presentation: 'modal' }} />
                  </Stack>
                </SessionProvider>
              )}
          </I18nProvider>
        )}
      </ConfigProvider>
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
