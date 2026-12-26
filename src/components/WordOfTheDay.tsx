import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { displayIpa } from '../utils/ipaList';
import { shownDefinition } from '../utils/partOfSpeech';
import { localDay } from '../utils/wordQuiz';
import { getFlagForLanguage } from '../constants/languages';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { highlightWord, contextTranslation, nextRotationIndex, WORD_OF_THE_DAY_SECONDS, wordsOfTheDay } from '../utils/wordOfTheDay';
import SelectableTranslation from './SelectableTranslation';
import { Text } from './Text';

/** One saved word a day in the sidebar, with its meaning and line; tapping opens its song at that line */
export default function WordOfTheDay({ onOpen }: { onOpen: (songId: string, focus: { word: string; line: string; occurrence?: number }) => void }) {
  const words = useStoreWhileShown((s) => s.words);
  const songs = useStoreWhileShown((s) => s.songs);
  const day = localDay(Date.now());
  const excluded = useStore((s) => s.excludedLanguages);
  const picks = useMemo(() => wordsOfTheDay(words, day, (l) => isLanguageExcluded(excluded, l)), [words, day, excluded]);
  const [index, setIndex] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const count = picks.length;
  const current = count ? Math.min(index, count - 1) : 0;
  // Each language shows for a few seconds, then the next one, round and round; tapping a flag restarts the timer
  useEffect(() => {
    if (count < 2) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: WORD_OF_THE_DAY_SECONDS * 1000, easing: Easing.linear, useNativeDriver: false });
    animation.start(({ finished }) => finished && setIndex(nextRotationIndex(current, count)));
    return () => animation.stop();
  }, [current, count, progress]);
  const pick = picks[current]?.pick;
  if (!pick) return null;
  const { entry, context } = pick;
  const ipa = displayIpa(entry.pronunciation);
  const definition = shownDefinition(pick.definition, context.partOfSpeech);
  const song = context.songId ? songs.find((s) => s.id === context.songId) : undefined;
  const line = song && context.context?.trim() ? context.context : null;
  const highlight = line ? highlightWord(line, [entry.word, ...(entry.forms ?? [])], context.occurrence) : null;
  // The translation saved with the word, or else the song's translation of the line, if it has one
  const translation = line ? contextTranslation(song, line, context.translation) ?? null : null;

  return (
    <View style={styles.wrap}>
      {count > 1 && (
        <View style={styles.flags}>
          {picks.map((p, i) => (
            <TouchableOpacity
              key={p.language}
              onPress={() => setIndex(i)}
              style={[styles.flag, i === current && styles.flagOn]}
              accessibilityRole="button"
              accessibilityLabel={`Word of the day in ${p.language}`}
            >
              <Text style={styles.flagText}>{getFlagForLanguage(p.language)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <TouchableOpacity
        style={styles.card}
        disabled={!line}
        onPress={() => song && line && onOpen(song.id, { word: entry.word, line, occurrence: context.occurrence })}
        accessibilityRole={line ? 'button' : undefined}
        accessibilityLabel={`Word of the day: ${entry.word}, ${definition}`}
      >
        <View style={styles.header}>
          <Ionicons name="sunny-outline" size={14} color={Colors.warning} />
          <Text style={styles.title}>Word of the day</Text>
        </View>
        <Text style={styles.word}>
          {entry.emoji || context.emoji ? `${context.emoji || entry.emoji} ` : ''}
          {entry.word}
          {ipa ? <Text style={styles.ipa}>{`  ${ipa}`}</Text> : null}
        </Text>
        <Text style={styles.definition} numberOfLines={2}>{definition}</Text>
        {line && (
          <>
            <Text style={styles.line} numberOfLines={2}>
              {highlight ? (
                <>
                  <Text style={styles.line}>{highlight.before}</Text>
                  <Text style={[styles.line, styles.lineWord]}>{highlight.word}</Text>
                  <Text style={styles.line}>{highlight.after}</Text>
                </>
              ) : (
                line
              )}
            </Text>
            {translation ? (
              // Highlights the meaning shown above; taps pass through to the card
              <View pointerEvents="none">
                <SelectableTranslation translation={translation} onSelect={() => {}} value={definition} valueAt={context.definitionAt} highlight={context.highlight} style={styles.translation} />
              </View>
            ) : null}
            <Text style={styles.song} numberOfLines={1}>{song!.songName}</Text>
          </>
        )}
        {count > 1 && (
          <Animated.View style={[styles.bar, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10, gap: 8 },
  card: {
    padding: 12,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 3,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  title: { flex: 1, fontSize: 11, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  flags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  flag: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', opacity: 0.55 },
  flagOn: { opacity: 1, borderColor: Colors.primary, backgroundColor: Colors.primary + '40' },
  flagText: { fontSize: 15 },
  bar: { position: 'absolute', left: 0, bottom: 0, height: 2, backgroundColor: Colors.primary },
  word: { fontSize: 18, fontWeight: '700', color: Colors.text },
  // Nested Text resets its font size, so the IPA sets its own
  ipa: { fontSize: 13, fontWeight: 'normal', color: Colors.textSecondary },
  definition: { fontSize: 13, color: Colors.textSecondary },
  line: { fontSize: 13, color: Colors.text, fontStyle: 'italic', marginTop: 4 },
  // Nested Text resets its font size, so each piece of the line repeats it in styles.line
  lineWord: { fontWeight: '700', color: Colors.primaryLight },
  translation: { fontSize: 12, color: Colors.textSecondary },
  song: { fontSize: 11, color: Colors.textMuted },
});
