import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import type { Song } from '../types';
import Dialog from './Dialog';
import { Text } from './Text';

interface SongFilterProps {
  /** Songs with saved words, and how many each has */
  songs: { song: Song; count: number }[];
  selectedSongId: string | null;
  onChange: (songId: string | null) => void;
}

/** A dropdown button that picks one song to show the saved words of */
export default function SongFilter({ songs, selectedSongId, onChange }: SongFilterProps) {
  const [open, setOpen] = useState(false);
  const selected = songs.find((s) => s.song.id === selectedSongId);
  if (songs.length === 0 && !selected) return null;
  const choose = (songId: string | null) => {
    setOpen(false);
    onChange(songId);
  };
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, !!selected && styles.buttonSelected, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={selected ? `Words from ${selected.song.songName}` : 'Filter by song'}
        accessibilityState={{ selected: !!selected }}
      >
        <Ionicons name="musical-notes-outline" size={15} color={selected ? Colors.white : Colors.textSecondary} />
        <Text style={[styles.buttonLabel, !!selected && styles.buttonLabelSelected]} numberOfLines={1}>
          {selected ? selected.song.songName : 'All songs'}
        </Text>
        <Ionicons name="chevron-down" size={13} color={selected ? Colors.white : Colors.textMuted} />
      </Pressable>
      <Dialog visible={open} title="Words from a song" onClose={() => setOpen(false)} closeButton scroll>
        <TouchableOpacity style={styles.row} onPress={() => choose(null)} accessibilityRole="button" accessibilityLabel="All songs">
          <Text style={[styles.name, !selected && styles.selected]}>All songs</Text>
        </TouchableOpacity>
        {songs.map(({ song, count }) => (
          <TouchableOpacity
            key={song.id}
            style={styles.row}
            onPress={() => choose(song.id)}
            accessibilityRole="button"
            accessibilityLabel={`${song.songName}, ${count} words`}
          >
            <View style={styles.rowText}>
              <Text style={[styles.name, song.id === selectedSongId && styles.selected]} numberOfLines={1}>
                {song.songName}
              </Text>
              {!!song.artistName && <Text style={styles.artist} numberOfLines={1}>{song.artistName}</Text>}
            </View>
            <Text style={styles.count}>{count}</Text>
          </TouchableOpacity>
        ))}
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  // The app's filter chip shape (LYR-183)
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: Radius.chip,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    flexShrink: 1,
    minWidth: 0,
  },
  buttonSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  buttonLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
    flexShrink: 1,
  },
  buttonLabelSelected: {
    color: Colors.white,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 15,
    color: Colors.text,
  },
  selected: {
    fontWeight: '700',
    color: Colors.primaryLight,
  },
  artist: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  count: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
});
