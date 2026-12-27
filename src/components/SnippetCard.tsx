import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { useStore } from '../store/useStore';
import { snippetDate, snippetSource } from '../utils/snippets/snippets';
import { Text } from './Text';
import type { Snippet } from '../types';

/** A snippet in a list (LYR-488): its whole text, then who wrote it, when, and its song */
export default function SnippetCard({ snippet, onPress, onLongPress, hideSong }: { snippet: Snippet; onPress: () => void; onLongPress?: () => void; hideSong?: boolean }) {
  // The song's title as it is now; the saved one once it is deleted
  const songName = useStore((s) => (snippet.songId ? s.songs.find((x) => x.id === snippet.songId)?.songName : undefined)) ?? snippet.songName;
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityHint={onLongPress ? 'Opens it to read. Hold for its menu.' : 'Opens it to read.'}
    >
      <Text style={styles.text}>{snippet.text}</Text>
      <View style={styles.meta}>
        <Text style={styles.metaText}>{`${getFlagForLanguage(snippet.language)} ${snippetSource(snippet)}`}</Text>
        <Text style={styles.metaText}>{snippetDate(snippet.createdAt)}</Text>
        {!hideSong && !!songName && <Text style={styles.song}>{`♫ ${songName}`}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderRadius: 14, padding: 12, gap: 6 },
  pressed: { opacity: 0.8 },
  text: { fontSize: 15, lineHeight: 22, color: Colors.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 4 },
  metaText: { fontSize: 13, color: Colors.textSecondary },
  song: { fontSize: 13, color: Colors.primaryLight },
});
