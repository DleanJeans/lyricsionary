import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, TextInput as RNTextInput, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './Text';
import { Colors, Radius } from '../constants/theme';
import Bone from './Bone';
import { useStore } from '../store/useStore';
import { useWordTab } from '../store/useWordTab';
import type { WordEntry } from '../types';
import type { GuessResult, OtherMeaning } from '../hooks/useMeaningGuess';
import { guessMatches, matchedMeaning, shownGuess, type GuessSense } from '../utils/meaningGuess';
import { enterGoesNext, quizKeyAction } from '../utils/quizKeys';
import { buildMeaningQuiz } from '../utils/wordQuiz';
import { normalizePartOfSpeech } from '../utils/partOfSpeech';
import { getWiktionaryDefinitions } from '../utils/wiktionary';
import { LevelTrack } from './WordQuiz';

interface Props {
  entry: WordEntry;
  sense: GuessSense;
  songId?: string;
  /** Words whose meanings aren't offered as wrong ones, e.g. a German compound's parts */
  excludeWords?: string[];
  result: GuessResult | null;
  onAnswer: (points: 0 | 50 | 100, given: string, other?: OtherMeaning) => void;
  /** Wide web (LYR-444): opens the Word Editor. 1-4 then pick, and Enter checks a pick and, once answered, opens it */
  onOpenEditor?: () => void;
}

function typingSomewhere() {
  if (Platform.OS !== 'web') return !!RNTextInput.State.currentlyFocusedInput();
  const at = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);
  return !!at && (at.tagName === 'INPUT' || at.tagName === 'TEXTAREA' || at.isContentEditable);
}

/**
 * "What does X mean here?" on a new word's card (LYR-335): typing it fills Meaning, Pick from 4 fills
 * 50%, and the meaning shows only once answered
 */
