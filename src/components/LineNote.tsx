import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NoteEditor from './NoteEditor';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import type { Song } from '../types';
import { useStore } from '../store/useStore';
import { getLineNote, setLineNote } from '../utils/lineNotes';

/** A song line's note on its context card in Look Up: a small "+ Line note" pill that opens an input; shows the note as a pill when set */
export default function LineNote({ song, line, style }: { song: Song; line: string; style?: StyleProp<ViewStyle> }) {
  const updateSong = useStore((s) => s.updateSong);
  const note = getLineNote(song.lineNotes, line);
  const [editing, setEditing] = useState(false);
  const save = (next: string) => {
    setEditing(false);
    if (next !== (note ?? '')) void updateSong(song.id, { lineNotes: setLineNote(song.lineNotes, line, next) });
  };

  if (editing) {
    return (
      <NoteEditor
        icon="chatbox-ellipses-outline"
        note={note ?? ''}
        placeholder="What this line means, a pun, the grammar..."
        label="Line note"
        onSave={save}
        style={style}
      />
    );
  }
  return (
    <View style={[styles.pillRow, style]}>
      <TouchableOpacity
        style={[styles.pill, !note && styles.pillEmpty]}
        onPress={() => setEditing(true)}
        accessibilityRole="button"
        accessibilityLabel={note ? 'Edit line note' : 'Add note on this line'}
      >
        {note ? <Ionicons name="chatbox-ellipses-outline" size={12} color={Colors.primaryLight} /> : null}
        <Text style={[styles.pillText, !note && styles.pillTextEmpty]}>{note || '+ Line note'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  pillRow: { flexDirection: 'row', flexShrink: 1, maxWidth: '100%' },
  pill: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  pillEmpty: { borderStyle: 'dashed', borderColor: Colors.primary },
  pillText: { flexShrink: 1, fontSize: 12, color: Colors.textSecondary },
  pillTextEmpty: { color: Colors.primaryLight, fontWeight: '600' },
});
