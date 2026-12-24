import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NoteEditor from './NoteEditor';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import { useStore } from '../store/useStore';

/** A saved word's note on its card, tap it to change it there; nothing when it has none, to keep the card short */
export default function QuickNote({ entry }: { entry: WordEntry }) {
  const updateWordEntry = useStore((s) => s.updateWordEntry);
  const [editing, setEditing] = useState(false);
  const save = (note: string) => {
    setEditing(false);
    if (note !== (entry.note ?? '')) void updateWordEntry(entry.id, { note: note || undefined });
  };

  if (editing) {
    return (
      <NoteEditor
        icon="document-text-outline"
        note={entry.note ?? ''}
        placeholder="A mnemonic, a grammar tip..."
        label="Note"
        onSave={save}
        style={styles.editor}
      />
    );
  }

  if (!entry.note) return null;

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => setEditing(true)}
      accessibilityRole="button"
      accessibilityLabel="Edit note"
    >
      <Ionicons name="document-text-outline" size={14} color={Colors.textSecondary} style={styles.icon} />
      <Text style={styles.text}>{entry.note}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 10,
  },
  icon: { marginTop: 2 },
  text: { flex: 1, fontSize: 13, color: Colors.textSecondary },
  editor: { marginTop: 10 },
});
