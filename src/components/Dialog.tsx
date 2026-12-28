import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import AppModal from './AppModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radius, ui } from '../constants/theme';
import { InModal } from './InModal';
import { Text } from './Text';

interface DialogProps {
  visible: boolean;
  title: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Android's Back, Escape, the X and (unless turned off) a tap outside */
  onClose: () => void;
  /** A button of the dialog's own at the end of the title's row, before the X */
  action?: React.ReactNode;
  /** An X beside the title, for a dialog without buttons */
  closeButton?: boolean;
  /** A back arrow before the title, for a dialog with steps */
  onBack?: () => void;
  backLabel?: string;
  /** Off for a dialog where a stray tap would lose what was typed or picked */
  closeOnOutsideTap?: boolean;
  /** At the top of the screen, so the keyboard doesn't cover its fields */
  atTop?: boolean;
  /** Scrolls the children; leave out for one with a list of its own */
  scroll?: boolean;
  maxWidth?: number;
  /**
   * Drawn on the screen itself, where this style puts it, instead of over the whole app, so a word's card can open
   * above it (LYR-486). Android's Back is then the screen's to handle
   */
  inline?: StyleProp<ViewStyle>;
  /** Under the children, always in view: usually DialogButtons */
  footer?: React.ReactNode;
  children?: React.ReactNode;
}

/** The app's popup: a card over the dimmed screen. Every dialog uses it, so they all look and close the same (LYR-347) */
export default function Dialog({ visible, title, icon, onClose, action, closeButton, onBack, backLabel = 'Back', closeOnOutsideTap = true, atTop, scroll, maxWidth = 440, inline, footer, children }: DialogProps) {
  const insets = useSafeAreaInsets();
  const close = useRef(onClose);
  close.current = onClose;
  const escapes = !!inline && visible && Platform.OS === 'web';
  useEffect(() => {
    if (!escapes || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [escapes]);
  if (inline && !visible) return null;
  const card = (
      <View style={[styles.overlay, atTop && styles.overlayTop, inline ? [styles.inline, inline] : { paddingTop: 16 + insets.top, paddingBottom: 16 + insets.bottom }]}>
        {/* Behind the card, not around it, so it doesn't take the touches of the lists inside */}
        {closeOnOutsideTap && <Pressable style={styles.outside} onPress={onClose} accessibilityLabel="Close" />}
        <View style={[styles.card, { maxWidth }]}>
          <View style={styles.header}>
            {onBack && (
              <TouchableOpacity onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel={backLabel}>
                <Ionicons name="arrow-back" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            )}
            {icon && <Ionicons name={icon} size={20} color={Colors.primaryLight} />}
            <Text style={styles.title}>{title}</Text>
            {action}
            {closeButton && (
              <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
          {scroll ? (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={atTop}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
          {footer}
        </View>
      </View>
  );
  if (inline) return card;
  return (
    <AppModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <InModal.Provider value>{card}</InModal.Provider>
    </AppModal>
  );
}

interface DialogButtonsProps {
  onCancel?: () => void;
  cancelText?: string;
  confirmText?: string;
  onConfirm?: () => void;
  /** Red, for deleting */
  destructive?: boolean;
  /** The confirm button can't be pressed yet */
  disabled?: boolean;
  /** A spinner in place of the confirm text; no button can be pressed meanwhile */
  loading?: boolean;
  /** A third choice between cancel and confirm, e.g. Archive instead of Delete */
  altText?: string;
  onAlt?: () => void;
}

/** A dialog's buttons, at its bottom right */
export function DialogButtons({ onCancel, cancelText = 'Cancel', confirmText, onConfirm, destructive, disabled, loading, altText, onAlt }: DialogButtonsProps) {
  return (
    <View style={styles.buttons}>
      {onCancel && (
        <Pressable
          style={({ pressed }) => [styles.button, pressed && ui.pressed]}
          onPress={onCancel}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={cancelText}
          accessibilityState={{ disabled: !!loading }}
        >
          <Text style={styles.cancelText}>{cancelText}</Text>
        </Pressable>
      )}
      {altText && onAlt && (
        <Pressable style={({ pressed }) => [styles.button, styles.alt, pressed && ui.pressed]} onPress={onAlt} disabled={loading} accessibilityRole="button" accessibilityLabel={altText}>
          <Text style={styles.confirmText}>{altText}</Text>
        </Pressable>
      )}
      {confirmText && (
        <Pressable
          style={({ pressed }) => [styles.button, styles.confirm, destructive && styles.destructive, (disabled || loading) && ui.disabled, pressed && ui.pressed]}
          onPress={onConfirm}
          disabled={disabled || loading}
          accessibilityRole="button"
          accessibilityLabel={confirmText}
          accessibilityState={{ disabled: !!(disabled || loading) }}
        >
          {loading ? <ActivityIndicator color={Colors.white} size="small" /> : <Text style={styles.confirmText}>{confirmText}</Text>}
        </Pressable>
      )}
    </View>
  );
}

/** What dialogs' content shares: a paragraph of text, and a text field with its label */
export const dialogStyles = StyleSheet.create({
  message: { fontSize: 15, lineHeight: 22, color: Colors.textSecondary },
  hint: { fontSize: 13, lineHeight: 19, color: Colors.textSecondary },
  label: { fontSize: 13, color: Colors.textSecondary },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
    color: Colors.text,
    fontSize: 16,
  },
});

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 16 },
  inline: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flex: 0, zIndex: 20, paddingVertical: 16 },
  overlayTop: { justifyContent: 'flex-start' },
  outside: { ...StyleSheet.absoluteFillObject, ...({ cursor: 'auto' } as object) },
  card: { ...ui.dialog, width: '100%', maxHeight: '100%', alignSelf: 'center', padding: 20, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: Colors.text },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: 10 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  button: { minHeight: 44, minWidth: 64, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.button },
  confirm: { paddingHorizontal: 20, backgroundColor: Colors.primary },
  destructive: { backgroundColor: Colors.danger },
  alt: { backgroundColor: Colors.surfaceLight },
  cancelText: { fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  confirmText: { fontSize: 15, fontWeight: '600', color: Colors.white },
});
