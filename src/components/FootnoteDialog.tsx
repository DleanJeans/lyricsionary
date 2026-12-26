import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Dialog, { DialogButtons } from './Dialog';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import type { BookNote } from '../types';

/**
 * A book's footnote, opened by tapping its raised mark in the text (LYR-314). The reader passes the book's own
 * footnotes drawn as book text (LYR-486), and keeps the dialog on its screen so the word card opens over it.
 */
export default function FootnoteDialog({
  note,
  onClose,
  onDismiss = onClose,
  inline,
  children,
}: {
  note: BookNote | null;
  /** The Close button */
  onClose: () => void;
  /** Escape or a tap outside */
  onDismiss?: () => void;
  inline?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  if (!note) return null;
  return (
    <Dialog visible title={`Footnote ${note.label}`} onClose={onDismiss} inline={inline} scroll footer={<DialogButtons confirmText="Close" onConfirm={onClose} />}>
      {children ?? <Text style={styles.text} selectable>{note.text}</Text>}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24, color: Colors.text },
});
