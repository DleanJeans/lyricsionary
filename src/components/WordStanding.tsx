import { usePerfRender } from '../utils/perfLog';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useReducer } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { languageKey } from '../constants/languages';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { useSeenFrequencies } from '../hooks/useSeenFrequencies';
import { useWordsSource } from '../hooks/useWordsSource';
import { areSongWordsCounted, isRankingReady, precountSongWords, rankInSeenList, rankSavedWords } from '../utils/wordFrequency';
import { buildLineIndex, isLineIndexBuilt, wordSentences } from '../utils/reviewQuiz';
import { wrongNoteOf } from '../utils/wordHistory';
import { Text } from './Text';
import WordFrequencyPill from './WordFrequency';
import { usePersistedState } from '../hooks/usePersistedState';
import { DEFAULT_REVIEW_PRIORITY, isReviewPriority, normalizeReviewPriority, REVIEW_PRIORITY_KEY, type StoredReviewPriority } from '../utils/reviewQuiz';
import { commonRangeLabel, commonRank, missedRank, type TopMode } from '../utils/topModes';
import { openWordsTop } from '../navigation/openWordsTop';
import { missedCountLabel } from '../utils/wordHistory';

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
      () => (rankInSeenList({ word: '', language: '' }, rankSavedWords(songs, ignored, makeIgnoredWordChecker), languageKey), true),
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
 * Where the word stands, by the review's Prioritize Most: among every word of its language in the saved
 * lyrics by appearances, as Words › Top › Seen numbers it ("Top #12 🇫🇷 seen") or by wrong answers ("Top #3 🇫🇷 missed"), or
 * on the language's frequency list ("Top #61 🇫🇷 common"); tapping it opens that list in Words › Top.
 * Also how often and when it was answered wrong ("Wrong 3 times · yesterday"), the things that decide
 * when Review asks it
 */