export default function MeaningGuess({ entry, sense, songId, excludeWords, result, onAnswer, onOpenEditor }: Props) {
  const [typed, setTyped] = useState('');
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  // Built once, so the options don't reshuffle
  const [quiz] = useState(() => buildMeaningQuiz({ entry, ...sense, songId: songId ?? '', excludeWords }, useStore.getState().words));
  const current = useStore((s) => s.words.find((w) => w.id === entry.id)) ?? entry;

  const checkTyped = async () => {
    if (busy.current || !typed.trim()) return;
    busy.current = true;
    setChecking(true);
    let right = guessMatches(typed, [sense.answer]);
    let other: OtherMeaning | undefined;
    if (!right) {
      const saved: { text?: string; partOfSpeech?: string }[] = [
        ...(entry.contexts ?? []).map((c) => ({ text: c.definition, partOfSpeech: c.partOfSpeech })),
        ...(entry.definitions ?? []),
      ];
      const find = (meanings: { text?: string; partOfSpeech?: string }[]) => {
        for (const { text, partOfSpeech } of meanings) {
          const match = matchedMeaning(typed, [text ?? '']);
          if (match) return { text: match, partOfSpeech: normalizePartOfSpeech(partOfSpeech) };
        }
      };
      // What Wiktionary lists for the word is right too
      other = find(saved) ?? find((await getWiktionaryDefinitions(entry.word, entry.language ?? '').catch(() => null)) ?? []);
      right = !!other;
    }
    setChecking(false);
    busy.current = false;
    // The answer shows with the whole card in sight
    Keyboard.dismiss();
    onAnswer(right ? 100 : 0, typed.trim(), other);
  };

  const checkPick = () => {
    if (quiz && picked !== null) onAnswer(picked === quiz.answerIndex ? 50 : 0, quiz.options[picked]);
  };

  // Wide: the answer box takes the focus once the quiz is in (LYR-458), unless something else is being typed in.
  // Not on a phone, where the keyboard would cover the lyrics
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const wide = !!onOpenEditor;
  useEffect(() => {
    if (wide && !result && !typingSomewhere()) inputRef.current?.focus();
  }, []);

  // Once answered, the Word Editor opens where the meaning just guessed is, not on the tab used last (Skip does that)
  const openMeanings = () => {
    useWordTab.getState().set('meanings');
    onOpenEditor?.();
  };

  const keyed = Platform.OS === 'web' && !!onOpenEditor;
  const rootRef = useRef<View>(null);
  const answeredAt = useRef(0);
  const answered = !!result;
  useEffect(() => {
    if (answered) answeredAt.current = Date.now();
  }, [answered]);
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const inField = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    // Kept mounted but hidden (display none), it has no offsetParent
    const root = rootRef.current as unknown as HTMLElement | null;
    if (!root || root.offsetParent === null) return;
    // Enter on a button of the quiz reached with Tab presses that button
    if (e.key === 'Enter' && target?.closest?.('[role="button"]') && root.contains(target)) return;
    const act = (run: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      run();
    };
    if (answered) {
      if (enterGoesNext({ key: e.key, repeat: e.repeat, inField, answered, blocked: false, msSinceAnswer: Date.now() - answeredAt.current })) act(openMeanings);
      return;
    }
    if (!picking || !quiz || inField) return;
    const action = quizKeyAction(e.key, quiz.options.length);
    if (action?.type === 'pick') act(() => setPicked(action.index));
    else if (action && picked !== null && !e.repeat) act(checkPick);
  };
  useEffect(() => {
    if (!keyed || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    // Capture: the word clicked on the page keeps the focus, and Enter would press it again
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [keyed]);

  if (result) {
    const right = result.points > 0;
    // The meaning typed is the one named, not the one asked about
    const named = result.other ?? { text: sense.answer, partOfSpeech: sense.partOfSpeech };
    return (
      <View style={styles.container} ref={rootRef}>
        <View style={[styles.verdict, right ? styles.right : styles.wrong]}>
          <Text style={styles.verdictText}>
            {right ? 'Right! ' : result.given ? "Not quite. It's " : "It's "}
            <Text style={[styles.verdictText, styles.bold]}>{shownGuess({ answer: named.text, partOfSpeech: named.partOfSpeech })}</Text>
            {named.partOfSpeech ? <Text style={styles.type}>{`  ${named.partOfSpeech}`}</Text> : null}
          </Text>
        </View>
        {!right && !!result.given && <Text style={styles.struck}>{result.given}</Text>}
        <LevelTrack from={result.before} entry={current} tested={{ type: 'meaning', correct: right }} celebrate={right} />
        {!right && !!result.given && (
          <TouchableOpacity style={styles.link} onPress={() => onAnswer(100, result.given)} hitSlop={8} accessibilityRole="button" accessibilityLabel="My answer was right">
            <Text style={styles.overrideText}>My answer was right</Text>
          </TouchableOpacity>
        )}
        {onOpenEditor && (
          <TouchableOpacity style={[styles.check, styles.checkFull, styles.next]} onPress={openMeanings} accessibilityRole="button">
            <Text style={styles.checkText}>Open Word Editor</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.white} />
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const canPick = !!quiz && quiz.options.length > 1;
  return (
    <View style={styles.container} ref={rootRef}>
      <Text style={styles.prompt}>
        What does <Text style={[styles.prompt, styles.word]}>{entry.word}</Text> mean here?
      </Text>
      {picking && quiz ? (
        <>
          <View style={styles.options}>
            {quiz.options.map((option, i) => (
              <TouchableOpacity
                key={option}
                style={[styles.option, keyed && styles.optionKeyed, picked === i && styles.optionOn]}
                onPress={() => setPicked(i)}
                accessibilityRole="radio"
                accessibilityState={{ checked: picked === i }}
              >
                {keyed && <Text style={styles.optionKey}>{i + 1}</Text>}
                <Text style={[styles.optionText, keyed && styles.optionTextKeyed]}>{option}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={[styles.check, styles.checkFull, picked === null && styles.disabled]}
            disabled={picked === null}
            onPress={checkPick}
            accessibilityRole="button"
            accessibilityLabel="Check answer"
          >
            <Text style={styles.checkText}>Check</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <View style={styles.row}>
            <TextInput
              ref={inputRef}
              style={styles.input}
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={() => void checkTyped()}
              editable={!checking}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              placeholder="Type the meaning"
              placeholderTextColor={Colors.textMuted}
              accessibilityLabel="Your answer"
            />
            <TouchableOpacity
              style={[styles.check, (!typed.trim() || checking) && styles.disabled]}
              disabled={!typed.trim() || checking}
              onPress={() => void checkTyped()}
              accessibilityRole="button"
              accessibilityLabel="Check answer"
            >
              {checking ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.checkText}>Check</Text>}
            </TouchableOpacity>
          </View>
          {canPick && (
            <>
              <Text style={styles.hintLabel}>Hint: a right pick gives 50% instead of 100%</Text>
              <TouchableOpacity style={styles.pick} onPress={() => setPicking(true)} accessibilityRole="button">
                <Text style={styles.pickText}>Pick from 4</Text>
              </TouchableOpacity>
            </>
          )}
        </>
      )}
      <TouchableOpacity style={styles.link} onPress={() => onAnswer(0, '')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Show the meaning">
        <Text style={styles.linkText}>I don't remember</Text>
      </TouchableOpacity>
      {onOpenEditor && <SkipButton onPress={onOpenEditor} />}
    </View>
  );
}

/**
 * The quiz while the word is first looked up (LYR-458): the question is known already, the rest is grey
 * shapes the size of what's coming, so Skip doesn't move when it arrives
 */
export function MeaningGuessSkeleton({ word, onSkip }: { word: string; onSkip: () => void }) {
  return (
    <View style={styles.container} accessibilityLabel="Looking up the word">
      <Text style={styles.prompt}>
        What does <Text style={[styles.prompt, styles.word]}>{word}</Text> mean here?
      </Text>
      <View style={styles.row}>
        <Bone style={styles.inputBone}>
          <View style={styles.input}>
            <Text style={styles.inputSizer}>Type the meaning</Text>
          </View>
        </Bone>
        <Bone style={styles.checkBone}>
          <View style={styles.check}>
            <Text style={styles.checkText}>Check</Text>
          </View>
        </Bone>
      </View>
      {/* The hint and "I don't remember" are thin bars in the middle of their line */}
      <View>
        <Text style={[styles.hintLabel, styles.unseen]}>Hint: a right pick gives 50% instead of 100%</Text>
        <View style={[styles.lineBone, styles.hintBone]}>
          <Bone style={styles.hintBar} />
        </View>
      </View>
      <Bone style={styles.pickBone}>
        <View style={styles.pick}>
          <Text style={styles.pickText}>Pick from 4</Text>
        </View>
      </Bone>
      <View style={styles.link}>
        <Text style={[styles.linkText, styles.unseen]}>I don't remember</Text>
        <View style={styles.lineBone}>
          <Bone style={styles.linkBar} />
        </View>
      </View>
      <SkipButton onPress={onSkip} />
    </View>
  );
}

/** Opens the Word Editor without answering, which changes no score */
export function SkipButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.skip, styles.next]} onPress={onPress} accessibilityRole="button" accessibilityLabel="Skip">
      <Text style={styles.skipText}>Skip</Text>
      <Ionicons name="chevron-forward" size={16} color={Colors.text} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  next: { flexDirection: 'row', gap: 6 },
  skip: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.tile, backgroundColor: Colors.surface, paddingVertical: 11, marginTop: 4 },
  skipText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  container: { marginTop: 12, gap: 8 },
  inputBone: { flex: 1, minWidth: 0, borderRadius: Radius.tile },
  inputSizer: { fontSize: 16 },
  checkBone: { borderRadius: Radius.tile, alignSelf: 'stretch' },
  pickBone: { borderRadius: Radius.tile },
  unseen: { opacity: 0 },
  lineBone: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  // Under the hint's own top margin
  hintBone: { top: 4 },
  hintBar: { width: 230, maxWidth: '100%', height: 10, borderRadius: 5 },
  linkBar: { width: 110, height: 11, borderRadius: 6 },
  prompt: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center' },
  word: { color: Colors.text, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: Radius.tile,
    backgroundColor: Colors.background,
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  check: { backgroundColor: Colors.primary, borderRadius: Radius.tile, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  checkFull: { paddingVertical: 11 },
  checkText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.5 },
  hintLabel: { marginTop: 4, fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  pick: { borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.tile, paddingVertical: 9, alignItems: 'center' },
  pickText: { color: Colors.primaryLight, fontWeight: '700', fontSize: 14 },
  // Two to a row (2x2); a long meaning wraps inside its cell, whose row grows with it
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexBasis: '45%', flexGrow: 1, justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.tile, backgroundColor: Colors.surfaceLight, paddingVertical: 10, paddingHorizontal: 12 },
  optionOn: { borderColor: Colors.primary },
  optionText: { color: Colors.text, fontSize: 15, textAlign: 'center' },
  optionKeyed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 8 },
  optionKey: { minWidth: 20, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: Colors.background, color: Colors.textSecondary, fontSize: 12, textAlign: 'center' },
  optionTextKeyed: { flexShrink: 1, minWidth: 0, textAlign: 'left' },
  link: { alignSelf: 'center', paddingVertical: 4 },
  linkText: { color: Colors.textSecondary, fontSize: 13, textDecorationLine: 'underline' },
  overrideText: { color: Colors.primaryLight, fontSize: 13, textDecorationLine: 'underline' },
  verdict: { borderWidth: 1, borderRadius: Radius.tile, padding: 11 },
  right: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.12)' },
  wrong: { borderColor: Colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.12)' },
  verdictText: { fontSize: 15, color: Colors.text, textAlign: 'center' },
  bold: { fontWeight: '700' },
  type: { fontSize: 12, color: Colors.textSecondary },
  struck: { textAlign: 'center', color: Colors.textMuted, textDecorationLine: 'line-through', fontSize: 14 },
});
