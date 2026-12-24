import React from 'react';
import { StyleSheet } from 'react-native';
import Dialog, { DialogButtons } from './Dialog';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import type { BookNote } from '../types';

/** A book's footnote, opened by tapping its raised mark in the text (LYR-314) */
export default function FootnoteDialog({ note, onClose }: { note: BookNote | null; onClose: () => void }) {
  if (!note) return null;
  return (
    <Dialog visible title={`Footnote ${note.label}`} onClose={onClose} scroll footer={<DialogButtons confirmText="Close" onConfirm={onClose} />}>
      <Text style={styles.text} selectable>{note.text}</Text>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24, color: Colors.text },
});
