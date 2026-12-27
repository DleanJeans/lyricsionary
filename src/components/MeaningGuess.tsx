import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, TextInput as RNTextInput, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { captureFlight, Fly, FLIGHT_MS, Morph, Struck } from './GuessFlight';
import { SheetFold } from './SheetFold';
import { Text, TextInput } from './Text';
import { Colors, Radius } from '../constants/theme';
import Bone from './Bone';
import Collapse from './Collapse';
import { useStore } from '../store/useStore';
import { useWordTab } from '../store/useWordTab';
import type { WordEntry } from '../types';
import type { GuessResult, OtherMeaning } from '../hooks/useMeaningGuess';
import { guessMatches, matchedMeaning, meaningPrefill, shownGuess, type GuessSense } from '../utils/meaningGuess';
import { enterGoesNext, quizKeyAction } from '../utils/quizKeys';
import { buildMeaningQuiz } from '../utils/wordQuiz';
import { useGuessSynonyms } from '../hooks/useGuessSynonyms';
import { normalizePartOfSpeech } from '../utils/partOfSpeech';
import { getWiktionaryDefinitions } from '../utils/wiktionary';
import { useCountAhead } from './LevelStep';
import { LevelTrack } from './WordQuiz';
import { WordSkillBars } from './WordSkills';
import { clearAutoSaved, ignoreAndDropAutoSaved } from '../utils/autoSavedWord';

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
  /** Phone (LYR-537): Skip leaves the quiz and opens the Word Editor */
  onSkip?: () => void;
  /** The language the word is ignored in */
  ignoreLanguage: string;
  /** A skill was set from under the quiz */
  onSetSkills?: () => void;
}

/** The longest Check waits for synonyms still being read */
const SYNONYM_WAIT_MS = 5000;

function typingSomewhere() {
  if (Platform.OS !== 'web') return !!RNTextInput.State.currentlyFocusedInput();
  const at = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);
  return !!at && (at.tagName === 'INPUT' || at.tagName === 'TEXTAREA' || at.isContentEditable);
}

// Time for a blur to reach its view
const BLUR_MS = 50;
const RIGHT_TINT = 'rgba(0, 184, 148, 0.12)';
const WRONG_TINT = 'rgba(255, 107, 107, 0.12)';
// The result's own words, once the flying ones are on their way
const fadeAfter = FadeIn.duration(FLIGHT_MS).delay(FLIGHT_MS / 3);

/**
 * "What does X mean here?" on a new word's card (LYR-335): typing it fills Meaning, Pick from 4 fills
 * 50%, and the meaning shows only once answered
 */
