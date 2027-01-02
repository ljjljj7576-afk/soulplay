/** 底部弹出面板（点空白处关闭） */
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_APP_WIDTH } from '../lib/layout';
import { colors } from '../lib/theme';

export function Sheet({ open, onClose, children, maxHeight = '75%' }: { open: boolean; onClose: () => void; children: React.ReactNode; maxHeight?: `${number}%` }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityRole="button" />
      <View style={[s.panel, { maxHeight, paddingBottom: insets.bottom + 12 }]}>
        <View style={s.grip} />
        {children}
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  panel: { width: '100%', maxWidth: MAX_APP_WIDTH, alignSelf: 'center', backgroundColor: colors.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 16, paddingTop: 8 },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 10 },
});
