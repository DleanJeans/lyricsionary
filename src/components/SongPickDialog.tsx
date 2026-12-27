import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { Colors, Radius, ui } from '../constants/theme';
import { useStore } from '../store/useStore';
import { matchesSearch } from '../utils/search';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import { Text, TextInput } from './Text';
import type { Song } from '../types';

/** Picks the song a snippet is about (LYR-488); `onPick(null)` unlinks it */
export default function SongPickDialog({ visible, linked, onPick, onClose }: { visible: boolean; linked: boolean; onPick: (song: Song | null) => void; onClose: () => void }) {
  const songs = useStore((s) => s.songs);
  const [query, setQuery] = useState('');
  const found = useMemo(
    () => (visible ? songs.filter((s) => !s.archivedAt && (matchesSearch(s.songName, query) || matchesSearch(s.artistName, query))) : []),
    [songs, query, visible],
  );
  const pick = (song: Song | null) => {
    setQuery('');
    onPick(song);
  };
  return (
    <Dialog visible={visible} title="Link a song" onClose={onClose} atTop footer={<DialogButtons onCancel={onClose} />}>
      <TextInput style={dialogStyles.input} value={query} onChangeText={setQuery} placeholder="Search songs" placeholderTextColor={Colors.textMuted} accessibilityLabel="Search songs" />
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        {linked && (
          <Pressable style={({ pressed }) => [styles.row, pressed && ui.pressed]} onPress={() => pick(null)} accessibilityRole="button">
            <Text style={styles.name}>No song</Text>
          </Pressable>
        )}
        {found.map((song) => (
          <Pressable key={song.id} style={({ pressed }) => [styles.row, pressed && ui.pressed]} onPress={() => pick(song)} accessibilityRole="button">
            <Text style={styles.name}>{song.songName}</Text>
            <Text style={styles.artist}>{song.artistName}</Text>
          </Pressable>
        ))}
        {found.length === 0 && <Text style={styles.artist}>No songs found.</Text>}
      </ScrollView>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1, maxHeight: 360 },
  row: { paddingVertical: 10, paddingHorizontal: 8, borderRadius: Radius.button },
  name: { fontSize: 16, color: Colors.text },
  artist: { fontSize: 13, color: Colors.textSecondary },
});
