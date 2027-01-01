import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius } from '../constants/theme';
import { usePersistedState } from '../hooks/usePersistedState';
import { useReadyToCount } from '../hooks/useReadyToCount';
import { StoreHiddenContext, useStoreWhileShown, useWordsLater } from '../hooks/useStoreWhileShown';
import { openWordDetails } from '../navigation/embeddedLookup';
import { isLanguageExcluded, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { afterPaint } from '../utils/afterPaint';
import { pointsEarned } from '../utils/earnedPoints';
import { saveAfterPaint } from '../utils/pendingQuizSaves';
import { useLoadTimer } from '../utils/loadTimer';
import { gapLine, type GivenAnswers, LISTEN_SHARE, NO_LISTEN_MS, nextQuizLanguage, quickListenItem, quickQuizHighlight, quickQuizSource, quickQuizSourceIcon, quickQuizTranslation, quickQuizWords, quickReadItem, quickSaysItself, withAnswers, withGiven } from '../utils/quickQuiz';
import { audioState, preloadAudio } from '../utils/audioPreload';
import { useReviewingWords } from '../utils/reviewingWords';
import { dueWords, lineBoostIds, rebuildReviewQuiz, type ReviewItem } from '../utils/reviewQuiz';
import { LINE_BOOST_TYPES, SKILL_NAMES, skillScores, skillType } from '../utils/skills';
import { wordsOfTheDay } from '../utils/wordOfTheDay';
import { answerChanges, dueLabel, localDay, nextDueAt } from '../utils/wordQuiz';
import Bone from './Bone';
import DueLabel from './DueLabel';
import { useHoldScroll } from './KeptScrollView';
import { LevelStepRow, useCountAhead } from './LevelStep';
import MeaningFlag from './MeaningFlag';
import { Text } from './Text';
import { ListenAudio } from './WordQuiz';

const LANGUAGE_KEY = '@lyricsionary_quick_quiz_language';
const FOLDED_KEY = '@lyricsionary_quick_quiz_collapsed';
const NO_LISTEN_KEY = '@lyricsionary_quick_quiz_no_listening_until';
const isNumber = (v: unknown): v is number => typeof v === 'number';
const isText = (v: unknown): v is string => typeof v === 'string';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

interface Answer {
  /** The option picked, or null for "I don't remember" */
  picked: number | null;
  /** The skills' scores before it, for the bars to move from */
  before: ReturnType<typeof skillScores>;
  /** Answered after "Can't listen now", so the word isn't said */
  silent: boolean;
}

const NO_ANSWERS: GivenAnswers = new Map();
const NO_WORDS: WordEntry[] = [];
const NONE_DUE: Map<string, WordEntry[]> = new Map();

/** The translation with the word's part of it marked */
function highlighted(text: string, ranges: Array<[number, number]> | null) {
  if (!ranges) return text;
  const parts: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach(([start, end], i) => {
    parts.push(text.slice(at, start));
    // Nested Text resets its font size, so it repeats it
    parts.push(<Text key={i} style={[styles.hint, styles.hintMatch]}>{text.slice(start, end)}</Text>);
    at = end;
  });
  parts.push(text.slice(at));
  return parts;
}

/** The card's shape while the first question is made */
function QuizSkeleton() {
  // Timed from when it's seen
  useLoadTimer(useContext(StoreHiddenContext) ? null : 'Quick quiz');
  return (
    <>
      <Bone raised style={styles.languageBone} />
      <Bone raised style={styles.wordBone} />
      <Bone raised style={styles.lineBone} />
      <View style={styles.options}>
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} raised style={styles.optionBone} />
        ))}
      </View>
    </>
  );
}

