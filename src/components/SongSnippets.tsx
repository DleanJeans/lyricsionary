import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Colors, ui } from '../constants/theme';
import { useSnippets } from '../store/useSnippets';
import { snippetBookId, sortSnippets } from '../utils/snippets/snippets';
import SnippetCard from './SnippetCard';
import SnippetDialog, { type SnippetDialogRequest } from './SnippetDialog';
import { Text } from './Text';
import type { Song } from '../types';

/** Under a song's lyrics in Learn (LYR-488): the snippets about it, and pasting another */
export default function SongSnippets({ song }: { song: Song }) {
  const navigation = useNavigation<any>();
  const all = useSnippets((s) => s.snippets);
  const snippets = useMemo(() => sortSnippets(all.filter((s) => s.songId === song.id)), [all, song.id]);
  const [request, setRequest] = useState<SnippetDialogRequest | null>(null);
  return (
    <View style={styles.box}>
      {snippets.length > 0 && <Text style={ui.sectionLabel}>{`Snippets about this song · ${snippets.length}`}</Text>}
      {snippets.map((s) => (
        <SnippetCard
          key={s.id}
          snippet={s}
          hideSong
          onPress={() => navigation.navigate('Read', { bookId: snippetBookId(s.id), from: { name: 'Learn', params: { songId: song.id } } })}
        />
      ))}
      <TouchableOpacity style={[ui.addChip, styles.add]} onPress={() => setRequest({ song })} accessibilityRole="button">
        <Text style={ui.addText}>＋ Paste a comment</Text>
      </TouchableOpacity>
      <SnippetDialog request={request} onClose={() => setRequest(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, marginTop: 28 },
  add: { alignSelf: 'flex-start', backgroundColor: Colors.background },
});