export default function MeaningGuess({ entry, sense, songId, excludeWords, result, onAnswer, onOpenEditor, onSkip, ignoreLanguage, onSetSkills }: Props) {
  useCountAhead(entry.language);
  // French starts with the word itself (LYR-503)
  const [typed, setTyped] = useState(() => meaningPrefill(entry));
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  // Built once, so the options don't reshuffle
  const buildQuiz = () => buildMeaningQuiz({ entry, ...sense, songId: songId ?? '', excludeWords }, useStore.getState().words);
  const [quiz, setQuiz] = useState(() => buildQuiz());
  const pickingRef = useRef(picking);
  pickingRef.current = picking;
  // The synonyms of the word's meanings are right too (LYR-557, LYR-568), looked up while the question shows
  const findSynonym = useGuessSynonyms(entry, sense, (isSynonym) => {
    // A synonym is never a wrong choice, but options already in sight stay put
    if (!pickingRef.current && quiz?.options.some((option, i) => i !== quiz.answerIndex && isSynonym(option))) setQuiz(buildQuiz());
  });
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
      other = find(saved);
      if (!other) {
        // What Wiktionary lists for the word is right too
        const listed = find((await getWiktionaryDefinitions(entry.word, entry.language ?? '').catch(() => null)) ?? []);
        // And so is a synonym, after a short wait for ones not read yet: of the meaning asked about, which stays the
        // one shown, or of another of the word's, shown instead
        const synonym = await findSynonym(typed, listed ? 0 : SYNONYM_WAIT_MS);
        right = !!synonym;
        if (!synonym || synonym.of) other = listed ?? (synonym?.of && { text: synonym.of.text, partOfSpeech: normalizePartOfSpeech(synonym.of.partOfSpeech) });
      }
      right ||= !!other;
    }
    setChecking(false);
    await captureAnswer(boxRef.current, typedRef.current);
    // The answer shows with the whole card in sight. The blur has to reach the input before the result takes its place:
    // Android dropped it for an input already gone, and was left with its keyboard up
    Keyboard.dismiss();
    if (Platform.OS !== 'web') await new Promise((resolve) => setTimeout(resolve, BLUR_MS));
    busy.current = false;
    onAnswer(right ? 100 : 0, typed.trim(), other);
  };

  // Where the question's pieces are, for the result's to glide from (LYR-537)
  const boxRef = useRef<View>(null);
  const typedRef = useRef<View>(null);
  const checkRef = useRef<View>(null);
  const optionRefs = useRef<(View | null)[]>([]);
  const meaningRef = useRef<View>(null);
  const barRef = useRef<View>(null);
  const totalRef = useRef<View>(null);
  const totalBarRef = useRef<View>(null);
  const captureAnswer = (box: View | null, word: View | null) =>
    captureFlight(rootRef.current, { box, word, button: checkRef.current, meaning: meaningRef.current, bar: barRef.current, total: totalRef.current, totalBar: totalBarRef.current });

  const checkPick = async () => {
    if (!quiz || picked === null || busy.current) return;
    busy.current = true;
    await captureAnswer(optionRefs.current[picked], optionRefs.current[picked]);
    busy.current = false;
    onAnswer(picked === quiz.answerIndex ? 50 : 0, quiz.options[picked]);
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
    else if (action && picked !== null && !e.repeat) act(() => void checkPick());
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
    const isNamed = !!result.given && guessMatches(result.given, [named.text]);
    // Right with another word, e.g. a synonym: the box says what was typed, and the meaning goes below it (LYR-570)
    const typedShown = right && !!result.given && !isNamed;
    return (
      <View style={styles.container} ref={rootRef}>
        {/* The question's pieces move into the result's (LYR-537) */}
        <View>
        <Morph
          piece="box"
          color={right ? RIGHT_TINT : WRONG_TINT}
          border={right ? Colors.success : Colors.danger}
          fromColor={Colors.background}
          fromBorder={Colors.primary}
          style={StyleSheet.absoluteFill}
        >
          {null}
        </Morph>
        <View style={styles.verdict}>
          <Animated.View entering={fadeAfter}>
            <Text style={styles.verdictText}>{right ? 'Right!' : result.given ? "Not quite. It's" : "It's"}</Text>
          </Animated.View>
          {/* The typed word itself moves in here when it is right */}
          <Animated.View entering={isNamed || typedShown ? undefined : fadeAfter} style={styles.named}>
            <Fly piece={isNamed || typedShown ? 'word' : undefined}>
              <Text style={[styles.verdictText, styles.bold]}>{typedShown ? result.given : shownGuess({ answer: named.text, partOfSpeech: named.partOfSpeech })}</Text>
            </Fly>
          </Animated.View>
          {named.partOfSpeech ? (
            <Animated.View entering={fadeAfter}>
              <Text style={styles.type}>{named.partOfSpeech}</Text>
            </Animated.View>
          ) : null}
        </View>
        </View>
        {!right && !!result.given && <Struck style={styles.struck}>{result.given}</Struck>}
        {typedShown && (
          <Animated.View entering={fadeAfter} style={styles.given}>
            <Text style={styles.struck}>{shownGuess({ answer: named.text, partOfSpeech: named.partOfSpeech })}</Text>
          </Animated.View>
        )}
        <LevelTrack from={result.before} entry={current} tested={{ type: 'meaning', correct: right }} celebrate={right} flight />
        {!right && !!result.given && (
          <Animated.View entering={fadeAfter}>
            <TouchableOpacity style={styles.link} onPress={() => onAnswer(100, result.given)} hitSlop={8} accessibilityRole="button" accessibilityLabel="My answer was right">
              <Text style={styles.overrideText}>My answer was right</Text>
            </TouchableOpacity>
          </Animated.View>
        )}
        {onOpenEditor && (
          <Morph piece="button" color={Colors.primary} fromColor={Colors.primary} label="Check">
            <TouchableOpacity style={[styles.checkFull, styles.lookUp]} onPress={openMeanings} accessibilityRole="button">
              <Text style={styles.checkText}>Look up</Text>
              <Ionicons name="chevron-forward" size={16} color={Colors.white} />
            </TouchableOpacity>
          </Morph>
        )}
      </View>
    );
  }

  const canPick = !!quiz && quiz.options.length > 1;
  const skipQuiz = onOpenEditor ?? onSkip;
  // Pick from 4 and Skip make way once an answer is typed (LYR-537); a word filled in for you isn't one
  const answering = !!typed.trim() && typed !== meaningPrefill(entry);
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
                ref={(node) => { optionRefs.current[i] = node; }}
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
            ref={checkRef}
            style={[styles.check, styles.checkFull, picked === null && styles.disabled]}
            disabled={picked === null}
            onPress={() => void checkPick()}
            accessibilityRole="button"
            accessibilityLabel="Check answer"
          >
            <Text style={styles.checkText}>Check</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <View style={styles.row}>
            <View ref={boxRef} collapsable={false} style={styles.inputBox}>
              {/* Unseen, to know where the typed word is */}
              <View style={styles.typedPlace} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View ref={typedRef} collapsable={false}>
                  <Text style={styles.typedText} numberOfLines={1}>{typed}</Text>
                </View>
              </View>
              <TextInput
                ref={inputRef}
                style={styles.input}
                value={typed}
                onChangeText={setTyped}
                onSubmitEditing={() => void checkTyped()}
                // iPhone: Delete cleared the whole filled-in word (LYR-537), as if it were all selected, so focusing
                // puts the cursor at its end
                onFocus={Platform.OS === 'ios' ? () => {
                  if (typed === meaningPrefill(entry)) inputRef.current?.setSelection(typed.length, typed.length);
                } : undefined}
                editable={!checking}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                placeholder="Type the meaning"
                placeholderTextColor={Colors.textMuted}
                accessibilityLabel="Your answer"
              />
              {!checking && !!typed && (
                <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)}>
                  <TouchableOpacity
                    style={styles.inputButton}
                    onPress={() => {
                      setTyped('');
                      inputRef.current?.focus();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Clear"
                  >
                    <Ionicons name="close-circle" size={20} color={Colors.textMuted} />
                  </TouchableOpacity>
                </Animated.View>
              )}
            </View>
            <TouchableOpacity
              ref={checkRef}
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
            <Collapse open={!answering}>
              <View style={styles.row}>
                <TouchableOpacity style={[styles.pick, styles.beside]} onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Pick from 4, a right pick gives 50% instead of 100%">
                  <PickLabel />
                </TouchableOpacity>
                {skipQuiz && <SkipButton onPress={skipQuiz} short />}
              </View>
            </Collapse>
          )}
        </>
      )}
      {/* Beside Pick from 4 while that shows (LYR-537) */}
      {skipQuiz && (picking || !canPick) && (
        <Collapse open={picking || !answering}>
          <SkipButton onPress={skipQuiz} />
        </Collapse>
      )}
      {/* What the result has no place for fades out */}
      <Animated.View exiting={FadeOut.duration(150)}>
        {/* With the keyboard up, the sheet shows down to here */}
        <SheetFold />
        <KnownWord entry={current} ignoreLanguage={ignoreLanguage} wide={!!onOpenEditor} onSetSkills={onSetSkills} meaningRef={meaningRef} barRef={barRef} totalRef={totalRef} totalBarRef={totalBarRef} />
      </Animated.View>
    </View>
  );
}

