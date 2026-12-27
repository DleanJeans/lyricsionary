import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { Book } from '../types';
import ActionSheet from './ActionSheet';
import BookCover from './BookCover';
import { Text } from './Text';

/** The book's and chapter's full names, when the Read header shows them shortened (LYR-517) */
export default function FullNamesSheet({ visible, book, chapter, onClose }: { visible: boolean; book: Book; chapter?: string; onClose: () => void }) {
  return (
    <ActionSheet
      visible={visible}
      onClose={onClose}
      head={
        <View style={styles.head}>
          <BookCover book={book} width={34} />
          <View style={styles.names}>
            <Text style={styles.title}>{book.title}</Text>
            {!!book.author && <Text style={styles.author}>{book.author}</Text>}
          </View>
        </View>
      }
    >
      {!!chapter && (
        <View style={styles.chapter}>
          <Text style={styles.label}>Chapter</Text>
          <Text style={styles.chapterName}>{chapter}</Text>
        </View>
      )}
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  names: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  author: { fontSize: 13, color: Colors.textSecondary },
  chapter: { paddingHorizontal: 4, gap: 4 },
  label: { fontSize: 12, color: Colors.textMuted },
  chapterName: { fontSize: 15, lineHeight: 21, color: Colors.text },
});
