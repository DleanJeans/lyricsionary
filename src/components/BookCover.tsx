import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { useBookCover } from '../hooks/useBookCover';
import { isSnippetBookId } from '../utils/snippets/ids';
import type { Book } from '../types';

/** A book's cover picture (LYR-216), or a book icon on grey when it has none. 52 x 74 by default (the Books card). */
export default function BookCover({ book, width = 52 }: { book: Pick<Book, 'id' | 'cover' | 'hasCover' | 'coverAt'>; width?: number }) {
  const uri = useBookCover(book);
  const size = { width, height: Math.round((width * 74) / 52) };
  if (uri) return <Image source={{ uri }} style={[styles.cover, size]} resizeMode="cover" accessibilityLabel="Book cover" />;
  return (
    <View style={[styles.cover, styles.blank, size]}>
      <Ionicons name={isSnippetBookId(book.id) ? 'chatbubble-ellipses-outline' : 'book-outline'} size={Math.round(width * 0.42)} color={Colors.textMuted} />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: 6 },
  blank: { backgroundColor: Colors.surfaceLight, alignItems: 'center', justifyContent: 'center' },
});
