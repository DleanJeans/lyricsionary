import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** What to do with something held, from the bottom of the screen: a line in Learn, a word in Words, a book (LYR-347) */
export default function ActionSheet({ visible, onClose, head, children }: { visible: boolean; onClose: () => void; head: React.ReactNode; children: React.ReactNode }) {
  const bottomSpace = Math.max(useSafeAreaInsets().bottom, 48) + 16;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: bottomSpace }]}>
          <View style={styles.head}>{head}</View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

interface SheetActionProps {
  /** An icon's name, or one drawn by the app */
  icon: React.ComponentProps<typeof Ionicons>['name'] | React.ReactElement;
  label: string;
  /** Left out when the row holds a control of its own (`children`) */
  onPress?: () => void;
  /** Red, for deleting */
  destructive?: boolean;
  /** A control after the label, e.g. the line's language picker */
  children?: React.ReactNode;
}

export function SheetAction({ icon, label, onPress, destructive, children }: SheetActionProps) {
  const content = (
    <>
      {typeof icon === 'string' ? <Ionicons name={icon} size={22} color={destructive ? Colors.danger : Colors.primaryLight} /> : icon}
      <Text style={[styles.label, destructive && { color: Colors.danger }]}>{label}</Text>
      {children && <View style={styles.control}>{children}</View>}
    </>
  );
  if (!onPress) return <View style={[styles.action, styles.actionWithControl]}>{content}</View>;
  return (
    <TouchableOpacity style={styles.action} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {content}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', ...({ cursor: 'auto' } as object) },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 16, paddingHorizontal: 16, gap: 6, backgroundColor: Colors.background, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  head: { paddingHorizontal: 4, paddingBottom: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surface },
  actionWithControl: { paddingVertical: 6, paddingRight: 6 },
  label: { flexShrink: 1, fontSize: 16, color: Colors.text },
  control: { flex: 1 },
});
