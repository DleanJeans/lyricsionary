import React, { useEffect, useState } from 'react';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import { Text, TextInput } from './Text';
import { Colors } from '../constants/theme';
import { useBooks } from '../store/useBooks';
import type { Book } from '../types';

/** Edit book (LYR-214, from Book Settings): a book's title and author, as given when it was imported */
export default function BookEditDialog({ book, visible, onClose }: { book: Book; visible: boolean; onClose: () => void }) {
  const updateBook = useBooks((s) => s.updateBook);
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
    <Dialog
      visible={visible}
      title="Edit book"
      onClose={onClose}
      closeOnOutsideTap={false}
      atTop
      scroll
      footer={<DialogButtons onCancel={onClose} confirmText="Save" onConfirm={save} disabled={!title.trim()} />}
    >
      <Text style={dialogStyles.label}>Title</Text>
      <TextInput style={dialogStyles.input} value={title} onChangeText={setTitle} accessibilityLabel="Title" placeholderTextColor={Colors.textMuted} />
      <Text style={dialogStyles.label}>Author</Text>
      <TextInput style={dialogStyles.input} value={author} onChangeText={setAuthor} accessibilityLabel="Author" placeholder="Unknown" placeholderTextColor={Colors.textMuted} />
    </Dialog>
  );
}
