import React from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, ui } from '../constants/theme';
import { snippetName, snippetSource } from '../utils/snippets/snippets';
import Dialog from './Dialog';
import { Text } from './Text';
import type { Snippet } from '../types';

/** Under a snippet's text (LYR-488): on to the next one of its language */
export function SnippetEndLink({ next, onNext }: { next?: Snippet; onNext: (next: Snippet) => void }) {
  return (
    <View style={styles.end}>
      <Text style={styles.dots}>· · ·</Text>
      {next ? (
        <TouchableOpacity style={styles.next} onPress={() => onNext(next)} accessibilityRole="button">
          <Text style={styles.nextText}>{`Next: ${snippetName(next)} ›`}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.dots}>The end</Text>
      )}
    </View>
  );
}

/** The snippets of one language, to jump to one */
export function SnippetPicker({ visible, list, currentId, onPick, onClose }: { visible: boolean; list: Snippet[]; currentId?: string; onPick: (snippet: Snippet) => void; onClose: () => void }) {
  return (
    <Dialog visible={visible} title={`${list[0]?.language ?? ''} snippets`} onClose={onClose} closeButton scroll>
      {list.map((s) => (
        <Pressable
          key={s.id}
          style={({ pressed }) => [styles.row, s.id === currentId && styles.current, pressed && ui.pressed]}
          onPress={() => onPick(s)}
          accessibilityRole="button"
          accessibilityState={{ selected: s.id === currentId }}
        >
          <Text style={styles.text}>{s.text}</Text>
          <Text style={styles.source}>{snippetSource(s)}</Text>
        </Pressable>
      ))}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  end: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  dots: { fontSize: 14, color: Colors.textMuted },
  next: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: Radius.button, backgroundColor: Colors.surfaceLight },
  nextText: { fontSize: 15, fontWeight: '600', color: Colors.text },
  row: { gap: 4, padding: 10, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.border },
  current: { borderColor: Colors.primary },
  text: { fontSize: 15, lineHeight: 22, color: Colors.text },
  source: { fontSize: 13, color: Colors.textSecondary },
});