/** A skill's bar, moving from the score it had to what the answer made it (LYR-526) */
function SkillBar({ from, to }: { from: number; to: number }) {
  const at = useSharedValue(from);
  useEffect(() => {
    // A moment on the old score, so the change is seen
    at.value = withDelay(300, withTiming(to, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [to]);
  const width = useAnimatedStyle(() => ({ width: `${at.value}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, width]} />
    </View>
  );
}

/** Shown when there's no question: whether only Review can ask what's due, or when the next word is due */
function NothingAsked({ words, now, isExcluded, quiet }: { words: WordEntry[]; now: number; isExcluded: (language: string) => boolean; quiet: boolean }) {
  const { due, next } = useMemo(() => {
    if (dueWords(words, now, words).some((w) => !isExcluded(w.language))) return { due: true, next: null };
    const next = words.reduce<number | null>((first, w) => {
      const at = isExcluded(w.language) ? null : nextDueAt(w, now);
      return at !== null && (first === null || at < first) ? at : first;
    }, null);
    return { due: false, next };
  }, [words, now, isExcluded]);
  return (
    <View style={styles.none}>
      <Text style={styles.noneTitle}>{due ? 'Nothing to pick from' : 'All caught up'}</Text>
      {due ? <Text style={styles.hint}>{quiet ? 'Audio questions are off for a while.' : 'Review has the words due for typing or speaking.'}</Text> : null}
      {next !== null ? <Text style={styles.hint}>{dueLabel(next, now)}</Text> : null}
    </View>
  );
}

/**
 * The sidebar's Today tab (phone and wide): one due word at a time, picked from options, counting like a
 * Review answer (LYR-480).
 *
 * An answer shows its result at once (LYR-513): the word as the answer makes it is worked out here, it's saved after
 * that is on screen, and counting the due words again and making the next question come after both.
 *
 * The first question goes through every saved word, so the card starts as a skeleton and the rest of the sidebar
 * isn't kept waiting for it (LYR-534).
 *
 * A tap that moves on puts the next question up in the same draw, never an empty card first, and holds the sidebar's
 * scroll, as the new card is often shorter (LYR-658).
 */
export default function QuickQuiz({ onLeave }: { onLeave?: () => void }) {
  const holdScroll = useHoldScroll();
  const words = useWordsLater();
  const songs = useStoreWhileShown((s) => s.songs);
  const excluded = useStore((s) => s.excludedLanguages);
  const reviewing = useReviewingWords();
  const [chosen, setChosen] = usePersistedState<string>(LANGUAGE_KEY, '', isText);
  const [folded, setFolded] = usePersistedState<boolean>(FOLDED_KEY, false, isBoolean);
  // "Can't listen now" (LYR-555): no audio questions until then
  const [quietUntil, setQuietUntil] = usePersistedState<number>(NO_LISTEN_KEY, 0, isNumber);
  const [asked, setAsked] = useState<{ item: ReviewItem; answer?: Answer } | null>(null);
  const [given, setGiven] = useState(NO_ANSWERS);
  // The question whose sound has played by itself, so unfolding the card doesn't say it again
  const [heard, setHeard] = useState<ReviewItem | null>(null);
  // The words no question could be made from
  const [nothingIn, setNothingIn] = useState<WordEntry[] | null>(null);
  // False until the skeleton and the cards around it are on screen
  const ready = useReadyToCount();
  // Words come due with time, not only with answers
  const [now, setNow] = useState(() => Date.now());
  // Not while the sidebar is closed: every saved word was gone through again each minute behind the other screens (LYR-520)
  const hidden = useContext(StoreHiddenContext);
  useEffect(() => {
    if (hidden) return;
    // Opened again after more than a minute: a moment later, once the sidebar has slid in
    const timer = setTimeout(() => setNow(Date.now()), Math.max(1000, now + 60_000 - Date.now()));
    return () => clearTimeout(timer);
  }, [hidden, now]);

  const isExcluded = useCallback((language: string) => isLanguageExcluded(excluded, language), [excluded]);
  const counted = useMemo(() => {
    if (!ready) return NONE_DUE;
    // Today's words of the day show their meaning just below
    const shown = wordsOfTheDay(words, localDay(Date.now()), isExcluded).map((p) => p.pick.entry.id);
    return quickQuizWords(words, Math.max(now, Date.now()), isExcluded, new Set([...shown, ...reviewing]));
  }, [ready, words, isExcluded, reviewing, now]);
  const byLanguage = useMemo(() => withAnswers(counted, given, Date.now()), [counted, given]);
  const languages = [...byLanguage.keys()].sort();
  const answered = !!asked?.answer;
  // An answered question stays until Next; otherwise the chosen language, or the first one with due words
  const openLanguage = byLanguage.has(chosen) ? chosen : languages[0];
  const language = answered ? asked!.item.entry.language : openLanguage;
  // Still to be asked, and not answered or removed somewhere else meanwhile
  const current = asked && (answered || (asked.item.entry.language === language && byLanguage.get(language)?.some((w) => w.id === asked.item.entry.id))) ? asked : null;
  useCountAhead(current?.item.entry.language);
  // The language the next question is made in: with one up, the one Next word moves on to (LYR-655)
  const nextLanguage = current ? nextQuizLanguage(languages, current.item.entry.language) : openLanguage;
  const nextList = byLanguage.get(nextLanguage ?? '') ?? NO_WORDS;
  const saved = current && words.find((w) => w.id === current.item.entry.id);
  const entry = saved && (given.get(saved) ?? saved);

  const prepared = useRef<{ list: WordEntry[]; item: ReviewItem | null } | null>(null);
  // An audio question whose sound is loading or loaded, to follow the one shown
  const queued = useRef<ReviewItem | null>(null);
  const quiet = () => Date.now() < quietUntil;
  // The queued word's question isn't asked to be read meanwhile, unless it's the only one left
  const readList = (list: WordEntry[]) => {
    const rest = list.filter((w) => w.id !== queued.current?.entry.id);
    return rest.length ? rest : list;
  };
  const readItem = (list: WordEntry[]) => quickReadItem(readList(list), words, songs) ?? quickReadItem(list, words, songs);
  // The next question: the audio one once its sound is here, else one to read. Never waited for, unless
  // the words left can only be asked by ear
  const nextItem = (list: WordEntry[], silent: boolean): ReviewItem | null => {
    const waiting = queued.current && !silent && list.some((w) => w.id === queued.current!.entry.id) ? queued.current : null;
    const state = waiting ? audioState(words.find((w) => w.id === waiting.entry.id) ?? waiting.entry) : undefined;
    if (waiting && state === 'ready') {
      queued.current = null;
      return { ...waiting, quiz: rebuildReviewQuiz(waiting, words) };
    }
    if (state === 'failed') queued.current = null;
    const read = prepared.current?.list === list && prepared.current.item?.entry.id !== queued.current?.entry.id ? prepared.current.item : readItem(list);
    if (read || silent || state === 'failed') return read;
    const listen = waiting ?? quickListenItem(list, words, songs);
    queued.current = null;
    return listen;
  };
  /** Puts the next question from `list` up, or that there's none */
  const ask = (list: WordEntry[], silent = quiet()) => {
    const item = nextItem(list, silent);
    prepared.current = null;
    if (item || asked) setAsked(item ? { item } : null);
    if (!item) setNothingIn(list);
  };
  // The first question, and one for a word that left meanwhile. Before the paint, so "All caught up" doesn't flash
  useLayoutEffect(() => {
    if (!ready || folded || (current && entry)) return;
    ask(nextList);
  }, [ready, folded, current, entry, nextList]);

  // While a result is read, the next question is made, once the due words have its answer
  const settled = byLanguage === counted;
  useEffect(() => {
    if (folded || !answered || !settled || !nextList.length) return;
    let live = true;
    void afterPaint(() => {
      if (live) prepared.current = { list: nextList, item: readItem(nextList) };
    });
    return () => {
      live = false;
    };
  }, [folded, answered, settled, nextList]);

  // While a question is up, the audio one to follow it is picked and its sound loaded (LYR-555)
  const shownId = current?.item.entry.id;
  useEffect(() => {
    if (hidden || folded || !shownId || quiet()) return;
    if (queued.current && queued.current.entry.language === nextLanguage && queued.current.entry.id !== shownId) return;
    queued.current = null;
    if (Math.random() >= LISTEN_SHARE) return;
    let live = true;
    void afterPaint(() => {
      if (!live) return;
      const item = quickListenItem(nextList.filter((w) => w.id !== shownId), words, songs);
      queued.current = item;
      if (item) void preloadAudio(item.entry);
    });
    return () => {
      live = false;
    };
    // Once for each question, not for each change to the words
  }, [hidden, folded, shownId]);
  // The shown word's sound: a question read is said once answered (LYR-656), and one asked by ear is
  // still loading when only audio questions were left
  useEffect(() => {
    if (!hidden && !folded && entry) void preloadAudio(entry);
  }, [hidden, folded, shownId]);

  if (!words.length) return null;

  // A tap's next question goes up with the tap itself: a draw of the card without one made the sidebar jump (LYR-658)
  const moveOn = (list: WordEntry[], silent?: boolean) => {
    holdScroll();
    ask(list, silent);
  };

  // `another` asks a new question even in the language of the one shown
  const choose = (next: string, another = false) => {
    setChosen(next);
    if (another || next !== asked?.item.entry.language) moveOn(byLanguage.get(next) ?? NO_WORDS);
  };

  const answer = (picked: number | null) => {
    if (!current || current.answer || !entry || !saved) return;
    const { item } = current;
    const correct = picked === item.quiz.answerIndex;
    const meaning = item.target?.answer;
    setAsked({ item, answer: { picked, before: skillScores(entry), silent: quiet() } });
    const after = { ...entry, ...answerChanges(entry, item.kind, correct, Date.now(), 1, false, item.typeId, meaning) };
    setGiven(withGiven(given, saved, after));
    // A new level shows with the answer, even with a review open beside the sidebar (LYR-580)
    pointsEarned({ before: [saved], after: [after], apart: true });
    saveAfterPaint(() => {
      const { recordQuizAnswer, boostLineMeaning, words: all } = useStore.getState();
      // A line's other saved words get their share for filling its gap, as in Review
      if (correct && item.line && LINE_BOOST_TYPES.includes(item.typeId ?? '')) {
        void boostLineMeaning(lineBoostIds(item.line, entry.language, all, entry.id), entry.word, item.line);
      }
      return recordQuizAnswer(entry.id, item.kind, correct, 1, false, item.typeId, meaning);
    });
  };

  const cantListen = () => {
    setQuietUntil(Date.now() + NO_LISTEN_MS);
    queued.current = null;
    prepared.current = null;
    moveOn(byLanguage.get(language) ?? NO_WORDS, true);
  };

  const openEditor = () => {
    if (!entry) return;
    openWordDetails({ word: entry.word, wordId: entry.id }, { beforeScreen: onLeave });
  };

  const body = () => {
    // Just before the paint, the next question or that there's none
    if (!current || !entry) return nothingIn === nextList ? <NothingAsked words={words} now={now} isExcluded={isExcluded} quiet={quiet()} /> : null;
    const { item, answer: picked } = current;
    const listen = !!item.listen;
    const saysItself = quickSaysItself({ listen, answered: !!picked, silent: picked?.silent, heard: heard === item, hidden });
    // Pick the word: its meaning alone, the line coming with the answer
    const wordPick = item.way === 'word';
    const gap = item.kind === 'lyric' && !listen && !wordPick;
    const correct = picked?.picked === item.quiz.answerIndex;
    // Once answered, the line's translation whatever was asked; before that only a gap quiz's hint
    // Offered while the asked language has more words and Next word leaves it
    const stay = picked && nextLanguage !== language && byLanguage.has(language) ? language : undefined;
    const translation = (picked && item.wordAt ? quickQuizTranslation(item, songs) : undefined) ?? (gap && !item.noTranslation ? item.hint : undefined);
    const lineShown = !!item.line && !!item.wordAt && ((!listen && !item.lineAfter) || !!picked);
    const source = lineShown ? quickQuizSource(item, songs, gap && !picked) : undefined;
    return (
      <>
        {listen ? (
          <View style={styles.listen}>
            {picked ? <Text style={styles.word}>{entry.word}</Text> : null}
            <ListenAudio key={entry.id} entry={entry} big iconOnly replayKeys="side" enterReplays={!picked} autoPlay={saysItself} onAutoPlayDone={() => setHeard(item)} />
            <Text style={styles.hint}>{item.kind === 'lyric' ? 'Which word did you hear?' : 'What does it mean?'}</Text>
          </View>
        ) : wordPick ? (
          <View>
            <View style={styles.meaningRow}>
              <MeaningFlag language={entry.language} />
              <Text style={[styles.word, styles.meaning]}>{item.target?.answer}</Text>
            </View>
            <Text style={styles.hint}>Which word means this?</Text>
          </View>
        ) : gap ? (
          <Text style={styles.hint}>Which word is missing?</Text>
        ) : (
          <View>
            <Text style={styles.word}>{entry.word}</Text>
            <Text style={styles.hint}>{item.line && !item.lineAfter ? 'What does it mean here?' : 'What does it mean?'}</Text>
          </View>
        )}
        {lineShown && item.line && item.wordAt ? (
          gap && !picked ? (
            <Text style={styles.line}>{gapLine(item.line, item.wordAt)}</Text>
          ) : (
            <Text style={styles.line}>
              <Text style={styles.line}>{item.line.slice(0, item.wordAt.start)}</Text>
              <Text style={[styles.line, styles.lineWord]}>{item.line.slice(item.wordAt.start, item.wordAt.end)}</Text>
              <Text style={styles.line}>{item.line.slice(item.wordAt.end)}</Text>
            </Text>
          )
        ) : null}
        {translation ? <Text style={styles.hint}>{picked ? highlighted(translation, quickQuizHighlight(item, translation)) : translation}</Text> : null}
        {source ? (
          <Text style={styles.source}>
            <Ionicons name={quickQuizSourceIcon(item)} size={12} color={Colors.textMuted} /> {source}
          </Text>
        ) : null}
        <View style={styles.options}>
          {item.quiz.options.map((option, i) => {
            const right = !!picked && i === item.quiz.answerIndex;
            const wrong = !!picked && i === picked.picked && !right;
            return (
              <TouchableOpacity
                key={option}
                style={[styles.option, right && styles.right, wrong && styles.wrong]}
                disabled={!!picked}
                onPress={() => answer(i)}
                accessibilityRole="button"
                accessibilityLabel={`${option}${right ? ', right answer' : wrong ? ', your pick, not right' : ''}`}
              >
                <Text style={styles.optionText}>{right ? '✓ ' : wrong ? '✕ ' : ''}{option}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {!picked ? (
          <View style={styles.links}>
            <TouchableOpacity style={styles.link} onPress={() => answer(null)} hitSlop={8} accessibilityRole="button">
              <Text style={styles.linkText}>I don't remember</Text>
            </TouchableOpacity>
            {listen ? (
              <TouchableOpacity style={styles.link} onPress={cantListen} hitSlop={8} accessibilityRole="button">
                <Text style={styles.linkText}>Can't listen now</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <>
            <View style={styles.verdict}>
              <Text style={[styles.verdictText, { color: correct ? Colors.success : Colors.danger }]}>{correct ? 'Right!' : 'Not quite'}</Text>
              {listen ? null : <ListenAudio key={entry.id} entry={entry} iconOnly autoPlay={saysItself} onAutoPlayDone={() => setHeard(item)} />}
              <DueLabel entry={entry} inline />
            </View>
            {/* Its own rows rather than the Review's LevelTrack, whose names don't fit this narrow column */}
            {(skillType(item.typeId)?.skills ?? []).map((skill) => {
              const score = skillScores(entry)[skill] ?? 0;
              return (
                <View key={skill} style={styles.skill} accessible accessibilityLabel={`${SKILL_NAMES[skill]} ${score}%`}>
                  <Text style={styles.skillText}>{SKILL_NAMES[skill]}</Text>
                  <SkillBar from={picked.before[skill] ?? 0} to={score} />
                  <Text style={styles.skillText}>{score}%</Text>
                </View>
              );
            })}
            <LevelStepRow ids={[entry.id]} compact />
            {languages.length ? (
              <View style={styles.nextRow}>
                <TouchableOpacity style={[styles.next, styles.nextWord]} onPress={() => nextLanguage && choose(nextLanguage, true)} accessibilityRole="button">
                  <Text style={styles.nextText}>Next word</Text>
                  <Ionicons name="chevron-forward" size={16} color={Colors.white} />
                </TouchableOpacity>
                {stay ? (
                  <TouchableOpacity style={[styles.next, styles.sameLanguage]} onPress={() => choose(stay, true)} accessibilityRole="button" accessibilityLabel={`Next word in ${stay} again`}>
                    <Text style={styles.nextText}>{getFlagForLanguage(stay)}</Text>
                    <Ionicons name="repeat" size={14} color={Colors.primaryLight} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity style={styles.link} onPress={() => moveOn(NO_WORDS)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.linkText}>Done</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.link} onPress={openEditor} hitSlop={8} accessibilityRole="button">
              <Text style={styles.linkText}>Look up</Text>
            </TouchableOpacity>
          </>
        )}
      </>
    );
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setFolded(!folded)}
        accessibilityRole="button"
        accessibilityLabel={folded ? 'Show the Quick quiz' : 'Fold the Quick quiz'}
      >
        <Ionicons name={folded ? 'chevron-forward' : 'chevron-down'} size={14} color={Colors.textSecondary} />
        <Ionicons name="flash-outline" size={14} color={Colors.warning} />
        <Text style={styles.title}>Quick quiz</Text>
      </TouchableOpacity>
      {!folded && (
        <>
          {languages.length > 0 && (
            <View style={styles.languages}>
              {languages.map((key) => (
                <TouchableOpacity
                  key={key}
                  style={[styles.language, key === language && styles.languageOn]}
                  onPress={() => choose(key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: key === language }}
                  accessibilityLabel={`${key}, ${byLanguage.get(key)!.length} due`}
                >
                  <Text style={[styles.languageText, key === language && styles.languageTextOn]}>{`${getFlagForLanguage(key)} ${byLanguage.get(key)!.length} due`}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          {ready ? body() : <QuizSkeleton />}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12, gap: 8, borderRadius: Radius.card, borderWidth: 1, borderColor: Colors.primary + '80', backgroundColor: Colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 11, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  languages: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  language: { borderWidth: 1, borderColor: Colors.border, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 5 },
  languageOn: { borderColor: Colors.primary, backgroundColor: Colors.primary + '40' },
  languageText: { fontSize: 12, color: Colors.textSecondary },
  languageTextOn: { color: Colors.text },
  word: { fontSize: 18, fontWeight: '700', color: Colors.text },
  meaningRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  meaning: { flexShrink: 1, lineHeight: 24 },
  hint: { fontSize: 13, color: Colors.textSecondary },
  hintMatch: { fontWeight: '700', color: Colors.text },
  // Nested Text resets its font size, so each piece of the line repeats it
  line: { fontSize: 15, color: Colors.text, fontStyle: 'italic' },
  lineWord: { fontWeight: '700', color: Colors.primaryLight },
  source: { fontSize: 12, color: Colors.textMuted },
  // Two to a row; a long option wraps inside its cell, whose row grows with it
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: { flexBasis: '45%', flexGrow: 1, justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.tile, backgroundColor: Colors.surfaceLight, paddingVertical: 9, paddingHorizontal: 8 },
  right: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.16)' },
  wrong: { borderColor: Colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.16)' },
  optionText: { fontSize: 14, color: Colors.text, textAlign: 'center' },
  verdict: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  verdictText: { fontSize: 14, fontWeight: '700' },
  skill: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillText: { fontSize: 12, color: Colors.textSecondary },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: Colors.primary },
  next: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Colors.primary, borderRadius: Radius.tile, paddingVertical: 10, paddingHorizontal: 8 },
  nextRow: { flexDirection: 'row', gap: 6 },
  nextWord: { flex: 1, paddingHorizontal: 4 },
  sameLanguage: { paddingHorizontal: 6, backgroundColor: Colors.surfaceLight, borderWidth: 1, borderColor: Colors.primary },
  nextText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  link: { alignSelf: 'center', paddingVertical: 2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 4 },
  listen: { alignItems: 'center', gap: 4 },
  linkText: { color: Colors.textSecondary, fontSize: 13, textDecorationLine: 'underline' },
  languageBone: { width: 76, height: 26, borderRadius: 9 },
  wordBone: { width: '40%', height: 22, borderRadius: 6 },
  lineBone: { width: '80%', height: 18, borderRadius: 6 },
  optionBone: { flexBasis: '45%', flexGrow: 1, height: 40, borderRadius: Radius.tile },
  none: { gap: 2 },
  noneTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
