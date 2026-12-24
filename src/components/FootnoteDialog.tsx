import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Colors, ui } from '../constants/theme';
import type { BookNote } from '../types';

/** A book's footnote, opened by tapping its raised mark in the text (LYR-314) */
export default function FootnoteDialog({ note, onClose }: { note: BookNote | null; onClose: () => void }) {
  if (!note) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close the footnote" />
        <View style={styles.box}>
          <Text style={styles.title}>{`Footnote ${note.label}`}</Text>
          <ScrollView style={styles.scroll}>
            <Text style={styles.text} selectable>{note.text}</Text>
          </ScrollView>
          <Pressable style={({ pressed }) => [styles.close, pressed && ui.pressed]} onPress={onClose} accessibilityRole="button">
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  box: { backgroundColor: Colors.surface, borderRadius: 16, padding: 20, width: '85%', maxWidth: 440, maxHeight: '75%' },
  title: { fontSize: 18, fontWeight: '700', color: Colors.text, marginBottom: 12 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  text: { fontSize: 16, lineHeight: 24, color: Colors.text },
  close: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, marginTop: 12, borderRadius: 10, backgroundColor: Colors.primary },
  closeText: { color: Colors.white, fontSize: 15, fontWeight: '600' },
});
