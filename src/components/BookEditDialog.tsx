import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import { useBooks } from '../store/useBooks';
import type { Book } from '../types';

/** Edit book (LYR-214, from Book Settings): a book's title and author, as given when it was imported */
export default function BookEditDialog({ book, visible, onClose }: { book: Book; visible: boolean; onClose: () => void }) {
  const updateBook = useBooks((s) => s.updateBook);
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author ?? '');
  useEffect(() => {
    if (!visible) return;
    setTitle(book.title);
    setAuthor(book.author ?? '');
  }, [visible, book.title, book.author]);

  const save = () => {
    if (!title.trim()) return;
    updateBook(book.id, { title: title.trim(), author: author.trim() || undefined });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* At the top, so the keyboard doesn't cover it */}
      <View style={[styles.overlay, { paddingTop: 16 + insets.top }]}>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Text style={styles.title}>Edit book</Text>
          <Text style={styles.label}>Title</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} accessibilityLabel="Title" placeholderTextColor={Colors.textMuted} />
          <Text style={styles.label}>Author</Text>
          <TextInput style={styles.input} value={author} onChangeText={setAuthor} accessibilityLabel="Author" placeholder="Unknown" placeholderTextColor={Colors.textMuted} />
          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancel} onPress={onClose} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.confirm, !title.trim() && styles.disabled]} onPress={save} disabled={!title.trim()} accessibilityRole="button">
              <Text style={styles.confirmText}>Save</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-start', padding: 16 },
  sheet: { flexGrow: 0, width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 16 },
  content: { padding: 20, gap: 8 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  label: { fontSize: 13, color: Colors.textSecondary, marginTop: 8 },
  input: { backgroundColor: Colors.surfaceLight, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, color: Colors.text, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancel: { paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  cancelText: { color: Colors.textSecondary, fontSize: 15 },
  confirm: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  confirmText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  disabled: { opacity: 0.5 },
});
