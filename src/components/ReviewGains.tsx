import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { openBookInReader, openSong } from '../navigation/navigationRef';
import { useBookOrSnippet } from '../store/useSnippets';
import { isSnippetBookId } from '../utils/snippets/ids';
import { useStore } from '../store/useStore';
import { gainDetail, type SourceGain } from '../utils/reviewGains';
import BookCover from './BookCover';
import SongLevelBar from './SongLevelBar';
import { Text } from './Text';

/** Rows shown before "more" is tapped */
const SHOWN = 3;

function GainRow({ gain }: { gain: SourceGain }) {
  const book = useBookOrSnippet(gain.kind === 'book' ? gain.id : undefined);
  const hasSong = useStore((s) => gain.kind === 'song' && s.songs.some((x) => x.id === gain.id));
  // A song or book deleted since (a past review) can't be opened
  const open = gain.kind === 'book' ? (book ? () => openBookInReader(gain.id) : undefined) : hasSong ? () => openSong(gain.id) : undefined;
  return (
    <TouchableOpacity
      style={styles.row}
      disabled={!open}
      onPress={open}
      accessibilityRole={open ? 'button' : undefined}
      accessibilityLabel={`${gain.title}: ${gain.up} ${gain.up === 1 ? 'word' : 'words'} moved up, ${gain.after} of ${gain.total} ${gainDetail(gain)}`}
    >
      {book ? (
        <BookCover book={book} width={34} />
      ) : (
        <View style={styles.tile}>
          <Ionicons name={gain.kind === 'book' ? 'book-outline' : 'musical-note'} size={18} color={Colors.primaryLight} />
        </View>
      )}
      <View style={styles.texts}>
        <Text style={styles.name}>{gain.title}</Text>
        <SongLevelBar counts={gain.levels} full style={styles.bar} />
        <Text style={styles.detail}>
          <Text style={[styles.detail, styles.count]}>{`${gain.after} of ${gain.total} `}</Text>
          {gainDetail(gain)}
        </Text>
      </View>
      <Text style={styles.up}>{`+${gain.up}`}</Text>
      {open && <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />}
    </TouchableOpacity>
  );
}

/** Review done (LYR-370): the songs and books whose words the review moved up a level; a row opens it */
export default function ReviewGains({ gains }: { gains: SourceGain[] }) {
  const [all, setAll] = useState(false);
  if (!gains.length) return null;
  const songs = gains.some((g) => g.kind === 'song');
  const books = gains.some((g) => g.kind === 'book' && !isSnippetBookId(g.id));
  const snippets = gains.some((g) => isSnippetBookId(g.id));
  const kinds = [songs && 'songs', books && 'books', snippets && 'snippets'].filter((k): k is string => !!k);
  const named = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}` : kinds[0] ?? '';
  const rest = gains.length - SHOWN;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{`${named.charAt(0).toUpperCase()}${named.slice(1)} moved up`}</Text>
      {(all ? gains : gains.slice(0, SHOWN)).map((g) => (
        <GainRow key={`${g.kind}:${g.id}`} gain={g} />
      ))}
      {!all && rest > 0 && (
        <TouchableOpacity style={styles.more} onPress={() => setAll(true)} accessibilityRole="button">
          <Text style={styles.moreText}>{`Show ${rest} more`}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  title: { fontSize: 13, fontWeight: '700', color: Colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  tile: { width: 34, height: 34, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceLight },
  texts: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 14, fontWeight: '700', color: Colors.text },
  bar: { marginTop: 0 },
  detail: { fontSize: 12, color: Colors.textSecondary },
  count: { fontWeight: '700', color: Colors.text },
  up: { minWidth: 42, fontSize: 12, fontWeight: '700', textAlign: 'center', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden', color: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.15)' },
  more: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight },
});
