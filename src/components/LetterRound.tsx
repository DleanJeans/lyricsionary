import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, ui } from '../constants/theme';
import { hasAlphabetVoice, saveLetters, useLetters, useWordSources } from '../hooks/useLetters';
import { usePersistedState } from '../hooks/usePersistedState';
import { alphabetOf } from '../languages/alphabets';
import { useStore } from '../store/useStore';
import { HIDDEN_STREAKS_KEY, isHiddenStreaks, isStreakGoals, STREAK_GOALS_KEY } from '../utils/languageStreaks';
import { answerLetter, isKnownLetter, LETTER_QUIZ_NAME, LETTER_QUIZZES, letterStreakWords, metLetters, practiceWord, readRight, type DueLetter } from '../utils/letters';
import { goalsMetBy } from '../utils/reviewGoal';
import LetterQuestion from './LetterQuestion';
import LetterResults, { type LetterResult } from './LetterResults';
import LetterSegments from './LetterSegments';
import { GoalMetCard } from './ReviewGoal';
import { Text } from './Text';

const NO_GOALS: Record<string, number> = {};
const NO_HIDDEN: string[] = [];

interface Props {
  due: DueLetter[];
  /** A words round follows, so this one has no Review done of its own */
  wordsAfter: boolean;
  onFinish: (results: LetterResult[], startedAt: number) => void;
  onClose: () => void;
  onStatus?: (at: number, total: number) => void;
}

/** A review's letters: each asked its next quiz, a missed one again at the end */
export default function LetterRound({ due, wordsAfter, onFinish, onClose, onStatus }: Props) {
  const progress = useLetters();
  const sources = useWordSources();
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState(due);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [results, setResults] = useState<LetterResult[]>([]);
  const [startedAt] = useState(() => Date.now());
  const item = queue[at];
  const answered = answers.length > at;
  const met = metLetters(progress);
  // Picked once for each quiz, not again as the answer changes the letters
  const word = useMemo(() => (item ? practiceWord(item.letter, metLetters(progress), sources(alphabetOf(item.letter))) : undefined), [at, !!progress[item?.letter ?? '']]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (item) onStatus?.(at, queue.length);
  }, [at, queue.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (right: boolean) => {
    const { letter, quiz } = item;
    const now = Date.now();
    const ear = hasAlphabetVoice(alphabetOf(letter));
    const change = (p: typeof progress) => {
      const next = answerLetter(p, letter, quiz, right, now);
      return right && quiz === 'word' && word ? readRight(next, word.word, now) : next;
    };
    const known = right && !isKnownLetter(progress[letter], ear) && isKnownLetter(change(progress)[letter], ear);
    void saveLetters(change);
    setAnswers((a) => [...a, right]);
    // The first try is the score; the second is practice
    if (at < due.length) setResults((r) => [...r, { letter, right, known }]);
    if (!right && at < due.length) setQueue((q) => [...q, item]);
  };
  const next = () => {
    if (at + 1 >= queue.length && wordsAfter) return onFinish(results, startedAt);
    setAt(at + 1);
  };
  const finished = !item;
  const ended = useRef(false);
  useEffect(() => {
    if (finished && !ended.current) {
      ended.current = true;
      onStatus?.(queue.length, queue.length);
    }
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>{finished ? 'Review done' : `Letter ${at + 1} of ${queue.length}`}</Text>
        {!finished && <Text style={styles.detail}>{LETTER_QUIZ_NAME[item.quiz]}</Text>}
        <TouchableOpacity onPress={onClose} hitSlop={10} style={{ marginLeft: 'auto' }} accessibilityRole="button" accessibilityLabel="Close review">
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
      {!finished && <LetterSegments done={queue.map((_, i) => answers[i] ?? null)} />}
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingVertical: 10 }}>
        {finished ? (
          <RoundDone results={results} startedAt={startedAt} />
        ) : (
          word && <LetterQuestion key={at} letter={item.letter} quiz={item.quiz} word={word} met={met} onAnswer={answer} />
        )}
      </ScrollView>
      <View style={{ gap: 8, paddingBottom: Math.max(insets.bottom, 12) }}>
        {!finished && (
          <View style={styles.steps}>
            <Text style={styles.stepLetter}>{item.letter}</Text>
            <View style={{ flex: 1 }}>
              <LetterSegments height={6} done={LETTER_QUIZZES.map((q) => (progress[item.letter]?.got.includes(q) ? true : null))} />
            </View>
          </View>
        )}
        {(finished || answered) && (
          <TouchableOpacity style={ui.button} onPress={finished ? () => onFinish(results, startedAt) : next} accessibilityRole="button" accessibilityLabel={finished ? 'Done' : 'Next'}>
            <Text style={ui.buttonText}>{finished ? 'Done' : `Next ${at + 1}/${queue.length}`}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function RoundDone({ results, startedAt }: { results: LetterResult[]; startedAt: number }) {
  const progress = useLetters();
  const words = useStore((s) => s.words);
  const [goals] = usePersistedState<Record<string, number>>(STREAK_GOALS_KEY, NO_GOALS, isStreakGoals);
  const [hidden] = usePersistedState<string[]>(HIDDEN_STREAKS_KEY, NO_HIDDEN, isHiddenStreaks);
  const met = goalsMetBy([...words, ...letterStreakWords(progress, startedAt)], [...words, ...letterStreakWords(progress)], [...new Set(results.map((r) => alphabetOf(r.letter).language))], goals, hidden, Date.now());
  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <Ionicons name="trophy-outline" size={40} color={Colors.primaryLight} />
      <Text style={styles.score}>{`${results.filter((r) => r.right).length} of ${results.length} right`}</Text>
      {met.map((g) => <GoalMetCard key={g.language} met={g} />)}
      <LetterResults results={results} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexShrink: 1, flexGrow: 1, gap: 8 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  title: { fontSize: 17, fontWeight: '700', color: Colors.text },
  detail: { fontSize: 13, color: Colors.textSecondary },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepLetter: { fontSize: 18, fontWeight: '700', color: Colors.text },
  score: { fontSize: 16, color: Colors.text },
});
