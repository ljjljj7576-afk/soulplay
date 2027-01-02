/** 登录：SoulFrame 账号（邮箱 → 验证码，60 秒后可重发）。和 SoulFrame 网页是同一个账号、同一个积分钱包 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../components/Txt';
import { useI18n } from '../i18n';
import { ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { colors, fonts } from '../lib/theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { t, lang } = useI18n();
  const { sendCode, login } = useSession();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const errText = (e: unknown) => (e instanceof ApiError ? t(e.messageKey, { left: String(e.details?.left ?? ''), sec: String(e.details?.sec ?? '') }) : t('errors.internal'));

  const onSend = async () => {
    const em = email.trim().toLowerCase();
    if (!EMAIL_RE.test(em)) { setErr(t('login.badEmail')); return; }
    setBusy(true); setErr('');
    try {
      const r = await sendCode(em, lang);
      setStep('code'); setWait(60);
      if (r.devCode) setCode(r.devCode); // 开发模式：自动填入
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };

  const onLogin = async () => {
    if (!/^\d{6}$/.test(code)) { setErr(t('login.badCode')); return; }
    setBusy(true); setErr('');
    try {
      await login(email.trim().toLowerCase(), code);
      if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.wrap, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12}><Txt size={22}>‹</Txt></Pressable>
        <Txt bold size={26} style={{ marginTop: 24 }}>Soul<Txt bold size={26} color={colors.brand}>Play</Txt></Txt>
        <Txt color={colors.sub} style={{ marginBottom: 24 }}>{t('login.subtitle')}</Txt>

        <Txt size={13} color={colors.sub}>{t('login.email')}</Txt>
        <TextInput
          style={styles.input} value={email} onChangeText={setEmail} editable={step === 'email' && !busy}
          autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="name@example.com" placeholderTextColor={colors.sub}
        />

        {step === 'code' && (
          <>
            <Txt size={13} color={colors.sub} style={{ marginTop: 14 }}>{t('login.codeSent', { email: email.trim() })}</Txt>
            <TextInput
              style={[styles.input, styles.code]} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} placeholder="000000" placeholderTextColor={colors.sub}
            />
            <View style={styles.row}>
              <Pressable onPress={() => { setStep('email'); setCode(''); setErr(''); }}><Txt size={13} color={colors.sub}>{t('login.changeEmail')}</Txt></Pressable>
              <Pressable disabled={wait > 0 || busy} onPress={onSend}>
                <Txt size={13} color={wait > 0 ? colors.sub : colors.brand}>{wait > 0 ? t('login.resendIn', { s: wait }) : t('login.resend')}</Txt>
              </Pressable>
            </View>
          </>
        )}

        {!!err && <Txt size={13} color="#ff6b6b" style={{ marginTop: 10 }}>{err}</Txt>}

        <Pressable style={[styles.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={step === 'email' ? onSend : onLogin}>
          {busy ? <ActivityIndicator color="#fff" /> : <Txt bold>{step === 'email' ? t('login.sendCode') : t('login.submit')}</Txt>}
        </Pressable>
        <Txt size={12} color={colors.sub} style={{ marginTop: 16, textAlign: 'center' }}>{t('login.agree')}</Txt>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 24 },
  input: { marginTop: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 16, fontFamily: fonts.regular },
  code: { fontSize: 24, letterSpacing: 8, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  btn: { marginTop: 24, backgroundColor: colors.brand, borderRadius: 24, alignItems: 'center', paddingVertical: 12 },
});
