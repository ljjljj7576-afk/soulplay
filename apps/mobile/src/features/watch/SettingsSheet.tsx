/** 播放设置：清晰度 / 省流量 / 跳过片头片尾 / 倍速 / 睡眠定时 */
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Sheet } from '../../components/Sheet';
import { Txt } from '../../components/Txt';
import { useI18n } from '../../i18n';
import { QUALITIES, SPEEDS, usePrefs } from '../../lib/prefs';
import { colors } from '../../lib/theme';

export type Sleep = 'off' | 'ep' | 15 | 30 | 60;
export const SLEEPS: Sleep[] = ['off', 'ep', 15, 30, 60];

export function SettingsSheet({ open, onClose, available, sleep, setSleep }: {
  open: boolean; onClose: () => void; available: string[]; sleep: Sleep; setSleep: (s: Sleep) => void;
}) {
  const { t } = useI18n();
  const { prefs, set } = usePrefs();
  return (
    <Sheet open={open} onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>
        <Txt bold size={17}>{t('settings.title')}</Txt>
        <Section label={t('settings.quality')}>
          {QUALITIES.map((q) => (
            <Chip key={q} on={prefs.quality === q} disabled={q !== 'auto' && available.length > 0 && !available.includes(q)}
              label={q === 'auto' ? t('settings.auto') : q.toUpperCase()} onPress={() => set({ quality: q })} />
          ))}
        </Section>
        <Row title={t('settings.saver')} sub={t('settings.saverSub')} value={prefs.dataSaver} onChange={(v) => set({ dataSaver: v })} />
        <Row title={t('settings.skip')} sub={t('settings.skipSub')} value={prefs.skipIntro} onChange={(v) => set({ skipIntro: v })} />
        <Section label={t('settings.speed')}>
          {SPEEDS.map((x) => <Chip key={x} on={prefs.speed === x} label={`${x}x`} onPress={() => set({ speed: x })} />)}
        </Section>
        <Section label={t('settings.sleep')}>
          {SLEEPS.map((x) => (
            <Chip key={String(x)} on={sleep === x} onPress={() => setSleep(x)}
              label={x === 'off' ? t('settings.sleepOff') : x === 'ep' ? t('settings.sleepEp') : t('settings.sleepMin', { n: x })} />
          ))}
        </Section>
      </ScrollView>
    </Sheet>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} color={colors.sub}>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}
function Chip({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[st.chip, on && st.chipOn, disabled && { opacity: 0.35 }]} accessibilityState={{ selected: on, disabled }}>
      <Txt bold={on} size={14} color={on ? '#fff' : '#c9c7d1'}>{label}</Txt>
    </Pressable>
  );
}
function Row({ title, sub, value, onChange }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Txt size={15}>{title}</Txt>
        <Txt size={12} color={colors.sub}>{sub}</Txt>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.brand, false: '#3a3946' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
    </View>
  );
}
const st = StyleSheet.create({
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.brand },
});