/** Under the unanswered quiz, for a word that's already known: its skills to set, and Ignore (LYR-508) */
function KnownWord({ entry, ignoreLanguage, wide, onSetSkills, meaningRef, barRef, totalRef, totalBarRef }: { entry: WordEntry; ignoreLanguage: string; wide: boolean; onSetSkills?: () => void; meaningRef: React.RefObject<View | null>; barRef: React.RefObject<View | null>; totalRef: React.RefObject<View | null>; totalBarRef: React.RefObject<View | null> }) {
  const setWordSkill = useStore((s) => s.setWordSkill);
  const setAllWordSkills = useStore((s) => s.setAllWordSkills);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const deleteWord = useStore((s) => s.deleteWord);
  // As the Ignore beside it does: the phone's card unsaves the word, the wide panel only one the tap saved
  const ignore = () => {
    if (wide) {
      void ignoreAndDropAutoSaved(entry.word, ignoreLanguage, entry, () => toggleIgnoredWord(entry.word, ignoreLanguage), deleteWord);
      return;
    }
    void toggleIgnoredWord(entry.word, ignoreLanguage);
    void deleteWord(entry.id);
    clearAutoSaved();
  };
  return (
    <View style={styles.known}>
      <WordSkillBars
        entry={entry}
        meaningRef={meaningRef}
        barRef={barRef}
        totalRef={totalRef}
        totalBarRef={totalBarRef}
        onSetSkill={(skill, value, meaning) => {
          onSetSkills?.();
          return setWordSkill(entry.id, skill, value, meaning);
        }}
        onSetAll={(value) => {
          onSetSkills?.();
          return setAllWordSkills(entry.id, value);
        }}
      />
      <TouchableOpacity style={styles.ignore} onPress={ignore} accessibilityRole="button" accessibilityLabel="Ignore this word">
        <Ionicons name="eye-off-outline" size={18} color={Colors.textSecondary} />
        <Text style={styles.ignoreText}>Ignore</Text>
      </TouchableOpacity>
    </View>
  );
}

