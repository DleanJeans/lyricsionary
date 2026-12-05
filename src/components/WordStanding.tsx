import { usePerfRender } from '../utils/perfLog';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useReducer } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage, languageKey } from '../constants/languages';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { areSongWordsCounted, isRankingReady, precountSongWords, rankAmongSavedWords, rankSavedWords } from '../utils/wordFrequency';
import { buildLineIndex, isLineIndexBuilt } from '../utils/reviewQuiz';
import { formatEventDay } from '../utils/wordHistory';
import { Text } from './Text';
import WordFrequencyPill from './WordFrequency';
import { useKnownWords } from '../hooks/useWordProgress';

type Songs = ReturnType<typeof useStore.getState>['songs'];
type Ignored = ReturnType<typeof useStore.getState>['ignoredWords'];

/** Whether the answered quiz's facts row (Top #n, songs and sentences) can be drawn without counting every song first */
const factsReady = (songs: Songs, ignored: Ignored) =>
  areSongWordsCounted(songs) && isRankingReady(songs, ignored) && isLineIndexBuilt(songs);

// The one warm-up running, for these songs and ignored words; whoever waits on it is told when it's done
let warming: { songs: Songs; ignored: Ignored; done: Set<() => void>; cancel: () => void } | null = null;

/**
 * Counts and ranks every song's words, and indexes their lines, a few songs at a time, so the facts
 * row under an answered quiz needs no long count. Calls onDone once it's all ready.
 */
function warmFacts(songs: Songs, ignored: Ignored, onDone: () => void, delay = 0): () => void {
  if (factsReady(songs, ignored)) {
    onDone();
    return () => {};
  }
  if (!warming || warming.songs !== songs || warming.ignored !== ignored) {
    warming?.cancel();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let next = 0;
    const run = { songs, ignored, done: new Set<() => void>(), cancel: () => { cancelled = true; clearTimeout(timer); } };
    const finish = () => {
      if (warming === run) warming = null;
      run.done.forEach((f) => f());
    };
    // Each piece apart, with a frame between, so a tap is never kept waiting long
    const steps: (() => boolean)[] = [
      () => {
        if (next >= songs.length || areSongWordsCounted(songs)) return true;
        precountSongWords(songs.slice(next, next + 4));
        next += 4;
        return false;
      },
      () => (rankSavedWords(songs, ignored, makeIgnoredWordChecker), true),
      () => (rankAmongSavedWords({ word: '', language: '' }, [], rankSavedWords(songs, ignored, makeIgnoredWordChecker), languageKey), true),
      () => (buildLineIndex(songs), true),
    ];
    let at = 0;
    const step = () => {
      if (cancelled) return;
      if (steps[at]()) at++;
      if (at >= steps.length) finish();
      else timer = setTimeout(step, 16);
    };
    timer = setTimeout(step, delay);
    warming = run;
  }
  const run = warming;
  run.done.add(onDone);
  return () => run.done.delete(onDone);
}

/**
 * Gets every song's words counted and ranked, and their lines indexed, ahead of the first answer's
 * facts row, a few songs at a time while the quiz is asked. Else that answer counted all the lyrics at
 * once, which took seconds.
 */
export function useWarmWordRanking(): void {
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  useEffect(() => warmFacts(songs, ignoredWords, () => {}, 300), [songs, ignoredWords]);
}

/** Whether the facts row can be drawn now; if not, it gets ready in the background and this turns true */
function useFactsReady(): boolean {
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const ready = factsReady(songs, ignoredWords);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => (ready ? undefined : warmFacts(songs, ignoredWords, refresh)), [ready, songs, ignoredWords]);
  return ready;
}

/**
 * Where the word stands among the user's saved words of its language by appearances in the saved lyrics ("Top #12"),
 * and how often and when it was answered wrong ("Wrong 3 times · yesterday"), the two things that
 * decide when Review asks it
 */
export default function WordStanding({ entry, before, placeholder = false }: { entry: Pick<WordEntry, 'word' | 'language' | 'forms' | 'quiz'>; /** Shown first in the row, e.g. the songs-and-sentences pill */ before?: React.ReactNode; /** Empty pills in place of the songs-and-sentences and Top #n ones, while they're counted */ placeholder?: boolean }) {
  usePerfRender('Top #n pills');
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  // Changes only when a word is saved, removed or respelled, so saving an answer doesn't rank every word again
  const saved = useKnownWords();
  const rank = useMemo(
    () => (placeholder ? null : rankAmongSavedWords(entry, saved, rankSavedWords(songs, ignoredWords, makeIgnoredWordChecker), languageKey)),
    [placeholder, songs, ignoredWords, saved, entry.word, entry.language, entry.forms]
  );
  const wrong = entry.quiz?.wrong ?? 0;
  const wrongNote =
    wrong > 0
      ? `Wrong ${wrong === 1 ? 'once' : `${wrong} times`}${entry.quiz?.lastWrongAt ? ` · ${formatEventDay(entry.quiz.lastWrongAt, Date.now()).toLowerCase()}` : ''}`
      : null;
  if (rank === null && !wrongNote && !before && !placeholder) return null;
  return (
    <View style={styles.row}>
      {/* The two pills stay on one line and shrink to fit, even at a large font size */}
      <View style={styles.pills}>
      {placeholder && (
        <>
          {/* Sized like the filled ones: the same icon and text size, drawn clear */}
          <View style={[styles.item, styles.pill, styles.emptyPill, { width: 150 }]}>
            <Ionicons name="stats-chart-outline" size={14} color="transparent" />
            <Text style={[styles.text, { fontSize: 13 }]}> </Text>
          </View>
          <View style={[styles.item, styles.pill, styles.emptyPill, { width: 130 }]}>
            <Ionicons name="stats-chart-outline" size={13} color="transparent" />
            <Text style={styles.text}> </Text>
          </View>
        </>
      )}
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
  emptyPill: { flexShrink: 1, opacity: 0.5 },
  text: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
});

/**
 * The songs-and-sentences pill, the Top #n pill and the wrong answers in one row: below an answered
 * quiz in Review and in Learn, and on a word's page. Keep these places the same.
 */
export function WordFacts({ entry, onLookUpWord }: { entry: WordEntry; onLookUpWord?: (reason?: 'lookup' | 'song') => void }) {
  // Until every song is counted, the pills are drawn empty at their size, so nothing moves when they fill
  if (!useFactsReady()) return <WordStanding entry={entry} placeholder />;
  return <WordStanding entry={entry} before={<WordFrequencyPill entry={entry} onLookUpWord={onLookUpWord} pill />} />;
}
