import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius } from '../constants/theme';
import { usePersistedState } from '../hooks/usePersistedState';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { openWordDetails } from '../navigation/embeddedLookup';
import { isLanguageExcluded, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { gapLine, quickQuizItem, quickQuizWords } from '../utils/quickQuiz';
import { useReviewingWords } from '../utils/reviewingWords';
import { dueWords, lineBoostIds, type ReviewItem } from '../utils/reviewQuiz';
import { LINE_BOOST_TYPES, SKILL_NAMES, skillScores, skillType } from '../utils/skills';
import { wordsOfTheDay } from '../utils/wordOfTheDay';
import { dueLabel, localDay, nextDueAt } from '../utils/wordQuiz';
import DueLabel from './DueLabel';
import { Text } from './Text';

const LANGUAGE_KEY = '@lyricsionary_quick_quiz_language';
const FOLDED_KEY = '@lyricsionary_quick_quiz_collapsed';
const isText = (v: unknown): v is string => typeof v === 'string';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

interface Answer {
  /** The option picked, or null for "I don't remember" */
  picked: number | null;
  /** The word as it was, where its bars move from */
  before: WordEntry;
}

/**
 * The sidebar's Today tab (phone and wide): one due word at a time, picked from options, counting like a
 * Review answer (LYR-480)
 */
export default function QuickQuiz({ onLeave }: { onLeave?: () => void }) {
  const words = useStoreWhileShown((s) => s.words);
  const songs = useStoreWhileShown((s) => s.songs);
  const excluded = useStore((s) => s.excludedLanguages);
  const reviewing = useReviewingWords();
  const [chosen, setChosen] = usePersistedState<string>(LANGUAGE_KEY, '', isText);
  const [folded, setFolded] = usePersistedState<boolean>(FOLDED_KEY, false, isBoolean);
  const [asked, setAsked] = useState<{ item: ReviewItem; answer?: Answer } | null>(null);
  // Words come due with time, not only with answers
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const isExcluded = (language: string) => isLanguageExcluded(excluded, language);
  const byLanguage = useMemo(() => {
    // Today's words of the day show their meaning just below
    const shown = wordsOfTheDay(words, localDay(Date.now()), isExcluded).map((p) => p.pick.entry.id);
    return quickQuizWords(words, Math.max(now, Date.now()), isExcluded, new Set([...shown, ...reviewing]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, excluded, reviewing, now]);
  const languages = [...byLanguage.keys()].sort();
  const answered = !!asked?.answer;
  // An answered question stays until Next; otherwise the chosen language, or the next one with due words
  const language = answered ? asked!.item.entry.language : byLanguage.has(chosen) ? chosen : languages[0];
  // Still to be asked, and not answered or removed somewhere else meanwhile
  const current = asked && (answered || (asked.item.entry.language === language && byLanguage.get(language)?.some((w) => w.id === asked.item.entry.id))) ? asked : null;
  const entry = current && words.find((w) => w.id === current.item.entry.id);

  // Before the paint, so "All caught up" doesn't flash between questions
  useLayoutEffect(() => {
    if (folded || (current && entry)) return;
    const list = language ? byLanguage.get(language) : undefined;
    const item = list ? quickQuizItem(list, words, songs) : null;
    if (item || asked) setAsked(item ? { item } : null);
  }, [folded, current, entry, language, byLanguage]);

  if (!words.length) return null;

  const choose = (next: string) => {
    setChosen(next);
    if (next !== asked?.item.entry.language) setAsked(null);
  };

  const answer = (picked: number | null) => {
    if (!current || current.answer || !entry) return;
    const { item } = current;
    const correct = picked === item.quiz.answerIndex;
    const { recordQuizAnswer, boostLineMeaning, words: saved } = useStore.getState();
    setAsked({ item, answer: { picked, before: entry } });
    // A line's other saved words get their share for filling its gap, as in Review
    if (correct && item.line && LINE_BOOST_TYPES.includes(item.typeId ?? '')) {
      void boostLineMeaning(lineBoostIds(item.line, entry.language, saved, entry.id), entry.word, item.line);
    }
    void recordQuizAnswer(entry.id, item.kind, correct, 1, false, item.typeId, item.target?.answer);
  };

  const openEditor = () => {
    if (!entry) return;
    openWordDetails({ word: entry.word, wordId: entry.id }, { beforeScreen: onLeave });
  };

  const body = () => {
    if (!current || !entry) {
      const due = dueWords(words, now, words).some((w) => !isExcluded(w.language));
      const next = due ? null : words.reduce<number | null>((first, w) => {
        const at = isExcluded(w.language) ? null : nextDueAt(w, now);
        return at !== null && (first === null || at < first) ? at : first;
      }, null);
      return (
        <View style={styles.none}>
          <Text style={styles.noneTitle}>{due ? 'Nothing to pick from' : 'All caught up'}</Text>
          {due ? <Text style={styles.hint}>Review has the words due for typing or speaking.</Text> : null}
          {next !== null ? <Text style={styles.hint}>{dueLabel(next, now)}</Text> : null}
        </View>
      );
    }
    const { item, answer: given } = current;
    const gap = item.kind === 'lyric';
    const correct = given?.picked === item.quiz.answerIndex;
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
          gap && !given ? (
            <Text style={styles.line}>{gapLine(item.line, item.wordAt)}</Text>
          ) : (
            <Text style={styles.line}>
              <Text style={styles.line}>{item.line.slice(0, item.wordAt.start)}</Text>
              <Text style={[styles.line, styles.lineWord]}>{item.line.slice(item.wordAt.start, item.wordAt.end)}</Text>
              <Text style={styles.line}>{item.line.slice(item.wordAt.end)}</Text>
            </Text>
          )
        ) : null}
        {gap && !item.noTranslation && item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
        {!gap && given && item.lineTranslation ? <Text style={styles.hint}>{item.lineTranslation}</Text> : null}
        <View style={styles.options}>
          {item.quiz.options.map((option, i) => {
            const right = !!given && i === item.quiz.answerIndex;
            const wrong = !!given && i === given.picked && !right;
            return (
              <TouchableOpacity
                key={option}
                style={[styles.option, right && styles.right, wrong && styles.wrong]}
                disabled={!!given}
                onPress={() => answer(i)}
                accessibilityRole="button"
                accessibilityLabel={`${option}${right ? ', right answer' : wrong ? ', your pick, not right' : ''}`}
              >
                <Text style={styles.optionText}>{right ? '✓ ' : wrong ? '✕ ' : ''}{option}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {!given ? (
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
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${score}%` }]} />
                  </View>
                  <Text style={styles.skillText}>{score}%</Text>
                </View>
              );
            })}
            {languages.length ? (
              <TouchableOpacity style={styles.next} onPress={() => setAsked(null)} accessibilityRole="button">
                <Text style={styles.nextText}>Next word</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.white} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.link} onPress={() => setAsked(null)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.linkText}>Done</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.link} onPress={openEditor} hitSlop={8} accessibilityRole="button">
              <Text style={styles.linkText}>Open in Word Editor</Text>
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
          {body()}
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
  next: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Colors.primary, borderRadius: Radius.tile, paddingVertical: 10 },
  nextText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  link: { alignSelf: 'center', paddingVertical: 2 },
  linkText: { color: Colors.textSecondary, fontSize: 13, textDecorationLine: 'underline' },
  none: { gap: 2 },
  noneTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
