import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import AppModal from './AppModal';
import { Colors } from '../constants/theme';
import { openWordDetails } from '../navigation/embeddedLookup';
import { afterModalsClose } from '../utils/modalClose';
import { openSongAtLine } from '../navigation/navigationRef';
import { useStore } from '../store/useStore';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import type { WordEntry } from '../types';
import { findMeaningHighlight, findPickedHighlight } from '../utils/definitionHighlight';
import { peekSynonyms } from '../utils/meaningSynonyms';
import { findSavedWord } from '../utils/wordForms';
import { wordSentences } from '../utils/reviewQuiz';
import ContextLyricLine from './ContextLyricLine';
import PageList from './PageList';
import { Text } from './Text';

type Entry = Pick<WordEntry, 'word' | 'language' | 'contexts' | 'definitions'>;

/**
 * How many songs and distinct sentences the word or phrase is in (a repeated sentence, like a chorus,
 * counts once). Tapping it lists them with their translations, in Learn's colors, each word opening its page.
 */
export default function WordFrequency({ entry, onLookUpWord, guardOpen, pill = false, segment = false }: { entry: Entry; /** Runs the opening of the list, or holds it back, e.g. while Bonus Speaking hides the IPA (LYR-576) */ guardOpen?: (open: () => void) => void; /** Called before a page or song opens, with 'song' for a song */ onLookUpWord?: (reason?: 'lookup' | 'song') => void; /** A bordered pill, e.g. in a review's answer */ pill?: boolean; /** With pill: drawn as one segment of a shared pill, without its own border (LYR-163) */ segment?: boolean }) {
  // Kept while the screen it's on is hidden: the sentences are worked out from every song again
  const songs = useStoreWhileShown((s) => s.songs);
  const words = useStoreWhileShown((s) => s.words);
  const [open, setOpen] = useState(false);
  // A modal can draw under the system navigation bar (3-button or gesture), so the list ends above it
  const bottomSpace = Math.max(useSafeAreaInsets().bottom, 48) + 16;
  const sentences = useMemo(() => wordSentences(entry, songs, words), [entry, songs, words]);
  const songCount = new Set(sentences.flatMap((x) => x.songs.map((y) => y.id).filter(Boolean))).size;
  if (!sentences.length) return null;
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const label = `${pill ? '' : 'In '}${plural(songCount, 'song')} · ${plural(sentences.length, 'sentence')}`;

  return (
    <>
      <TouchableOpacity style={[styles.row, pill && styles.pill, pill && segment && styles.segment, pill && { flexShrink: 1 }]} onPress={() => (guardOpen ? guardOpen(() => setOpen(true)) : setOpen(true))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label}, show them`}>
        <Ionicons name="stats-chart-outline" size={14} color={Colors.primary} />
        <Text style={styles.text} numberOfLines={pill ? 1 : undefined}>{label}</Text>
        {/* No chevron on the pill (under a review answer): the border already says it's tappable */}
        {!pill && <Ionicons name="chevron-forward" size={14} color={Colors.primary} />}
      </TouchableOpacity>
      <AppModal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{entry.word} · {label}</Text>
              <TouchableOpacity onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {/* A list that draws the sentences as they scroll into view: a common word is in hundreds of
                them, and drawing all of them at once held the tap up for seconds on a phone */}
            <PageList
              data={sentences}
              keyExtractor={(sentence) => sentence.line}
              contentContainerStyle={[styles.list, { paddingBottom: bottomSpace }]}
              ItemSeparatorComponent={CardGap}
              initialNumToRender={6}
              maxToRenderPerBatch={8}
              windowSize={7}
              renderItem={({ item: sentence }) => {
                const main = sentence.songs[0];
                const translation = sentence.songs.find((x) => x.translation)?.translation;
                // The meaning in the translation: the one picked for this line, else any saved meaning of the word
                const ownContext = entry.contexts.find((c) => c.context === sentence.line);
                const meanings = [ownContext?.definition, ...entry.contexts.map((c) => c.definition), ...(entry.definitions ?? []).map((d) => d.text)].filter((d): d is string => !!d?.trim());
                const ranges = translation && meanings.length ? findPickedHighlight(translation, ownContext) ?? findMeaningHighlight(translation, meanings, peekSynonyms(meanings.map((text) => ({ text })), entry.language)) : null;
                const translationParts = (text: string) => {
                  if (!ranges) return text;
                  const font = { fontSize: styles.translation.fontSize };
                  const parts: React.ReactNode[] = [];
                  let at = 0;
                  ranges.forEach(([a, b], i) => {
                    parts.push(text.slice(at, a));
                    parts.push(<Text key={i} style={[font, styles.translationMatch]}>{text.slice(a, b)}</Text>);
                    at = b;
                  });
                  parts.push(text.slice(at));
                  return parts;
                };
                return (
                  <View key={sentence.line} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Ionicons name="musical-notes" size={14} color={Colors.primaryLight} />
                      <Text style={styles.songName} numberOfLines={1}>{main.name}</Text>
                      {main.artist ? <Text style={styles.artist} numberOfLines={1}>· {main.artist}</Text> : null}
                      {main.id ? (
                        <TouchableOpacity
                          hitSlop={8}
                          onPress={() => {
                            setOpen(false);
                            onLookUpWord?.('song');
                            afterModalsClose(() => openSongAtLine(main.id, { word: entry.word, line: sentence.line }));
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${main.name} at this line`}
                        >
                          <Ionicons name="open-outline" size={18} color={Colors.primaryLight} />
                        </TouchableOpacity>
                      ) : null}
                      {sentence.songs.length > 1 ? <Text style={styles.more}>+{sentence.songs.length - 1} more</Text> : null}
                    </View>
                    <View style={styles.body}>
                      <ContextLyricLine
                        line={sentence.line}
                        word={entry.word}
                        languages={main.song?.originalLanguages ?? [entry.language]}
                        onWordPress={(tapped, occurrence) => {
                          const saved = findSavedWord(useStore.getState().words, tapped, entry.language);
                          setOpen(false);
                          // In the right panel when wide (LYR-123), else a screen the review steps aside for
                          afterModalsClose(() => openWordDetails({
                            word: tapped,
                            wordId: saved?.id,
                            songId: main.id || undefined,
                            songName: main.name,
                            artistName: main.artist,
                            lyricsLine: sentence.line,
                            translationLine: translation,
                            originalLanguages: main.song?.originalLanguages ?? [entry.language],
                            source: 'Words',
                            occurrence,
                          }, { beforeScreen: () => onLookUpWord?.() }));
                        }}
                      />
                      {translation ? <Text style={styles.translation}>{translationParts(translation)}</Text> : null}
                    </View>
                  </View>
                );
              }}
            />
          </View>
        </View>
      </AppModal>
    </>
  );
}

const CardGap = () => <View style={styles.cardGap} />;

const styles = StyleSheet.create({
  cardGap: { height: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  pill: { borderWidth: 1, borderColor: Colors.border, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  segment: { borderWidth: 0 },
  text: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', backgroundColor: Colors.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  sheetTitle: { flex: 1, fontSize: 16, fontWeight: '600', color: Colors.text },
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  card: { backgroundColor: Colors.surface, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: Colors.surfaceLight },
  songName: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: Colors.text },
  artist: { flexShrink: 1, fontSize: 13, color: Colors.textSecondary },
  more: { marginLeft: 'auto', fontSize: 12, color: Colors.textMuted },
  body: { padding: 12, gap: 6 },
  translation: { fontSize: 14, fontStyle: 'italic', color: Colors.textSecondary },
  translationMatch: { fontWeight: '700', fontStyle: 'normal', color: Colors.text },
});
