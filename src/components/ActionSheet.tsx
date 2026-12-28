import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import AppModal from './AppModal';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { InModal } from './InModal';
import { Text } from './Text';

/** What to do with something held, from the bottom of the screen: a line in Learn, a word in Words, a book (LYR-347) */
export default function ActionSheet({ visible, onClose, ...sheet }: SheetProps & { visible: boolean }) {
  return (
    <AppModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Measures the system's buttons from inside the Modal, a window of its own on Android */}
      <SafeAreaProvider>
        <Sheet onClose={onClose} {...sheet} />
      </SafeAreaProvider>
    </AppModal>
  );
}

interface SheetProps {
  onClose: () => void;
  /** What the buttons act on, unless it still shows behind the sheet */
  head?: React.ReactNode;
  children: React.ReactNode;
  /** The screen behind stays as bright, to read what was held there */
  clear?: boolean;
  /** Its rows scroll past this height */
  maxHeight?: number;
  /** Its height with every row shown, and the screen's */
  onSize?: (height: number, screen: number) => void;
}

function Sheet({ onClose, head, children, clear, maxHeight, onSize }: SheetProps) {
  // Only just clear of the system's buttons
  const bottomSpace = useSafeAreaInsets().bottom + 12;
  const [screen, setScreen] = useState(0);
  const [rows, setRows] = useState(0);
  useEffect(() => {
    if (screen && rows) onSize?.(Math.ceil(rows), screen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, rows]);
  return (
    <View style={styles.overlay} onLayout={(e) => setScreen(e.nativeEvent.layout.height)}>
      <Pressable style={[styles.backdrop, !clear && styles.dim]} onPress={onClose} accessibilityLabel="Close" />
      <ScrollView
        style={[styles.sheet, { maxHeight: maxHeight ?? '100%' }]}
        contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
        onContentSizeChange={(_w, h) => setRows(h)}
        bounces={false}
        showsVerticalScrollIndicator={maxHeight !== undefined}
      >
        {head !== undefined && <View style={styles.head}>{head}</View>}
        <InModal.Provider value>{children}</InModal.Provider>
      </ScrollView>
    </View>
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
  /** A small pill at the row's end, e.g. the points it can earn */
  pill?: string;
  /** Read out in place of the label, e.g. to say what the pill means */
  spoken?: string;
  /** A control after the label, e.g. the line's language picker */
  children?: React.ReactNode;
}

export function SheetAction({ icon, label, onPress, destructive, pill, spoken, children }: SheetActionProps) {
  const content = (
    <>
      {typeof icon === 'string' ? <Ionicons name={icon} size={22} color={destructive ? Colors.danger : Colors.primaryLight} /> : icon}
      <Text style={[styles.label, destructive && { color: Colors.danger }]}>{label}</Text>
      {pill !== undefined && (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{pill}</Text>
        </View>
      )}
      {children && <View style={styles.control}>{children}</View>}
    </>
  );
  if (!onPress) return <View style={[styles.action, styles.actionWithControl]}>{content}</View>;
  return (
    <TouchableOpacity style={styles.action} onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken ?? label}>
      {content}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, ...({ cursor: 'auto' } as object) },
  dim: { backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 0, backgroundColor: Colors.background, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  content: { paddingTop: 16, paddingHorizontal: 16, gap: 6 },
  head: { paddingHorizontal: 4, paddingBottom: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surface },
  actionWithControl: { paddingVertical: 6, paddingRight: 6 },
  label: { flexShrink: 1, fontSize: 16, color: Colors.text },
  control: { flex: 1 },
  pill: { marginLeft: 'auto', flexShrink: 0, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: Colors.surfaceLight },
  pillText: { fontSize: 14, fontWeight: '700', color: Colors.primaryLight },
});
