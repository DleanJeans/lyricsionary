import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage, languageKey } from '../constants/languages';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { areSongWordsCounted, precountSongWords, rankAmongSavedWords, rankSavedWords } from '../utils/wordFrequency';
import { formatEventDay } from '../utils/wordHistory';
import { Text } from './Text';
import WordFrequencyPill from './WordFrequency';

/**
 * Gets every song's words counted and ranked ahead of the first answer's "Top #n", a few songs at a time
 * while the quiz is asked. Else that answer counted all the lyrics at once, which took seconds.
 */
export function useWarmWordRanking(): void {
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let next = 0;
    const step = () => {
      if (cancelled) return;
      if (next < songs.length && !areSongWordsCounted(songs)) {
        precountSongWords(songs.slice(next, next + 4));
        next += 4;
        timer = setTimeout(step, 16);
      } else {
        // The ranking and the counts Top #n looks words up in, built apart so each is a short wait
        const ranking = rankSavedWords(songs, ignoredWords, makeIgnoredWordChecker);
        timer = setTimeout(() => !cancelled && rankAmongSavedWords({ word: '', language: '' }, [], ranking, languageKey), 16);
      }
    };
    timer = setTimeout(step, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [songs, ignoredWords]);
}

/**
 * Where the word stands among the user's saved words of its language by appearances in the saved lyrics ("Top #12"),
 * and how often and when it was answered wrong ("Wrong 3 times · yesterday"), the two things that
 * decide when Review asks it
 */
export default function WordStanding({ entry, before }: { entry: Pick<WordEntry, 'word' | 'language' | 'forms' | 'quiz'>; /** Shown first in the row, e.g. the songs-and-sentences pill */ before?: React.ReactNode }) {
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const saved = useStore((s) => s.words);
  const rank = useMemo(
    () => rankAmongSavedWords(entry, saved, rankSavedWords(songs, ignoredWords, makeIgnoredWordChecker), languageKey),
    [songs, ignoredWords, saved, entry.word, entry.language, entry.forms]
  );
  const wrong = entry.quiz?.wrong ?? 0;
  const wrongNote =
    wrong > 0
      ? `Wrong ${wrong === 1 ? 'once' : `${wrong} times`}${entry.quiz?.lastWrongAt ? ` · ${formatEventDay(entry.quiz.lastWrongAt, Date.now()).toLowerCase()}` : ''}`
      : null;
  if (rank === null && !wrongNote && !before) return null;
  return (
    <View style={styles.row}>
      {/* The two pills stay on one line and shrink to fit, even at a large font size */}
      <View style={styles.pills}>
      {before}
      {rank !== null && (
        // A pill like the songs-and-sentences one beside it
        <View style={[styles.item, styles.pill, { flexShrink: 1 }]}>
          <Ionicons name="stats-chart-outline" size={13} color={Colors.textSecondary} />
          <Text style={styles.text} numberOfLines={1}>Top #{rank} {getFlagForLanguage(entry.language)} word</Text>
        </View>
      )}
      </View>
      {wrongNote && (
        <View style={styles.item}>
          <Ionicons name="close-circle-outline" size={13} color={Colors.textSecondary} />
          <Text style={styles.text}>{wrongNote}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pill: { borderWidth: 1, borderColor: Colors.border, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  text: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
});

/**
 * The songs-and-sentences pill, the Top #n pill and the wrong answers in one row: below an answered
 * quiz in Review and in Learn, and on a word's page. Keep these places the same.
 */
export function WordFacts({ entry, onLookUpWord }: { entry: WordEntry; onLookUpWord?: (reason?: 'lookup' | 'song') => void }) {
  return <WordStanding entry={entry} before={<WordFrequencyPill entry={entry} onLookUpWord={onLookUpWord} pill />} />;
}
