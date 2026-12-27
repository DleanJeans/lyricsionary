import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius } from '../constants/theme';
import { usePersistedState } from '../hooks/usePersistedState';
import { StoreHiddenContext, useStoreWhileShown, useWordsLater } from '../hooks/useStoreWhileShown';
import { openWordDetails } from '../navigation/embeddedLookup';
import { isLanguageExcluded, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { afterPaint } from '../utils/afterPaint';
import { saveAfterPaint } from '../utils/pendingQuizSaves';
import { useLoadTimer } from '../utils/loadTimer';
import { gapLine, type GivenAnswers, nextQuizLanguage, quickQuizHighlight, quickQuizItem, quickQuizTranslation, quickQuizWords, withAnswers, withGiven } from '../utils/quickQuiz';
import { useReviewingWords } from '../utils/reviewingWords';
import { dueWords, lineBoostIds, type ReviewItem } from '../utils/reviewQuiz';
import { LINE_BOOST_TYPES, SKILL_NAMES, skillScores, skillType } from '../utils/skills';
import { wordsOfTheDay } from '../utils/wordOfTheDay';
import { answerChanges, dueLabel, localDay, nextDueAt } from '../utils/wordQuiz';
import Bone from './Bone';
import DueLabel from './DueLabel';
import { Text } from './Text';

const LANGUAGE_KEY = '@lyricsionary_quick_quiz_language';
const FOLDED_KEY = '@lyricsionary_quick_quiz_collapsed';
const isText = (v: unknown): v is string => typeof v === 'string';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

interface Answer {
  /** The option picked, or null for "I don't remember" */
  picked: number | null;
  /** The skills' scores before it, for the bars to move from */
  before: ReturnType<typeof skillScores>;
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
  useLoadTimer('Quick quiz');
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
function NothingAsked({ words, now, isExcluded }: { words: WordEntry[]; now: number; isExcluded: (language: string) => boolean }) {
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
      {due ? <Text style={styles.hint}>Review has the words due for typing or speaking.</Text> : null}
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
 */
export default function QuickQuiz({ onLeave }: { onLeave?: () => void }) {
  const words = useWordsLater();
  const songs = useStoreWhileShown((s) => s.songs);
  const excluded = useStore((s) => s.excludedLanguages);
  const reviewing = useReviewingWords();
  const [chosen, setChosen] = usePersistedState<string>(LANGUAGE_KEY, '', isText);
  const [folded, setFolded] = usePersistedState<boolean>(FOLDED_KEY, false, isBoolean);
  const [asked, setAsked] = useState<{ item: ReviewItem; answer?: Answer } | null>(null);
  const [given, setGiven] = useState(NO_ANSWERS);
  // The words no question could be made from
  const [nothingIn, setNothingIn] = useState<WordEntry[] | null>(null);
  // False until the skeleton and the cards around it are on screen
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void afterPaint(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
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
  // An answered question stays until Next; otherwise the chosen language, or the next one with due words
  const nextLanguage = byLanguage.has(chosen) ? chosen : languages[0];
  const language = answered ? asked!.item.entry.language : nextLanguage;
  const nextList = byLanguage.get(nextLanguage) ?? NO_WORDS;
  // Still to be asked, and not answered or removed somewhere else meanwhile
  const current = asked && (answered || (asked.item.entry.language === language && byLanguage.get(language)?.some((w) => w.id === asked.item.entry.id))) ? asked : null;
  const saved = current && words.find((w) => w.id === current.item.entry.id);
  const entry = saved && (given.get(saved) ?? saved);

  const prepared = useRef<{ list: WordEntry[]; item: ReviewItem | null } | null>(null);
  // Before the paint, so "All caught up" doesn't flash between questions
  useLayoutEffect(() => {
    if (!ready || folded || (current && entry)) return;
    const item = prepared.current?.list === nextList ? prepared.current.item : quickQuizItem(nextList, words, songs);
    prepared.current = null;
    if (item || asked) setAsked(item ? { item } : null);
    if (!item) setNothingIn(nextList);
  }, [ready, folded, current, entry, nextList]);

  // While a result is read, the next question is made, once the due words have its answer
  const settled = byLanguage === counted;
  useEffect(() => {
    if (folded || !answered || !settled || !nextList.length) return;
    let live = true;
    void afterPaint(() => {
      if (live) prepared.current = { list: nextList, item: quickQuizItem(nextList, words, songs) };
    });
    return () => {
      live = false;
    };
  }, [folded, answered, settled, nextList]);

  if (!words.length) return null;

  const choose = (next: string) => {
    setChosen(next);
    if (next !== asked?.item.entry.language) setAsked(null);
  };

  const answer = (picked: number | null) => {
    if (!current || current.answer || !entry || !saved) return;
    const { item } = current;
    const correct = picked === item.quiz.answerIndex;
    const meaning = item.target?.answer;
    setAsked({ item, answer: { picked, before: skillScores(entry) } });
    setGiven(withGiven(given, saved, { ...entry, ...answerChanges(entry, item.kind, correct, Date.now(), 1, false, item.typeId, meaning) }));
    saveAfterPaint(() => {
      const { recordQuizAnswer, boostLineMeaning, words: all } = useStore.getState();
      // A line's other saved words get their share for filling its gap, as in Review
      if (correct && item.line && LINE_BOOST_TYPES.includes(item.typeId ?? '')) {
        void boostLineMeaning(lineBoostIds(item.line, entry.language, all, entry.id), entry.word, item.line);
      }
      return recordQuizAnswer(entry.id, item.kind, correct, 1, false, item.typeId, meaning);
    });
  };

  const openEditor = () => {
    if (!entry) return;
    openWordDetails({ word: entry.word, wordId: entry.id }, { beforeScreen: onLeave });
  };

  const body = () => {
    // Just before the paint, the next question or that there's none
    if (!current || !entry) return nothingIn === nextList ? <NothingAsked words={words} now={now} isExcluded={isExcluded} /> : null;
    const { item, answer: picked } = current;
    const gap = item.kind === 'lyric';
    const correct = picked?.picked === item.quiz.answerIndex;
    // Once answered, the line's translation whatever was asked; before that only a gap quiz's hint
    const other = picked ? nextQuizLanguage(languages, language, nextLanguage) : undefined;
    const translation = (picked && item.wordAt ? quickQuizTranslation(item, songs) : undefined) ?? (gap && !item.noTranslation ? item.hint : undefined);
    return (
      <>
        {gap ? (
          <Text style={styles.hint}>Which word is missing?</Text>
        ) : (
          <View>
            <Text style={styles.word}>{entry.word}</Text>
            <Text style={styles.hint}>{item.line ? 'What does it mean here?' : 'What does it mean?'}</Text>
          </View>
        )}
        {item.line && item.wordAt ? (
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
          <TouchableOpacity style={styles.link} onPress={() => answer(null)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.linkText}>I don't remember</Text>
          </TouchableOpacity>
        ) : (
          <>
            <View style={styles.verdict}>
              <Text style={[styles.verdictText, { color: correct ? Colors.success : Colors.danger }]}>{correct ? 'Right!' : 'Not quite'}</Text>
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
            {languages.length ? (
              <View style={styles.nextRow}>
                <TouchableOpacity style={[styles.next, styles.nextWord]} onPress={() => setAsked(null)} accessibilityRole="button">
                  <Text style={styles.nextText}>Next word</Text>
                  <Ionicons name="chevron-forward" size={16} color={Colors.white} />
                </TouchableOpacity>
                {other ? (
                  <TouchableOpacity style={[styles.next, styles.nextLanguage]} onPress={() => choose(other)} accessibilityRole="button" accessibilityLabel={`Next word in ${other}`}>
                    <Text style={styles.nextText}>{getFlagForLanguage(other)}</Text>
                    <Ionicons name="play-skip-forward" size={12} color={Colors.primaryLight} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity style={styles.link} onPress={() => setAsked(null)} hitSlop={8} accessibilityRole="button">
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
  hint: { fontSize: 13, color: Colors.textSecondary },
  hintMatch: { fontWeight: '700', color: Colors.text },
  // Nested Text resets its font size, so each piece of the line repeats it
  line: { fontSize: 15, color: Colors.text, fontStyle: 'italic' },
  lineWord: { fontWeight: '700', color: Colors.primaryLight },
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
  nextLanguage: { paddingHorizontal: 6, backgroundColor: Colors.surfaceLight, borderWidth: 1, borderColor: Colors.primary },
  nextText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  link: { alignSelf: 'center', paddingVertical: 2 },
  linkText: { color: Colors.textSecondary, fontSize: 13, textDecorationLine: 'underline' },
  languageBone: { width: 76, height: 26, borderRadius: 9 },
  wordBone: { width: '40%', height: 22, borderRadius: 6 },
  lineBone: { width: '80%', height: 18, borderRadius: 6 },
  optionBone: { flexBasis: '45%', flexGrow: 1, height: 40, borderRadius: Radius.tile },
  none: { gap: 2 },
  noneTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