/** What Pick from 4 fills, in place of what typing would (LYR-335) */
function PickLabel() {
  return (
    <>
      <Text style={styles.pickText}>Pick from 4</Text>
      <Text style={styles.pickWorth}>
        <Text style={styles.pickWas}>100%</Text> +50%
      </Text>
    </>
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
          <View style={[styles.input, styles.inputEdge]}>
            <Text style={styles.inputSizer}>Type the meaning</Text>
          </View>
        </Bone>
        <Bone style={styles.checkBone}>
          <View style={styles.check}>
            <Text style={styles.checkText}>Check</Text>
          </View>
        </Bone>
      </View>
      <View style={styles.row}>
        <Bone style={[styles.pickBone, styles.beside]}>
          <View style={styles.pick}>
            <PickLabel />
          </View>
        </Bone>
        <SkipButton onPress={onSkip} short />
      </View>
    </View>
  );
}

/** Leaves the quiz without answering, which changes no score, and opens the Word Editor */
export function SkipButton({ onPress, short }: {
  onPress: () => void;
  /** Only as wide as its word, beside a longer button */
  short?: boolean;
}) {
  return (
    <TouchableOpacity style={[styles.skip, styles.next, short && styles.skipShort]} onPress={onPress} accessibilityRole="button" accessibilityLabel="Skip">
      <Text style={styles.skipText}>Skip</Text>
      <Ionicons name="chevron-forward" size={16} color={Colors.text} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  known: { marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border, gap: 10 },
  ignore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 4, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  ignoreText: { color: Colors.textSecondary, fontSize: 15, fontWeight: '600' },
  next: { flexDirection: 'row', gap: 6 },
  skip: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.tile, backgroundColor: Colors.surface, paddingVertical: 11, marginTop: 4 },
  skipShort: { marginTop: 0, paddingHorizontal: 16 },
  beside: { flex: 1, minWidth: 0 },
  skipText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  container: { marginTop: 12, gap: 8 },
  result: { gap: 8 },
  inputBone: { flex: 1, minWidth: 0, borderRadius: Radius.tile },
  inputSizer: { fontSize: 16 },
  checkBone: { borderRadius: Radius.tile, alignSelf: 'stretch' },
  pickBone: { borderRadius: Radius.tile },
  prompt: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center' },
  word: { color: Colors.text, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  inputBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: Radius.tile,
    backgroundColor: Colors.background,
  },
  // Inside the box, its button on the right
  inputButton: { paddingHorizontal: 8, paddingVertical: 8 },
  inputEdge: { borderWidth: 1, borderColor: 'transparent' },
  input: {
    flex: 1,
    minWidth: 0,
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  check: { backgroundColor: Colors.primary, borderRadius: Radius.tile, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  checkFull: { paddingVertical: 11 },
  checkText: { color: Colors.white, fontWeight: '600', fontSize: 14 },
  disabled: { opacity: 0.5 },
  pick: { borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.tile, paddingVertical: 9, paddingHorizontal: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', columnGap: 10 },
  pickText: { color: Colors.primaryLight, fontWeight: '700', fontSize: 14 },
  pickWorth: { color: Colors.primaryLight, fontWeight: '700', fontSize: 13 },
  pickWas: { color: Colors.textMuted, fontWeight: '400', fontSize: 13, textDecorationLine: 'line-through' },
  // Two to a row (2x2); a long meaning wraps inside its cell, whose row grows with it
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexBasis: '45%', flexGrow: 1, justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.tile, backgroundColor: Colors.surfaceLight, paddingVertical: 10, paddingHorizontal: 12 },
  optionOn: { borderColor: Colors.primary },
  optionText: { color: Colors.text, fontSize: 15, textAlign: 'center' },
  optionKeyed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 8 },
  optionKey: { minWidth: 20, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: Colors.background, color: Colors.textSecondary, fontSize: 12, textAlign: 'center' },
  optionTextKeyed: { flexShrink: 1, minWidth: 0, textAlign: 'left' },
  link: { alignSelf: 'center', paddingVertical: 4 },
  overrideText: { color: Colors.primaryLight, fontSize: 13, textDecorationLine: 'underline' },
  // Its words in a row, so the meaning's can move in on its own; the box is drawn behind
  verdict: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', columnGap: 4, borderWidth: 1, borderColor: 'transparent', padding: 11 },
  named: { flexShrink: 1 },
  given: { alignSelf: 'center' },
  lookUp: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  typedPlace: { position: 'absolute', left: 12, top: 0, bottom: 0, justifyContent: 'center', opacity: 0 },
  typedText: { fontSize: 16 },
  verdictText: { fontSize: 15, color: Colors.text, textAlign: 'center' },
  bold: { fontWeight: '700' },
  type: { fontSize: 12, color: Colors.textSecondary },
  struck: { textAlign: 'center', color: Colors.textMuted, fontSize: 14 },
});