export default function WordStanding({ entry, before, placeholder = false, segmented = false }: { entry: Pick<WordEntry, 'word' | 'language' | 'forms' | 'quiz'>; /** Shown first in the row, e.g. the songs-and-sentences pill */ before?: React.ReactNode; /** Pills saying Loading in place of the songs-and-sentences and Top #n ones, while they're counted */ placeholder?: boolean; /** One pill split by lines (songs | Top #n | wrong), e.g. in Review's word card (LYR-163) */ segmented?: boolean }) {
  usePerfRender('Top #n pills');
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const [stored] = usePersistedState<StoredReviewPriority>(REVIEW_PRIORITY_KEY, DEFAULT_REVIEW_PRIORITY, isReviewPriority);
  const mode: TopMode = normalizeReviewPriority(stored).most;
  // Missed ranks by answers, so it reads the words as they are now
  const allWords = useStore((s) => (mode === 'missed' ? s.words : null));
  // The Seen list counts the texts of the source picked in Words, so the pill does too (LYR-313)
  const [source] = useWordsSource();
  const otherSeen = source !== 'songs' && mode === 'seen';
  const seenList = useSeenFrequencies(source, otherSeen && !placeholder);
  const rank = useMemo(() => {
    if (placeholder) return null;
    if (mode === 'common') return commonRank(entry);
    if (mode === 'missed') return missedRank(entry, allWords ?? []);
    if (otherSeen) return seenList ? rankInSeenList(entry, seenList, languageKey) : null;
    return rankInSeenList(entry, rankSavedWords(songs, ignoredWords, makeIgnoredWordChecker), languageKey);
  }, [otherSeen, seenList, placeholder, mode, songs, ignoredWords, allWords, entry.word, entry.language, entry.forms, entry.quiz?.wrong]);
  // In the split pill, the wrong answers get a pill of their own beside Don't count (WrongPill)
  const wrongNote = segmented ? null : wrongNoteOf(entry);
  if (rank === null && !wrongNote && !before && !placeholder) return null;
  if (segmented) {
    // Each part a segment of one pill, with a thin line between them
    const parts: React.ReactNode[] = [];
    if (placeholder) parts.push(<View key="loading" style={[styles.item, styles.segment, styles.loading, { minWidth: 180 }]}><Text style={styles.text}>Loading</Text></View>);
    if (before) parts.push(<React.Fragment key="before">{before}</React.Fragment>);
    if (rank !== null)
      parts.push(
        <TouchableOpacity key="rank" style={[styles.item, styles.segment, { flexShrink: 1 }]} onPress={() => openWordsTop(mode, entry.word, entry.language)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Top ${rank} ${mode} word, show the list`}>
          <Ionicons name={mode === 'missed' ? 'close-circle-outline' : 'stats-chart-outline'} size={13} color={Colors.textSecondary} />
          <Text style={styles.text} numberOfLines={1}>Top #{rank} {mode}</Text>
        </TouchableOpacity>
      );
    return (
      <View style={[styles.pill, styles.segmented, placeholder && styles.emptyPill]}>
        {parts.flatMap((part, i) => (i ? [<View key={`line-${i}`} style={styles.segmentLine} />, part] : [part]))}
      </View>
    );
  }
  return (
    <View style={styles.row}>
      {/* The two pills stay on one line and shrink to fit, even at a large font size */}
      <View style={styles.pills}>
      {placeholder && (
        <>
          {/* Sized like the filled ones: the same icon (drawn clear) and text size */}
          <View style={[styles.item, styles.pill, styles.emptyPill, styles.loading, { minWidth: 150 }]}>
            <Ionicons name="stats-chart-outline" size={14} color="transparent" />
            <Text style={[styles.text, { fontSize: 13 }]}>Loading</Text>
          </View>
          <View style={[styles.item, styles.pill, styles.emptyPill, styles.loading, { minWidth: 130 }]}>
            <Ionicons name="stats-chart-outline" size={13} color="transparent" />
            <Text style={styles.text}>Loading</Text>
          </View>
        </>
      )}
      {before}
      {rank !== null && (
        // A pill like the songs-and-sentences one beside it
        <TouchableOpacity
          style={[styles.item, styles.pill, { flexShrink: 1 }]}
          onPress={() => openWordsTop(mode, entry.word, entry.language)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Top ${rank} ${mode} word, show the list`}
        >
          <Ionicons name={mode === 'missed' ? 'close-circle-outline' : 'stats-chart-outline'} size={13} color={Colors.textSecondary} />
          <Text style={styles.text} numberOfLines={1}>Top #{rank} {mode}</Text>
        </TouchableOpacity>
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

/**
 * Where the word stands, shown while its quiz is still asked (LYR-189). The same pill as under the answer
 * but never tappable, since the list in Words would show the answer: Seen and Missed name the exact place,
 * Common a range. Missed also says how often the word was missed: always on a wide screen, in place of the
 * place on a tap on a narrow one, which has no room for both.
 */
export function QuizStandingPill({ entry, isWide, centered = false }: { entry: Pick<WordEntry, 'word' | 'language' | 'forms' | 'quiz'>; isWide?: boolean; /** Listening and Speaking quizzes centre their prompt, so the pill sits in the middle (LYR-200) */ centered?: boolean }) {
  const songs = useStore((s) => s.songs);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const [stored] = usePersistedState<StoredReviewPriority>(REVIEW_PRIORITY_KEY, DEFAULT_REVIEW_PRIORITY, isReviewPriority);
  const mode: TopMode = normalizeReviewPriority(stored).most;
  const allWords = useStore((s) => (mode === 'missed' ? s.words : null));
  // Seen needs every song counted; until then there is no pill rather than a long count while the quiz opens
  const ready = useFactsReady();
  const [showCount, setShowCount] = React.useState(false);
  const [source] = useWordsSource();
  const otherSeen = source !== 'songs' && mode === 'seen';
  const seenList = useSeenFrequencies(source, otherSeen);
  const rank = useMemo(() => {
    if (mode === 'common') return commonRank(entry);
    if (mode === 'missed') return missedRank(entry, allWords ?? []);
    if (otherSeen) return seenList ? rankInSeenList(entry, seenList, languageKey) : null;
    return ready ? rankInSeenList(entry, rankSavedWords(songs, ignoredWords, makeIgnoredWordChecker), languageKey) : null;
  }, [otherSeen, seenList, mode, ready, songs, ignoredWords, allWords, entry.word, entry.language, entry.forms, entry.quiz?.wrong]);
  if (rank === null) return null;
  const icon = <Ionicons name={mode === 'missed' ? 'close-circle-outline' : 'stats-chart-outline'} size={13} color={Colors.textSecondary} />;
  const place = mode === 'common' ? commonRangeLabel(rank) : `Top #${rank} ${mode}`;
  const count = mode === 'missed' ? missedCountLabel(entry) : null;
  if (count && !isWide) {
    // Narrow: a tap swaps the place for how often it was missed, and back
    return (
      <View style={[styles.quizRow, centered && styles.quizRowCentered]}>
        <TouchableOpacity style={[styles.item, styles.pill, { flexShrink: 1 }]} onPress={() => setShowCount((v) => !v)} hitSlop={6} accessibilityRole="button" accessibilityLabel={showCount ? count : place}>
          {icon}
          <Text style={styles.text}>{showCount ? count : place}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={[styles.quizRow, centered && styles.quizRowCentered]}>
      <View style={[styles.item, styles.pill, { flexShrink: 1 }]} accessible accessibilityLabel={count ? `${place}, ${count}` : place}>
        {icon}
        <Text style={styles.text}>{place}</Text>
        {count ? (
          <>
            <View style={styles.quizLine} />
            <Text style={styles.text}>{count.replace(/^Missed /, '')}</Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The wrong answers as a pill of their own, on the Don't count line of Review's word card, so the
 * songs | Top #n pill above keeps its room (LYR-167)
 */
export function WrongPill({ entry }: { entry: Pick<WordEntry, 'quiz'> }) {
  const note = wrongNoteOf(entry);
  if (!note) return null;
  return (
    <View style={[styles.item, styles.pill, styles.wrongPill]} accessibilityLabel={note}>
      <Ionicons name="close-circle-outline" size={13} color={Colors.textSecondary} />
      <Text style={[styles.text, { flexShrink: 1 }]} numberOfLines={1}>{note}</Text>
    </View>
  );
}

/** The split pill's outline and lines in Review's word card (LYR-163) */
export const SEGMENT_LINE = 'rgba(255, 255, 255, 0.22)';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pill: { borderWidth: 1, borderColor: Colors.border, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  emptyPill: { flexShrink: 1, opacity: 0.5 },
  loading: { justifyContent: 'center' },
  text: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  // The shared pill: its segments bring their own padding, the pill only its border
  // Its outline and lines lighter than Colors.border, which hardly shows on the word card's surface
  segmented: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 0, paddingVertical: 0, maxWidth: '100%', alignSelf: 'flex-start', borderColor: SEGMENT_LINE },
  segment: { paddingHorizontal: 10, paddingVertical: 6 },
  // Outlined like the split pill above it, and shrinks before Don't count does
  wrongPill: { borderColor: SEGMENT_LINE, flexShrink: 1, minWidth: 0 },
  quizRow: { flexDirection: 'row', alignSelf: 'flex-start', maxWidth: '100%' },
  quizRowCentered: { alignSelf: 'center' },
  quizLine: { width: 1, alignSelf: 'stretch', marginVertical: 2, backgroundColor: SEGMENT_LINE },
  segmentLine: { width: 1, alignSelf: 'stretch', marginVertical: 6, backgroundColor: SEGMENT_LINE },
});

/**
 * The songs-and-sentences pill, the Top #n pill and the wrong answers in one row: below an answered
 * quiz in Review and in Learn, and on a word's page. Keep these places the same.
 */
export function WordFacts({ entry, onLookUpWord, guardOpen, segmented = false }: { entry: WordEntry; onLookUpWord?: (reason?: 'lookup' | 'song') => void; /** Holds back opening the songs list, e.g. while Bonus Speaking hides the IPA (LYR-576) */ guardOpen?: (open: () => void) => void; /** As one pill split by lines, e.g. in Review's word card (LYR-163) */ segmented?: boolean }) {
  const ready = useFactsReady();
  const songs = useStore((s) => s.songs);
  const words = useStore((s) => s.words);
  // In one pill, a songs segment that would draw nothing leaves no line before the next
  const hasSentences = useMemo(() => !segmented || !ready || wordSentences(entry, songs, words).length > 0, [segmented, ready, entry, songs, words]);
  // Until every song is counted, the pills are drawn empty at their size, so nothing moves when they fill
  if (!ready) return <WordStanding entry={entry} placeholder segmented={segmented} />;
  return <WordStanding entry={entry} segmented={segmented} before={hasSentences ? <WordFrequencyPill entry={entry} onLookUpWord={onLookUpWord} guardOpen={guardOpen} pill segment={segmented} /> : null} />;
}
