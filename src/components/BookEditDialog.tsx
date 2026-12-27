import React, { useEffect, useState } from 'react';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import LanguageSelect from './LanguageSelect';
import { Text, TextInput } from './Text';
import { Colors } from '../constants/theme';
import { useBooks } from '../store/useBooks';
import type { Book } from '../types';

/** Edit book (LYR-214, from Book Settings and a book's menu in Books, LYR-552): its title, author and language, as given when it was imported */
export default function BookEditDialog({ book, visible, onClose }: { book: Book; visible: boolean; onClose: () => void }) {
  const updateBook = useBooks((s) => s.updateBook);
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author ?? '');
  const [language, setLanguage] = useState(book.languages[0] ?? '');
  useEffect(() => {
    if (!visible) return;
    setLanguage(book.languages[0] ?? '');
    setTitle(book.title);
    setAuthor(book.author ?? '');
  }, [visible, book.id, book.title, book.author, book.languages]);

  const save = () => {
    if (!title.trim()) return;
    const name = title.trim();
    updateBook(book.id, {
      title: name,
      author: author.trim() || undefined,
      // The title it was imported with still tells the same book in another file (LYR-552)
      ...(name !== book.title && !book.fileTitle ? { fileTitle: book.title } : {}),
      ...(language && language !== book.languages[0] ? { languages: [language, ...book.languages.slice(1).filter((l) => l !== language)] } : {}),
    });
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
      <Text style={dialogStyles.label}>Language</Text>
      <LanguageSelect value={language} onValueChange={setLanguage} />
    </Dialog>
  );
}
