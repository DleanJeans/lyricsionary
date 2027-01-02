import { usePerfRender } from '../utils/perfLog';
import { Ionicons } from '@expo/vector-icons';
import type { Rect } from '../utils/dropdownPlace';
import React, { ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import BusyTouchable from './BusyTouchable';
import { stepChange } from '../utils/stepChange';
import { CoveredByStage, FULL_ICONS, SkillStage, TrackConfetti, useTrackCelebration } from './Celebration';
import { stageMeaning } from '../utils/celebration';
import Reveal, { REVEAL, REVEAL_MS, RevealInstant } from './Reveal';
import Animated, { Easing, FadeIn, LinearTransition, SharedValue, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { formatIpa } from '../utils/ipaDisplay';
import { type SpeechMode } from '../services/speechRecognition';
import { SpeakWordBox, useSpeakWord } from './SpeakWord';
import { Colors, getMasteryLevelColor, Radius, Opacity } from '../constants/theme';
import { logSavedAnswer, useStore } from '../store/useStore';
import { AnswerDetails, MASTERY_LEVELS, MasteryLevel, WordEntry } from '../types';
import { useAnswerTimer } from '../hooks/useAnswerTimer';
import { answerUndone, pointsEarned } from '../utils/earnedPoints';
import { LevelStepRow, useCountAhead } from './LevelStep';
import { BelowMark } from './MoreBelowScroll';
import FirstTryBonus from './FirstTryBonus';
import QuickBonusBar, { type QuickBonus } from './QuickBonusBar';
import { bonusLabel, bonusSkips } from '../utils/quickBonus';
import { easyLimit, hasFirstTryBonus } from '../utils/skills';
import { lineBoostGains, lineBoostIds, quizTypeId, type LineBoostGain } from '../utils/reviewQuiz';
import { definitionInLine, LINE_BOOST_TYPES, meaningKeys, sensePoints, SKILL_ICONS, SKILL_NAMES, SKILL_SETTINGS, SKILLS, skillScores, skillType, wordScore, type Skill } from '../utils/skills';
import { unlogReviewAnswer } from '../utils/reviewLog';
import { answerPoints, typedAnswerBox, accentPoints, isCoolingDown, isTypedQuiz, Quiz, QuizKind, quizKindFor, answerChanges, answerQuickNote } from '../utils/wordQuiz';
import { givenWordMeaning } from '../utils/meaningDisplay';
import { missedHyphen } from '../utils/hyphens';
import { slipDiff } from '../utils/letterDiff';
import TypedDiff from './TypedDiff';
import { wordMeanings } from '../utils/wordMeanings';
import { answerOptionIpa, pickResultOptions, type PickResultOption } from '../utils/pickResult';
import { heldOptionWord } from '../utils/heldOption';
import { mustCapitalize } from '../languages/german/nouns';
import { Text, TextInput } from './Text';
import { Fly } from './GuessFlight';
import { openWordDetails } from '../navigation/embeddedLookup';
import { refreshedOption } from '../utils/quizOptionRefresh';
import { getFlagForLanguage, isSameLanguage } from '../constants/languages';
import AccentKeys, { useInputCursor } from './AccentKeys';
import { closeQuizKeyboard, quizKeyboardType } from '../utils/quizKeyboard';
import DueLabel from './DueLabel';
import PronunciationAudio from './PronunciationAudio';
import { replayListening } from '../hooks/useReplayKeys';
import { WordFacts } from './WordStanding';
import { useWiktionaryPronunciation } from '../hooks/useWiktionaryPronunciation';
import { answerReachedWord, flushPendingQuizSaves, hasAnswerAt, pendingQuizSaves } from '../utils/pendingQuizSaves';
import { gradientStyle } from '../utils/gradientStyle';
import { SCORE_GRADIENT } from '../utils/scoreColor';
import { quizKeyAction } from '../utils/quizKeys';
import RollingText from './RollingText';
import { useFilling } from './SkillFill';

interface WordQuizProps {
  /** Tells the host the word as shown now: what the answer will save before it's saved, then the saved word, and the old one on Undo */
  /** `mid`, once answered: the word with the answer but not its quick bonus (LYR-635) */
  onShownEntry?: (entry: WordEntry, quick?: string, mid?: WordEntry) => void;
  /** Leaves out the points that moved under the answer, when the screen shows them elsewhere (the Review's skills strip) */
  hideLevelTrack?: boolean;
  /** Leaves out the songs and Top #n pills under the answer, when renderAnswered shows them (Review's word card, LYR-163) */
  hideFacts?: boolean;
  entry: WordEntry;
  kind: QuizKind;
  prompt: ReactNode;
  /** The lyric line the word is asked from: a right Fill in the blank gives its other saved words a little Meaning */
  boostLine?: string;
  /** The meaning asked about: on a word with several, the answer counts toward that one's Meaning (LYR-80) */
  meaning?: string;
  /** A small report-flag button beside the language flag, e.g. to say the line is in another language */
  onReportLanguage?: (from: Rect) => void;
  /** Builds the options once, when the quiz first shows, so saving the answer doesn't reshuffle them */
  build: () => Quiz | null;
  /** Hides a quiz not answered yet, e.g. once the line's translation has been seen */
  hidden?: boolean;
  /** Answered before since the song opened, so it isn't asked when it next shows */
  alreadyAnswered?: boolean;
  onAnswered?: (correct: boolean, partial?: 'close' | 'hinted', details?: AnswerDetails) => void;
  /** A listening quiz's recording hasn't finished playing yet, so the answer's time doesn't start */
  awaitsAudio?: boolean;
  isWide?: boolean;
  /** Asked again for practice, e.g. a review's missed word: always shown, and the answer isn't saved */
  practice?: boolean;
  /** Asked whatever the word's level or when it was last quizzed, but the answer is still saved, e.g. a quiz type tried from Review */
  force?: boolean;
  /** Asked without the translation to go by, so a picked answer is worth 2 */
  noHint?: boolean;
  /** Switched from a typed quiz by its Hint: a right answer leaves the quiz type's tick as it is (a hint would otherwise take a tick away) */
  switchedHint?: boolean;
  /** Hints taken: each halves what a right answer is worth, down to half a point, and it can't level the word up */
  hints?: number;
  /** What a hinted right answer keeps on its quiz type, e.g. 25 less 5 a hint in a speaking gap quiz (LYR-201); else nothing */
  hintPoints?: number;
  /**
   * Draws the actions under an unanswered typed or spoken quiz in place of its "I don't remember" link, e.g.
   * Review's box of speaking actions (LYR-201); giveUp shows the answer as a miss
   */
  renderGiveUp?: (giveUp: () => void) => ReactNode;
  /** Said without the recording to hear, so worth 4 points instead of 3 */
  noAudio?: boolean;
  /** Told whether the quiz is showing and not answered yet, e.g. to hide what would give the answer away */
  onPendingChange?: (pending: boolean) => void;
  /** Shows when the word's next quiz counts at the end of the result row, e.g. "Next quiz in 4 hours" */
  showDue?: boolean;
  /** Told whether the quiz shows its result, e.g. so the word card doesn't show the next quiz time twice */
  onAnsweredChange?: (answered: boolean) => void;
  /** Typed instead of picked whatever the word's level, e.g. spelling a word from its IPA */
  typed?: boolean;
  /** Asked as a set quiz type (Review), so typed or picked comes from `typed`, not the word's level */
  fixedType?: boolean;
  /** Asked from the meaning alone, with no line (Type the word, Pick the word) */
  wordOnly?: boolean;
  /** Said out loud instead of picked: the speech recognizer listens and what it hears is checked like a typed answer */
  spoken?: boolean;
  /** How the word is said, once known (the switch button below the quiz words itself by it) */
  onSpeechMode?: (mode: SpeechMode) => void;
  /** The IPA was shown as a hint, so a typed or spoken answer is worth a point like a picked one */
  ipaShown?: boolean;
  /** Shows the word's recordings once answered; off where they already show, e.g. in a listening quiz */
  audio?: boolean;
  /** Called before a word in the songs-and-sentences list opens its page, e.g. to close the dialog the quiz is in */
  onLookUpWord?: (reason?: 'lookup' | 'song') => void;
  /** Runs a hold-to-look-up of an option, or holds it back, e.g. while Bonus Speaking hides the IPA (LYR-576) */
  guardOpen?: (open: () => void) => void;
  /**
   * Once answered, shows a one-line verdict in place of the prompt, answer and result, then what this
   * returns (e.g. the word and line cards), then the songs-and-sentences pill and the level track
   */
  renderAnswered?: (current: WordEntry, correct: boolean, verdict: AnsweredVerdict) => AnsweredParts;
  /**
   * With renderAnswered: a pick quiz's options stay where they are through the answer (LYR-163), between
   * the answer's top and bottom parts, each growing to show its meaning and IPA instead of a grid popping in
   */
  keepOptions?: boolean;
  /** Said on the verdict of a wrong answer, e.g. "Again at the end" when a review asks it once more */
  missedNote?: string;
  /** Asked from the word's recording, to tell Hear the word from the others in its history */
  listenQuiz?: boolean;
  /**
   * Where the quiz keeps its state for the question at `restoreKey`, so a remount (e.g. its dialog hidden
   * while a Look Up page is open) brings back the same question and its answer instead of a new one
   */
  restoreRef?: React.MutableRefObject<{ key: string; state: any } | null>;
  restoreKey?: string;
  /** Called when the answer's kept state changes (answered, saved, undone), e.g. for a review to remember it across a reload */
  onRestoreChange?: () => void;
  /**
   * For a pick quiz, hands the Check button's state to the host to draw at the bottom of its screen
   * (null when there's no pick to check). Without it the quiz draws Check under its options.
   */
  onPickCheck?: (pick: PickCheck | null) => void;
  /** Review: count down the time a quick answer has to skip ahead (LYR-406). A pick's goes to onPickCheck. A Speaking quiz says what its first try is worth instead (LYR-603) */
  quickBonus?: boolean;
  /** The word was in an earlier quiz's line this review: no Quick Bonus (a Speaking quiz's First try bonus stays) */
  seenBefore?: boolean;
  /** Drawn at the bottom of an unanswered quiz, right above "I don't remember", e.g. Review's hint section */
  aboveGiveUp?: ReactNode;
  /** Drawn right under a spoken quiz's mic or Dictation box, e.g. Say the word's IPA and recordings (LYR-201) */
  belowSpeak?: ReactNode;
  /** Once answered, the answer's kept option leaves out the word's IPA, e.g. until it's said for Speaking (LYR-205) */
  hideAnswerIpa?: boolean;
  /** The word's IPA as its card shows it, for the answer's kept option when the word was saved without one (LYR-410) */
  answerIpa?: string;
}

/** What renderAnswered draws: above the options (the word card) and below them (e.g. the line card) */
export interface AnsweredParts {
  top: ReactNode;
  bottom?: ReactNode;
}

/** How a kept option grows into its meaning and IPA once answered, and how those fade in as it does (LYR-163) */
const GROW_MS = 300;
const grow = () => LinearTransition.duration(GROW_MS).easing(Easing.out(Easing.cubic));
const growIn = () => FadeIn.duration(GROW_MS).delay(GROW_MS / 2);
const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

/** What renderAnswered needs to show the verdict inside its own word card, so the word shows once */
export interface AnsweredVerdict {
  /** What was picked, typed or said, when it isn't the answer as it stands: struck through in front of it */
  given?: string;
  /** What the wrong word given means, when it's a saved word */
  givenMeaning?: string;
  /** Which part of the card the pick was for: the word (picked, typed or said) or its meaning */
  part: 'word' | 'meaning';
  /** Don't count, or what's left once it's tapped, e.g. "Not counted" or "Again at the end" */
  side: ReactNode;
  /** Right but for its accents: shown yellow, and worth half the points */
  close?: boolean;
  /** What was typed (not said), when it isn't the word exactly: lined up with it letter by letter */
  typed?: string;
  /** A pick quiz's options as they were shown, the answer and a wrong pick marked (pickResult.ts) */
  options?: PickResultOption[];
}

/**
 * Resolves once the answer has been drawn. Saving it updates every screen showing saved words, which
 * takes a while with a big library, so the pick shows first instead of after that.
 */
/**
 * When an answer is saved if the quiz is still open: saving redraws every screen showing saved words,
 * which froze a phone for about a second, so it happens when the quiz is left (right after Next has drawn
 * the next quiz) and only falls back to this when the answered quiz stays open
 */
const SAVE_AFTER_MS = 20000;

// Answers not saved yet, so Look up, the app going to the background and a reload save them first
export { flushPendingQuizSaves };
AppState.addEventListener('change', (state) => {
  if (state !== 'active') flushPendingQuizSaves();
});

/** A pick quiz's Check button: an option tapped only selects it, Check answers with it */
export interface PickCheck {
  selected: number | null;
  checking: boolean;
  check: () => void;
  /** The countdown to draw above Check (LYR-406) */
  bonus?: QuickBonus;
}

/**
 * Full-width Check for a pick quiz; the spinner shows at once, as the result can take a moment while other quizzes build.
 * It shows once an option is selected (LYR-406), holding its place until then so nothing moves under the finger.
 */
export function PickCheckButton({ pick, style }: { pick: PickCheck; style?: any }) {
  const off = pick.selected === null;
  return (
    <TouchableOpacity
      style={[styles.pickCheck, pick.checking && styles.pickCheckBusy, style, off && styles.pickCheckHidden]}
      onPress={pick.check}
      disabled={off || pick.checking}
      accessibilityRole="button"
      accessibilityLabel={pick.checking ? 'Checking the answer' : 'Check answer'}
      accessibilityState={{ disabled: off, busy: pick.checking }}
      accessibilityElementsHidden={off}
      importantForAccessibility={off ? 'no-hide-descendants' : 'auto'}
      aria-hidden={off}
    >
      {pick.checking ? <ActivityIndicator size="small" color={Colors.white} /> : <Ionicons name="checkmark" size={18} color={Colors.white} />}
      <Text style={styles.checkButtonText}>{pick.checking ? 'Checking…' : 'Check'}</Text>
    </TouchableOpacity>
  );
}

const afterPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

/** Between an unanswered quiz's parts, which what's drawn above "I don't remember" closes up while hidden (LYR-427) */
export const QUIZ_GAP = 8;

/** A few options to pick from in the Learn word card. Remount it (key) for another word or line. */
export default function WordQuiz({ entry, kind, prompt, boostLine, meaning, onReportLanguage, build, hidden = false, alreadyAnswered = false, onAnswered, isWide, practice = false, force = false, noHint = false, switchedHint = false, noAudio = false, hints = 0, hintPoints = 0, renderGiveUp, onPendingChange, showDue = false, onAnsweredChange, typed: typedProp = false, fixedType = false, wordOnly = false, spoken = false, onSpeechMode, ipaShown = false, audio: showAudio = true, onLookUpWord, guardOpen, renderAnswered, missedNote, listenQuiz = false, restoreRef, restoreKey, onRestoreChange, onPickCheck, aboveGiveUp, belowSpeak, hideAnswerIpa = false, answerIpa, hideLevelTrack = false, onShownEntry, keepOptions = false, hideFacts = false, awaitsAudio = false, quickBonus = false, seenBefore = false }: WordQuizProps) {
  useCountAhead(entry.language, !practice);
  usePerfRender('WordQuiz');
  const saved = restoreRef?.current && restoreRef.current.key === restoreKey ? restoreRef.current.state : null;
  const recordQuizAnswer = useStore((s) => s.recordQuizAnswer);
  // The meaning the answer counts for on a word with several: the one asked, else the one its line uses
  const askedMeaning = meaning ?? (boostLine ? definitionInLine(entry.contexts, boostLine) : undefined);
  const updateWordEntry = useStore((s) => s.updateWordEntry);
  const recordActivity = useStore((s) => s.recordActivity);
  // Asked only when the quiz is for the word's level, decided once so moving up a level keeps the
  // answer on screen. A word quizzed in the last few hours isn't asked again, e.g. when the chorus
  // repeats it.
  const [quiz] = useState(() =>
    saved ? saved.quiz :
    practice || force ? build() :
    alreadyAnswered || quizKindFor(entry.masteryLevel) !== kind || isCoolingDown(entry.quiz, Date.now()) ? null : build()
  );
  // The word before the answer, where the level track starts
  const [unanswered] = useState(saved ? saved.unanswered : entry);
  // Came back to an answered quiz (Back from Look up): its pieces are shown at once, not popped in again
  const [restored] = useState(!!saved);
  // How long the answer took to start (LYR-279); a quiz brought back isn't timed
  const timer = useAnswerTimer({ waiting: awaitsAudio || hidden, resumed: restored });
  // The answer's hints and time, kept so an answer saved after a reload has them too
  const details = useRef<AnswerDetails | undefined>(saved?.details);
  // Said wrong once: the First try bonus is used up (LYR-603)
  const [missedTry, setMissedTry] = useState<boolean>(saved?.missedTry ?? false);
  const answerDetails = (): AnswerDetails => {
    const seconds = timer.seconds();
    return (details.current = { at: Date.now(), ...(hints > 0 ? { hints } : {}), ...(seconds !== undefined ? { seconds } : {}), ...(spoken && !missedTry ? { firstTry: true } : {}), ...(seenBefore ? { noQuickBonus: true } : {}) });
  };
  const [chosen, setChosen] = useState<number | null>(saved ? saved.chosen : null);
  // The option selected, answered with only on Check
  const [selected, setSelected] = useState<number | null>(null);
  // Check was tapped: its spinner shows while the result screen is being made
  const [tapped, setTapped] = useState<number | null>(null);
  const [before, setBefore] = useState<WordEntry | null>(saved ? saved.before : null);
  // The word as the answer will leave it, shown right away since saving can take a few seconds
  const [predicted, setPredicted] = useState<WordEntry | null>(saved ? saved.predicted : null);
  const [undone, setUndone] = useState(saved ? saved.undone : false);
  // Said when being quick skipped a skill ahead (LYR-285)
  const [quick, setQuick] = useState<string | undefined>(saved?.quick);
  const [mid, setMid] = useState<WordEntry>();
  // The line's other saved words a right Fill in the blank gives Meaning points to, shown under the result
  const [gains, setGains] = useState<LineBoostGain[]>(saved?.gains ?? []);
  // Options held and looked up (index -> the saved word's id), so an edit there (e.g. lowercase) shows in the choices at once
  const [lookedUp, setLookedUp] = useState<Record<number, string | null>>(saved?.lookedUp ?? {});
  // A Recalled word is typed instead of picked
  const [typed] = useState(() => spoken || typedProp || (!fixedType && isTypedQuiz(entry.masteryLevel, kind)));
  const [typedText, setTypedText] = useState(saved ? saved.typedText : '');
  // What's in the box right now, read by Check: a handler from the render before the last letter would
  // still hold the shorter text and mark a right answer wrong (LYR-1)
  const typedBox = useRef(typedAnswerBox(saved ? saved.typedText : '', !!saved?.typedResult));
  const changeTyped = (text: string) => {
    const length = typedBox.current.text.length;
    if (!typedBox.current.change(text)) return;
    // Writing stops the clock, deleting doesn't (LYR-406)
    if (text.trim() && text.length >= length) timer.wrote();
    setTypedText(text);
  };
  // The answer box, for the special letter keys to type at its cursor
  const typedInputRef = useRef<any>(null);
  const { cursor, onSelectionChange } = useInputCursor();
  const [typedResult, setTypedResult] = useState<'right' | 'accents' | 'capital' | 'wrong' | null>(saved ? saved.typedResult : null);
  // Saying the word: the mic, Dictation in a browser without a recognizer, or none (SpeakWord.tsx, shared with Review's say-it row)
  const speech = useSpeakWord({ word: entry.word, ipa: entry.pronunciation, language: entry.language, active: spoken, done: chosen !== null || typedResult !== null, onRight: () => void submitTyped(false, 'right'), onMode: onSpeechMode, onStart: timer.act, onMiss: timer.miss, onWrong: () => setMissedTry(true) });
  const speechOff = speech.off;
  // When it was answered, to tell after a reload whether the answer reached the word (LYR-165)
  const [answeredAt, setAnsweredAt] = useState<number | null>(saved?.answeredAt ?? null);
  if (restoreRef && restoreKey) restoreRef.current = { key: restoreKey, state: { quiz, unanswered, chosen, before, predicted, undone, typedText, typedResult, gains, lookedUp, answeredAt, quick, missedTry, details: details.current } };
  // Tells the host the answer's state changed (answered, saved, undone), e.g. so a review remembers it across a reload
  useEffect(() => {
    onRestoreChange?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, typedResult, before, undone, predicted, gains, lookedUp, missedTry]);
  // An answered quiz brought back after a reload (LYR-165): its answer waits a while before it's saved,
  // so one the reload cut off is saved now, and one already saved can still be undone
  const resumeSave = useRef<(() => void) | null>(null);
  const [, setResaved] = useState(false);
  useEffect(() => {
    if (!saved?.fromReload || practice || saved.undone || saved.before || !saved.predicted) return;
    const word = useStore.getState().words.find((w) => w.id === entry.id);
    if (!word) return;
    if (answerReachedWord(word, saved.answeredAt)) {
      setBefore(saved.unanswered);
      // Once the review around it has opened its log
      if (typeof saved.answeredAt === 'number') void Promise.resolve().then(() => logSavedAnswer(saved.unanswered, word, saved.answeredAt));
    }
    else {
      resumeSave.current?.();
      // Drawn again, so Undo shows for the answer now waiting to be saved
      setResaved(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stored = useStore((s) => s.words.find((w) => w.id === entry.id)) ?? entry;
  // Until the answer is saved, what it will save; after that (and on Undo) the saved word
  const current = predicted && !before && !undone ? predicted : stored;
  // Before paint, so nothing the quiz would give away shows for a frame
  const pending = !!quiz && !hidden && chosen === null && typedResult === null;
  useLayoutEffect(() => {
    onPendingChange?.(pending);
  }, [pending, onPendingChange]);
  useLayoutEffect(() => () => onPendingChange?.(false), [onPendingChange]);
  const shownAnswered = !!quiz && (chosen !== null || typedResult !== null);
  useLayoutEffect(() => {
    onAnsweredChange?.(shownAnswered);
  }, [shownAnswered, onAnsweredChange]);
  useLayoutEffect(() => () => onAnsweredChange?.(false), [onAnsweredChange]);
  const confirmPick = useRef<() => void>(() => {});
  const picking = pending && !typed;
  // The type this quiz is asked as, which also says how long a quick answer has
  const quizType = quizTypeId({ kind, spoken, ipa: ipaShown, listen: listenQuiz, typed, wordOnly, switched: switchedHint, blind: noHint || (noAudio && kind === 'meaning') });
  const bonusOn = quickBonus && pending && !practice && !switchedHint && hints === 0 && (!seenBefore || hasFirstTryBonus(quizType));
  const bonus = useMemo<QuickBonus | undefined>(() => {
    if (!bonusOn) return undefined;
    const label = bonusLabel(bonusSkips(stored, quizType, Date.now(), askedMeaning), hasFirstTryBonus(quizType) ? 'First try bonus' : undefined);
    return label ? { label, limit: easyLimit(quizType), timer, picks: !typed } : undefined;
  }, [bonusOn, stored, quizType, askedMeaning, timer, typed]);
  useLayoutEffect(() => {
    onPickCheck?.(picking ? { selected, checking: tapped !== null, check: () => confirmPick.current(), bonus } : null);
  }, [picking, selected, tapped, onPickCheck, bonus]);
  useLayoutEffect(() => () => onPickCheck?.(null), [onPickCheck]);
  // Wide web: 1-4 picks an option and Enter checks it, only while this quiz's options are on screen
  const optionsRef = useRef<View>(null);
  const flagRef = useRef<View>(null);
  const keysRef = useRef<{ pick: (index: number) => void; check: () => void; count: number } | null>(null);
  const keyed = Platform.OS === 'web' && picking;
  useEffect(() => {
    if (!keyed || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      // A quiz kept mounted but hidden (display none) has no offsetParent
      const node = optionsRef.current as unknown as HTMLElement | null;
      if (!node || node.offsetParent === null) return;
      const keys = keysRef.current;
      const action = keys && quizKeyAction(e.key, keys.count);
      if (!keys || !action) return;
      e.preventDefault();
      // A clicked option keeps focus, and Enter on it would press it again (re-selecting it) before this
      // handler runs; capturing and stopping the event makes Enter check however the option was picked
      e.stopPropagation();
      if (action.type === 'pick') keys.pick(action.index);
      else keys.check();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [keyed]);
  // Web: a focused option swallows Enter, which goes to the next quiz once answered, so none keeps the focus
  useEffect(() => {
    if (Platform.OS !== 'web' || !shownAnswered || typeof document === 'undefined') return;
    const node = optionsRef.current as unknown as HTMLElement | null;
    const focused = document.activeElement as HTMLElement | null;
    if (node && focused && node.contains(focused)) focused.blur();
  }, [shownAnswered]);

  // The answer is saved once the result has popped in: saving changes the word for every screen, and
  // redrawing them all held the facts, skill rows and buttons back for a moment. Leaving the quiz
  // (Next, Look up) saves it right after the next screen has painted, so Next isn't held back by
  // every screen redrawing for the saved word.
  const pendingSave = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => void } | null>(null);
  useEffect(
    () => () => {
      const pending = pendingSave.current;
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingQuizSaves.delete(pending.run);
      requestAnimationFrame(() => setTimeout(pending.run, 0));
    },
    []
  );
  // The line's other words as they were before the boost, put back by Don't count
  const boosted = useRef<WordEntry[]>([]);
  const saveLater = (right: boolean, answerPoints: number, slipped = false) => {
    const run = () => {
      pendingQuizSaves.delete(run);
      if (pendingSave.current?.run === run) {
        clearTimeout(pendingSave.current.timer);
        pendingSave.current = null;
      }
      const at = details.current?.at;
      const word = useStore.getState().words.find((w) => w.id === entry.id);
      if (word && hasAnswerAt(word, at)) {
        setBefore(unanswered);
        logSavedAnswer(unanswered, word, at!);
        return;
      }
      if (right && boosts && boostLine) {
        const { words, boostLineMeaning } = useStore.getState();
        void boostLineMeaning(lineBoostIds(boostLine, entry.language, words, entry.id), entry.word, boostLine).then((was) => {
          boosted.current = was;
        });
      }
      return recordQuizAnswer(entry.id, kind, right, answerPoints, hints > 0 || slipped, switchedHint && right ? undefined : quizType, askedMeaning, right && hints > 0 && !slipped ? hintPoints : 0, details.current).then((was) => {
        setBefore(was ?? null);
        // Saved after the quiz was left for Look up: Back finds it with Don't count
        if (restoreRef?.current && restoreRef.current.key === restoreKey) restoreRef.current.state = { ...restoreRef.current.state, before: was ?? null };
      });
    };
    pendingQuizSaves.add(run);
    pendingSave.current = { timer: setTimeout(run, SAVE_AFTER_MS), run };
  };

  useEffect(() => {
    onShownEntry?.(current, undone ? undefined : quick, undone ? undefined : mid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, quick, undone, mid]);
  if (!quiz || (hidden && chosen === null && typedResult === null)) return null;

  const answered = chosen !== null || typedResult !== null;
  const due = showDue && !practice ? <DueLabel entry={current} inline /> : null;
  const correct = typed ? typedResult === 'right' || typedResult === 'accents' : chosen === quiz.answerIndex;
  // Undo is offered for a saved answer (or one waiting to be saved), until it's undone
  const canUndo = answered && !undone && (!!before || !!pendingSave.current) && !practice;

  /** Shows the answer's level change before it's saved */
  const points = ipaShown || typedProp ? 1 : spoken && kind === 'meaning' && noAudio ? 4 : spoken && kind === 'lyric' ? (noHint ? 2 : 1) : answerPoints(spoken || (typed && noHint) ? 'spoken' : typed || noHint ? 'typed' : 'picked');
  const hinted = hints > 0;
  const hintedPoints = (base: number) => (hinted ? Math.max(0.5, base * 0.5 ** hints) : base);
  // A right Fill in the blank without a hint also gives the line's other saved words a little Meaning
  const boosts = !!boostLine && hints === 0 && !!quizType && LINE_BOOST_TYPES.includes(quizType);
  const predict = (right: boolean, slipped = false) => {
    const now = Date.now();
    const type = switchedHint && right ? undefined : quizType;
    const { firstTry, noQuickBonus } = details.current ?? {};
    const seconds = noQuickBonus ? undefined : details.current?.seconds;
    const after = { ...stored, ...answerChanges(stored, kind, right, now, slipped ? accentPoints(hintedPoints(points)) : hintedPoints(points), hinted || slipped, type, askedMeaning, right && hinted && !slipped ? hintPoints : 0, seconds, firstTry) };
    setPredicted(after);
    setMid({ ...stored, ...answerChanges(stored, kind, right, now, slipped ? accentPoints(hintedPoints(points)) : hintedPoints(points), hinted || slipped, type, askedMeaning, right && hinted && !slipped ? hintPoints : 0) });
    // Saved only as the quiz is left, but a new level shows with the answer (LYR-580)
    pointsEarned({ before: [stored], after: [after] });
    setQuick(answerQuickNote(stored, type, right, hinted || slipped, now, seconds, askedMeaning, firstTry));
    if (right && boosts && boostLine) setGains(lineBoostGains(boostLine, entry.language, useStore.getState().words, entry.id, now));
  };

  resumeSave.current = () => {
    const slipped = typedResult === 'accents';
    if (typed) saveLater(typedResult === 'right' || slipped, slipped ? accentPoints(hintedPoints(points)) : hintedPoints(points), slipped);
    else saveLater(chosen === quiz.answerIndex, hintedPoints(1));
  };

  const shownOptions = useStore((s) => JSON.stringify(Object.entries(lookedUp).map(([i, id]) => [Number(i), refreshedOption(quiz?.options[Number(i)] ?? '', entry.language, s.words, id)])));
  const optionLabels: Record<number, string> = Object.fromEntries(JSON.parse(shownOptions));

  // Holding an option opens its Look Up page (the saved word spelled like it, else a new one in the quiz word's language)
  const lookUpOption = (word: string, index: number) => (guardOpen ? guardOpen(() => openOption(word, index)) : openOption(word, index));
  const openOption = (word: string, index: number) => {
    const saved = useStore.getState().words.find((w) => w.word === word && isSameLanguage(w.language, entry.language));
    flushPendingQuizSaves();
    // A word option reads as the saved word after an edit there; a meaning option stays the meaning
    if (kind === 'lyric') setLookedUp((l) => ({ ...l, [index]: saved?.id ?? null }));
    timer.away();
    // Wide: Look Up opens in the right panel and the review stays put; else the review steps aside for its screen
    openWordDetails({ word, wordId: saved?.id, originalLanguages: [entry.language], source: 'Words' }, { beforeScreen: () => onLookUpWord?.('lookup') });
  };

  const select = (index: number) => {
    if (answered || tapped !== null) return;
    if (index !== selected) timer.pick();
    setSelected(index);
  };
  confirmPick.current = () => {
    if (selected !== null) void choose(selected);
  };
  // A listening quiz with nothing picked: Enter plays it again (LYR-648)
  keysRef.current = { pick: select, check: () => (listenQuiz && selected === null ? replayListening() : confirmPick.current()), count: quiz.options.length };
  // Wide web: pick quizzes sit in a centered column, with the question centered above the options
  const centered = !!isWide && !typed && !spoken;

  const choose = async (index: number) => {
    if (answered || tapped !== null) return;
    setTapped(index);
    await afterPaint();
    setAnsweredAt(Date.now());
    setChosen(index);
    const taken = answerDetails();
    onAnswered?.(index === quiz.answerIndex, index === quiz.answerIndex && hinted ? 'hinted' : undefined, taken);
    if (practice) return;
    predict(index === quiz.answerIndex);
    saveLater(index === quiz.answerIndex, hintedPoints(1));
  };

  // Shows a spinner on Check first, as the answer can take a few seconds while other quizzes build
  const [checking, setChecking] = useState(false);
  const checkTyped = async () => {
    if (checking || answered || !typedBox.current.text.trim()) return;
    timer.end();
    setChecking(true);
    await afterPaint();
    try {
      await submitTyped();
    } finally {
      setChecking(false);
    }
  };

  const submitTyped = async (giveUp = false, result?: 'right' | 'accents' | 'capital' | 'wrong') => {
    const box = typedBox.current;
    if (answered || (!giveUp && !result && !box.text.trim())) return;
    closeQuizKeyboard();
    if (giveUp || result) box.lock();
    result = giveUp ? 'wrong' : result ?? box.check(entry.word, mustCapitalize(entry)).result;
    // The box as it was checked, so the answer card shows the text the verdict is for
    setTypedText(box.text);
    setAnsweredAt(Date.now());
    setTypedResult(result);
    const right = result === 'right' || result === 'accents';
    timer.end();
    const taken = answerDetails();
    onAnswered?.(right, result === 'accents' ? 'close' : right && hinted ? 'hinted' : undefined, taken);
    if (practice) return;
    const slipped = result === 'accents';
    predict(right, slipped);
    saveLater(right, slipped ? accentPoints(hintedPoints(points)) : hintedPoints(points), slipped);
  };

  const undo = () => {
    answerUndone(entry.id);
    // Not saved yet: it just isn't
    if (pendingSave.current) {
      clearTimeout(pendingSave.current.timer);
      pendingQuizSaves.delete(pendingSave.current.run);
      pendingSave.current = null;
      setUndone(true);
      return;
    }
    if (!before) return;
    setUndone(true);
    void updateWordEntry(entry.id, { masteryLevel: before.masteryLevel, quiz: before.quiz, history: before.history, quizTypes: before.quizTypes, skillCarry: before.skillCarry, refresh: before.refresh, senses: before.senses });
    for (const w of boosted.current) void updateWordEntry(w.id, { masteryLevel: w.masteryLevel, skillCarry: w.skillCarry, refresh: w.refresh, senses: w.senses, history: w.history });
    boosted.current = [];
    void recordActivity({ answers: -1 });
    unlogReviewAnswer(entry.id);
  };


  // Right without one of the word's hyphens (LYR-659): the result still shows the spelling with it marked
  const noHyphen = typed && !spoken && typedResult === 'right' && missedHyphen(typedText, entry.word);
  const hyphenDiff = noHyphen ? slipDiff(typedText, entry.word) : null;

  // Review's result (renderAnswered): the verdict and the pieces it draws, above and below the kept options
  const answeredView = answered && !!renderAnswered;
  const pick = !typed && !spoken;
  let parts: AnsweredParts | null = null;
  let resultOptions: PickResultOption[] | undefined;
  if (answeredView) {
    // What was picked, typed or said, struck through in front of the answer when it isn't it
    const given = typed ? typedText.trim() : quiz.options[chosen ?? -1];
    const answer = typed ? entry.word : quiz.options[quiz.answerIndex];
    const missed = !correct && !!missedNote && !practice;
    const side = canUndo ? (
      <BusyTouchable spinnerColor={Colors.primaryLight} onPress={undo} hitSlop={8} style={styles.verdictSide} accessibilityRole="button" accessibilityLabel="Don't count this answer">
        <Ionicons name="arrow-undo-outline" size={14} color={Colors.primaryLight} />
        <Text style={styles.dontCount}>Don't count</Text>
      </BusyTouchable>
    ) : undone || missed ? (
      <View style={styles.verdictSide}>
        {undone && <Text style={styles.verdictNote}>{missed ? 'Not counted · ' : 'Not counted'}</Text>}
        {missed && <Ionicons name="refresh" size={13} color={Colors.textSecondary} />}
        {missed && <Text style={styles.verdictNote}>{missedNote}</Text>}
      </View>
    ) : null;
    const shownGiven = !correct && given && given !== answer ? given : undefined;
    const part = typed || kind !== 'meaning' ? 'word' : 'meaning';
    const givenMeaning = shownGiven && part === 'word' ? givenWordMeaning(shownGiven, entry.language, useStore.getState().words) || undefined : undefined;
    const typedSlip = typed && !spoken && (typedResult !== 'right' || noHyphen) && given ? given : undefined;
    const options = !typed && !spoken && quiz.options.length > 1 ? pickResultOptions(quiz.options, quiz.answerIndex, chosen, kind, entry, useStore.getState().words, optionLabels, askedMeaning) : undefined;
    const verdict: AnsweredVerdict = { close: typed && typedResult === 'accents', given: shownGiven, givenMeaning, part, side, typed: typedSlip, options };
    resultOptions = options;
    parts = renderAnswered!(current, correct, verdict);
  }

  // Review keeps the options through the answer (LYR-163): each grows in place to show its meaning and IPA
  const grown = keepOptions && answeredView ? resultOptions : undefined;
  const layout = keepOptions ? grow() : undefined;
  const fadeIn = restored ? undefined : growIn();
  const ipaText = (ipa: string) => (
    <Animated.View entering={fadeIn} style={styles.optionIpaBox}>
      {/* Rolls when it doesn't fit instead of "…" (LYR-178); no fade, the option's colour changes */}
      <RollingText>
        <Text style={styles.optionIpa}>{formatIpa(ipa, true)}</Text>
      </RollingText>
    </Animated.View>
  );
  const optionGrid = pick && (!answeredView || keepOptions) ? (
    // Moves with the layout as the pieces around it change; the plain View in it is what keys find on web
    <Animated.View layout={layout}>
    <View ref={optionsRef} style={[styles.options, isWide && styles.optionsWide]}>
      {quiz.options.map((option: string, index: number) => {
        const isAnswer = index === quiz.answerIndex;
        const state = !answered ? null : isAnswer ? 'right' : index === chosen ? 'wrong' : 'other';
        // Once answered, all options stay: the answer ticked, a wrong pick crossed, the rest dimmed
        const isSelected = !answered && selected === index;
        // The answer's IPA is the word's: left out while the word waits to be said (LYR-205)
        const result = grown?.[index] && isAnswer ? answerOptionIpa(grown[index], kind, entry.word, hideAnswerIpa, answerIpa) : grown?.[index];
        const held = heldOptionWord(kind, optionLabels[index] ?? option, result?.note);
        return (
          <AnimatedTouchable
            key={`${index}-${option}`}
            layout={layout}
            style={[
              styles.option,
              isWide && styles.optionWide,
              grown && styles.optionGrown,
              state === 'right' && styles.optionRight,
              state === 'wrong' && styles.optionWrong,
              isSelected && styles.optionSelected,
              ((!answered && tapped !== null && !isSelected) || state === 'other') && styles.optionDimmed,
            ]}
            onPress={() => select(index)}
            // Hold a word to look it up, e.g. to lowercase a saved Faire, or once answered to see the others (LYR-396)
            onLongPress={held ? () => lookUpOption(held, index) : undefined}
            delayLongPress={400}
            // Once answered a tap does nothing, but the option stays on for the hold
            disabled={answered ? !held : tapped !== null}
            activeOpacity={answered ? 0.7 : undefined}
            onFocus={answered && Platform.OS === 'web' ? (e: any) => e.target?.blur?.() : undefined}
            accessibilityRole="radio"
            accessibilityLabel={optionLabels[index] ?? option}
            accessibilityState={{ disabled: answered && !held, selected: answered ? index === chosen : isSelected, checked: isSelected }}
          >
            {index === quiz.options.length - 1 ? <BelowMark /> : null}
            {keyed && (
              <View style={[styles.optionKey, isSelected && styles.optionKeySelected]}>
                <Text style={styles.optionKeyText}>{index + 1}</Text>
              </View>
            )}
            <View style={styles.optionBody}>
              {/*
                The IPA goes at the right of the line that holds the word: the option itself, or for a meaning
                option the word under it. It drops to its own line only when the two don't fit side by side (LYR-163)
              */}
              {/* Once grown, the tick sits over the cell's corner, so only the word's own line makes room for it */}
              <View style={[styles.optionIpaRow, grown && state !== 'other' && styles.optionTickRoom]}>
                <Text style={[styles.optionText, isWide && styles.optionTextWide, styles.optionTextStacked, state === 'right' && styles.optionTextRight, isSelected && styles.optionTextSelected]} numberOfLines={3}>
                  {optionLabels[index] ?? option}
                </Text>
                {result?.ipa && kind !== 'meaning' ? ipaText(result.ipa) : null}
              </View>
              {result?.note ? (
                <Animated.View entering={fadeIn} style={styles.optionIpaRow}>
                  <Text style={[styles.optionNote, styles.optionTextStacked]} numberOfLines={2}>{result.note}</Text>
                  {result.ipa && kind === 'meaning' ? ipaText(result.ipa) : null}
                </Animated.View>
              ) : null}
            </View>
            {state === 'right' || state === 'wrong' ? (
              <View style={grown && [styles.optionTick, isWide && styles.optionTickWide]}>
                {state === 'right' ? <Ionicons name="checkmark-circle" size={16} color={Colors.success} /> : <Ionicons name="close-circle" size={16} color={Colors.danger} />}
              </View>
            ) : null}
          </AnimatedTouchable>
        );
      })}
    </View>
    </Animated.View>
  ) : null;

  // One tree for the question and its answer, so the options in it stay mounted while they grow
  return (
    <Animated.View layout={layout} style={answeredView ? styles.answeredContainer : styles.container}>
      <RevealInstant.Provider value={!!renderAnswered && restored}>
      {answeredView ? parts!.top : (
        <View style={[styles.promptRow, (spoken || centered) && styles.promptRowCentered]}>
          {/* The language flag is itself the button that says the line is in another language (LYR-201) */}
          {onReportLanguage && !answered ? (
            <View ref={flagRef} collapsable={false}>
              <BusyTouchable spinnerColor={Colors.primaryLight} onPress={() => flagRef.current?.measureInWindow((x, y, width, height) => onReportLanguage({ x, y, width, height }))} hitSlop={8} style={styles.flagButton} accessibilityRole="button" accessibilityLabel={`${entry.language} line. Tap if it's in another language`}>
                <Text style={styles.flag}>{getFlagForLanguage(entry.language)}</Text>
              </BusyTouchable>
            </View>
          ) : (
            <Text style={styles.flag} accessibilityLabel={`${entry.language} word`}>
              {getFlagForLanguage(entry.language)}
            </Text>
          )}
          <Text style={[styles.prompt, spoken || centered ? styles.promptTextCentered : styles.promptText]}>{prompt}</Text>
        </View>
      )}
      {!bonus || !typed ? null : spoken ? <FirstTryBonus label={bonus.label} missed={missedTry} /> : <QuickBonusBar {...bonus} />}
      {answeredView ? null : spoken ? (
        answered ? (
          <View style={styles.speakBox} />
        ) : (
          <SpeakWordBox speech={speech}>{belowSpeak}</SpeakWordBox>
        )
      ) : typed ? (
        <View>
        <View style={styles.typedRow}>
          <TextInput
            ref={typedInputRef}
            style={[
              styles.typedInput,
              typedResult && (correct ? styles.optionRight : styles.optionWrong),
            ]}
            value={typedText}
            onChangeText={changeTyped}
            onSubmitEditing={() => void checkTyped()}
            // A listening quiz's empty box: Enter plays it again, and the box keeps the focus (LYR-648)
            onKeyPress={(e: any) => {
              if (Platform.OS !== 'web' || !listenQuiz || e.nativeEvent.key !== 'Enter' || typedBox.current.text.trim()) return;
              e.preventDefault();
              if (!e.nativeEvent.repeat) replayListening();
            }}
            editable={!answered}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={quizKeyboardType(entry.language)}
            onSelectionChange={onSelectionChange}
            autoFocus
            returnKeyType="done"
            placeholder="Type the word"
            placeholderTextColor={Colors.textMuted}
            accessibilityLabel="Your answer"
          />
          {!answered && (
            <TouchableOpacity
              style={[styles.checkButton, (!typedText.trim() || checking) && styles.checkButtonDisabled]}
              onPress={() => void checkTyped()}
              disabled={!typedText.trim() || checking}
              accessibilityRole="button"
              accessibilityLabel="Check answer"
            >
              {checking ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.checkButtonText}>Check</Text>}
            </TouchableOpacity>
          )}
        </View>
        {!answered && <AccentKeys language={entry.language} value={typedText} onChange={changeTyped} inputRef={typedInputRef} cursor={cursor} />}
        </View>
      ) : null}
      {optionGrid}
      {answeredView ? (
        <>
          {parts!.bottom}
          {!hideFacts && (
            <Reveal delay={REVEAL.facts}>
              <WordFacts entry={current} onLookUpWord={onLookUpWord} />
            </Reveal>
          )}
          {!practice && !hideLevelTrack && (
            <Reveal delay={REVEAL.skills}>
              <LevelTrack from={unanswered} entry={current} tested={{ type: quizType, correct }} quick={undone ? undefined : quick} celebrate={correct && !restored} />
            </Reveal>
          )}
          {!practice && !undone && gains.length > 0 && (
            <Reveal delay={REVEAL.skills}>
              <BoostedWords gains={gains} />
            </Reveal>
          )}
        </>
      ) : (
        <>
          {!typed && !spoken && !answered && !onPickCheck && (
            <PickCheckButton pick={{ selected, checking: tapped !== null, check: () => confirmPick.current() }} />
          )}
          {answered && (
            <View style={styles.resultRow}>
              <Text style={styles.resultText}>
                  {typedResult === 'accents' ? (
                    <>
                      Mind the accents (half points): <Text style={[styles.resultText, styles.levelText]}>{entry.word}</Text>
                    </>
                  ) : typedResult === 'capital' ? (
                    <>
                      Nouns start with a capital: <Text style={[styles.resultText, styles.levelText]}>{entry.word}</Text>
                    </>
                  ) : typedResult === 'wrong' ? (
                    <>
                      It's <Text style={[styles.resultText, styles.levelText]}>{entry.word}</Text>
                    </>
                  ) : hyphenDiff ? (
                    <>
                      Right! It's written <Text style={[styles.resultText, styles.levelText]}><TypedDiff ops={hyphenDiff} side="answer" fontSize={13} bold /></Text>
                    </>
                  ) : correct ? (
                    'Right!'
                  ) : (
                    'Not quite.'
                  )}
              </Text>
              {due}
              {canUndo && (
                <BusyTouchable spinnerColor={Colors.primaryLight} onPress={undo} hitSlop={8} accessibilityRole="button" accessibilityLabel="Undo this answer">
                  <Text style={styles.undoText}>Undo</Text>
                </BusyTouchable>
              )}
            </View>
          )}
          {!answered && showAudio && !current.audio && <AudioPrefetch entry={current} />}
          {answered && showAudio && <AnswerAudio entry={current} autoPlay={correct} />}
          {!answered && aboveGiveUp}
          {typed && !answered && renderGiveUp ? renderGiveUp(() => void submitTyped(true)) : null}
          {typed && !answered && !speechOff && !renderGiveUp && (
            <BusyTouchable spinnerColor={Colors.textSecondary} style={styles.giveUp} onPress={() => submitTyped(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Show the answer">
              <Text style={styles.giveUpText}>{spoken ? "I can't say it" : "I don't remember"}</Text>
            </BusyTouchable>
          )}
          {answered && <WordFacts entry={current} onLookUpWord={onLookUpWord} />}
          {answered && !practice && !hideLevelTrack && <LevelTrack from={unanswered} entry={current} tested={{ type: quizType, correct }} quick={undone ? undefined : quick} celebrate={correct && !restored} />}
          {answered && !practice && !undone && gains.length > 0 && <BoostedWords gains={gains} />}
        </>
      )}
      </RevealInstant.Provider>
    </Animated.View>
  );
}

/** Fetches and saves a word's missing recordings while the question is up, so the pills are there the moment it's answered */
function AudioPrefetch({ entry }: { entry: WordEntry }) {
  const setWordAudio = useStore((s) => s.setWordAudio);
  const wiktionary = useWiktionaryPronunciation(entry.word, entry.language, { needsIpa: false });
  useEffect(() => {
    if (wiktionary.loaded) void setWordAudio(entry.id, wiktionary.audio);
  }, [entry.id, wiktionary.loaded, wiktionary.audio, setWordAudio]);
  return null;
}

/**
 * A listening quiz's sound: the word's recordings, fetched first for a word saved without any, and when
 * there are none the device's voice says the word (LYR-320)
 */
export function ListenAudio({ entry, ...props }: { entry: WordEntry } & Omit<React.ComponentProps<typeof PronunciationAudio>, 'audio' | 'wordId' | 'speechText' | 'speechLanguage'>) {
  const setWordAudio = useStore((s) => s.setWordAudio);
  const wiktionary = useWiktionaryPronunciation(entry.word, entry.language, { savedAudio: entry.audio, needsIpa: false });
  useEffect(() => {
    if (!entry.audio && wiktionary.loaded && wiktionary.audio.length > 0) void setWordAudio(entry.id, wiktionary.audio);
  }, [entry.id, entry.audio, wiktionary.loaded, wiktionary.audio, setWordAudio]);
  return <PronunciationAudio {...props} audio={wiktionary.audio} wordId={entry.id} speechText={wiktionary.pending ? undefined : entry.word} speechLanguage={entry.language} />;
}

/** The word's recordings after an answer, to hear how it sounds. Fetched once for a word saved without any. */
/** autoPlay plays the first recording once it's there, e.g. after a right answer */
export function AnswerAudio({ entry, collapsed = false, autoPlay = false, replayKeys }: { entry: WordEntry; collapsed?: boolean; autoPlay?: boolean; /** An answered listening quiz's: Space still plays it */ replayKeys?: 'main' }) {
  const setWordAudio = useStore((s) => s.setWordAudio);
  const wiktionary = useWiktionaryPronunciation(entry.word, entry.language, { savedAudio: entry.audio, needsIpa: false });
  useEffect(() => {
    if (!entry.audio && wiktionary.loaded) void setWordAudio(entry.id, wiktionary.audio);
  }, [entry.id, entry.audio, wiktionary.loaded, wiktionary.audio, setWordAudio]);
  // A saved word with none keeps a Fetch audio button, and the device's voice says it
  if (wiktionary.audio.length === 0 && !entry.audio) return null;
  const voiceText = wiktionary.pending ? undefined : entry.word;
  if (collapsed) return <PronunciationAudio audio={wiktionary.audio} wordId={entry.id} short compact collapsed autoPlay={autoPlay} replayKeys={replayKeys} speechText={voiceText} speechLanguage={entry.language} />;
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <PronunciationAudio audio={wiktionary.audio} wordId={entry.id} short autoPlay={autoPlay} speechText={voiceText} speechLanguage={entry.language} />
    </View>
  );
}

/** A skill's 0-100 points as 4 steps of 25: the part it had stays dim, what this answer added (green) or took (red) is bright */
export function StepBar({ before, after, delay = REVEAL.fill }: { before: number; after: number; delay?: number }) {
  const gain = after >= before;
  const instant = useContext(RevealInstant);
  // One progress value for the whole bar, so the steps fill in order on a single ease curve
  const t = useSharedValue(instant || before === after ? 1 : 0);
  useEffect(() => {
    if (!instant && before !== after) t.value = withDelay(delay, withTiming(1, { duration: REVEAL_MS, easing: Easing.out(Easing.cubic) }));
  }, []);
  return (
    <View style={styles.steps}>
      {[0, 1, 2, 3].map((k) => (
        <Step key={k} k={k} before={before} after={after} t={t} color={gain ? Colors.success : Colors.danger} />
      ))}
    </View>
  );
}

function Step({ k, before, after, t, color }: { k: number; before: number; after: number; t: SharedValue<number>; color: string }) {
  const changeStyle = useAnimatedStyle(() => {
    const c = stepChange(k, before, after, t.value);
    return { left: `${c.left * 100}%`, width: `${c.size * 100}%` };
  });
  return (
    <View style={styles.step}>
      <View style={[styles.stepFill, { width: `${stepChange(k, before, after, 0).was * 100}%`, backgroundColor: STEP_KEPT }]} />
      <Animated.View style={[styles.stepFill, { backgroundColor: color }, changeStyle]} />
    </View>
  );
}

/** The word's score on the level colors' gradient, sliding from where it was to where the answer put it, also back on Undo */
export function ScoreBar({ from, to, delay = REVEAL.fill }: { from: number; to: number; delay?: number }) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  // The cover starts where the score was, then slides to where it is now after a short pause
  const cover = useSharedValue(100 - clamp(from));
  useEffect(() => {
    cover.value = withDelay(delay, withTiming(100 - clamp(to), { duration: REVEAL_MS, easing: Easing.out(Easing.cubic) }));
  }, [to]);
  const coverStyle = useAnimatedStyle(() => ({ width: `${cover.value}%` }));
  return (
    <View style={styles.scoreBar}>
      <View style={[StyleSheet.absoluteFill, SCORE_GRADIENT_STYLE]} />
      {/* Covers the gradient from the right, so the colors stay where the score's bands are */}
      <Animated.View style={[styles.scoreCover, coverStyle]} />
    </View>
  );
}

/** ScoreBar in two halves like the skill bars, for where each half is tapped to set all skills. The gradient runs across both */
export function SplitScoreBar({ score, from }: { score: number; from?: number }) {
  const shown = useFilling(score, from);
  return (
    <View style={styles.splitBar}>
      <SplitHalf score={shown} half={0} />
      <SplitHalf score={shown} half={1} />
    </View>
  );
}

function SplitHalf({ score, half }: { score: SharedValue<number>; half: 0 | 1 }) {
  const gradient = useAnimatedStyle(() => ({ opacity: score.value * 2 - half * 100 > 0 ? 1 : 0 }));
  const cover = useAnimatedStyle(() => {
    const fill = Math.max(0, Math.min(100, score.value * 2 - half * 100));
    return { left: `${fill}%`, opacity: fill < 100 ? 1 : 0 };
  });
  return (
    <View style={[styles.scoreBar, styles.splitHalf]}>
      <Animated.View style={[styles.splitGradient, { left: half ? '-100%' : 0 }, SCORE_GRADIENT_STYLE, gradient]} />
      {/* Past the edges, or the gradient shows as a rim around the rounded end */}
      <Animated.View style={[styles.splitCover, cover]} />
    </View>
  );
}

/** The meaning whose Meaning an answer moved, on a word with several (LYR-80) */
function movedSense(from: WordEntry, entry: WordEntry): { key: string; text: string; was: number; now: number } | undefined {
  const keys = meaningKeys(entry);
  if (keys.length < 2 && !entry.senses) return undefined;
  for (const key of keys) {
    const was = sensePoints(from, key);
    const now = sensePoints(entry, key);
    if (was !== now) return { key, text: wordMeanings(entry.contexts ?? []).saved.find((m) => m.key === key)?.text ?? key, was, now };
  }
  return undefined;
}

export const signed = (n: number, unit = '') => `${n < 0 ? '−' : '+'}${Math.abs(n)}${unit}`;

/** "⚡ Quick answer: ..." at the top of the skills panel, with a line under it (LYR-285) */
export function QuickNote({ note, bare = false, style, iconRef, children }: { note: string; style?: StyleProp<ViewStyle>; /** Where its points fly from (LYR-635) */ iconRef?: (view: View | null) => void; /** No line under it, when nothing follows */ bare?: boolean; /** A button at the end of its line */ children?: React.ReactNode }) {
  return (
    <View style={[styles.quickNote, bare && styles.quickNoteBare, style]}>
      <View ref={iconRef} collapsable={false}>
        <Ionicons name="flash" size={14} color={Colors.warning} style={styles.quickIcon} />
      </View>
      <Text style={styles.quickText}>{note}</Text>
      {children}
    </View>
  );
}

/** What the answer moved: a row with a step bar for each skill it changed, then the word's score on its own row */
export function LevelTrack({ from, entry, tested, quick, celebrate = false, flight = false }: { /** The meaning guess's: the Meaning row glides in from the question's (LYR-537) */ flight?: boolean; from: WordEntry; entry: WordEntry; /** A right answer just given: skills it takes to 100% are celebrated over the rows (LYR-430) */ celebrate?: boolean; /** Said on top when being quick skipped a skill ahead (LYR-285) */ quick?: string; /** The quiz type's skills, so one that didn't move still shows and says why */ tested?: { type: string | undefined; correct: boolean } }) {
  const before = skillScores(from);
  const after = skillScores(entry);
  const setWordSkill = useStore((s) => s.setWordSkill);
  // The skill whose 0 / 50 / 100% buttons are showing, after holding its row
  const [editing, setEditing] = useState<Skill | null>(null);
  const testedType = skillType(tested?.type);
  // A word with several meanings: Meaning shows the meaning the answer counted for, with its own bar (LYR-80)
  const sense = movedSense(from, entry);
  const party = useTrackCelebration(from, entry, celebrate, sense?.text ?? stageMeaning(from));
  const pointsOf = (skill: Skill) =>
    skill === 'meaning' && sense ? { was: sense.was, now: sense.now } : { was: before[skill] ?? 0, now: after[skill] ?? 0 };
  const nameOf = (skill: Skill) => (skill === 'meaning' && sense ? `Meaning · ${sense.text}` : SKILL_NAMES[skill]);
  // A skill this quiz tested stays on the list when it didn't move, so it's clear it counted but had no room
  const moved = SKILLS.map((skill) => ({ skill, ...pointsOf(skill) })).filter((m) => m.now !== m.was || (!!testedType && testedType.skills.includes(m.skill)));
  const stayed = (skill: Skill, points: number) =>
    testedType?.version === 'easy' && points >= 50 ? 'easy quizzes stop at 50' : testedType?.version === 'hard' && tested?.correct ? 'one hard answer counts a day' : 'no change';
  const scoreBefore = wordScore(from);
  const scoreAfter = wordScore(entry);
  const changes = [
    ...moved.map(({ skill, was, now }) => (now === was ? `${nameOf(skill)} ${now}/100 (${stayed(skill, now)})` : `${nameOf(skill)} ${was} → ${now}/100`)),
    scoreBefore !== scoreAfter ? `${scoreBefore}% → ${scoreAfter}%` : `${scoreAfter}% (no change)`,
  ].join(' · ');
  return (
    <View style={styles.gains} accessible accessibilityLabel={`${entry.word}: ${quick ? `${quick} · ` : ''}${changes}`}>
      {quick ? <QuickNote note={quick} /> : null}
      <View>
      <CoveredByStage playing={party.playing} style={styles.gainRows}>
      {moved.map(({ skill, was, now }) => {
        const same = now === was;
        const color = same ? Colors.textSecondary : now > was ? Colors.success : Colors.danger;
        return (
          <View key={skill}>
          <TouchableOpacity activeOpacity={0.7} style={styles.gainRow} onLongPress={() => setEditing((e) => (e === skill ? null : skill))} delayLongPress={350} accessibilityLabel={`${nameOf(skill)} ${now}%. Hold to set it`}>
            <Fly piece={flight && skill === 'meaning' ? 'meaning' : undefined} style={styles.gainHead}>
              <View ref={(node) => { party.icons.current[skill] = node; }} collapsable={false}>
                <Ionicons name={now >= 100 && !party.waiting.includes(skill) ? FULL_ICONS[skill] : (SKILL_ICONS[skill] as any)} size={16} color={color} />
              </View>
              <Text style={[styles.gainName, { color }]} numberOfLines={1}>{`${nameOf(skill)} ${now}%`}</Text>
            </Fly>
            <Fly piece={flight && skill === 'meaning' ? 'bar' : undefined} stretch style={styles.gainBar}>
              <StepBar before={was} after={now} />
            </Fly>
            <Text style={[styles.gainChip, { color, backgroundColor: same ? 'rgba(255, 255, 255, 0.06)' : now > was ? 'rgba(0, 184, 148, 0.15)' : 'rgba(255, 107, 107, 0.15)' }]}>{same ? '+0' : signed(now - was)}</Text>
          </TouchableOpacity>
          {editing === skill && (
            <View style={styles.segSet}>
              {SKILL_SETTINGS.map((v, i) => (
                <TouchableOpacity key={v} style={[styles.segSetItem, i > 0 && styles.segSetItemDivider, v === now && styles.segSetItemOn]} onPress={() => { party.byHand(); void setWordSkill(entry.id, skill, v, skill === 'meaning' ? sense?.key : undefined); setEditing(null); }} accessibilityRole="button" accessibilityState={{ selected: v === now }} accessibilityLabel={`Set ${SKILL_NAMES[skill]} to ${v}%`}>
                  <Text style={[styles.segSetText, v === now && styles.segSetTextOn]}>{`${v}%`}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          </View>
        );
      })}
      {moved.length > 0 && <View style={styles.gainDivider} />}
      <View style={styles.gainRow}>
        <Fly piece={flight ? 'total' : undefined} style={styles.gainHead}>
          <Ionicons name="stats-chart-outline" size={16} color={Colors.textSecondary} />
          <Text style={[styles.gainName, { color: Colors.textSecondary }]} numberOfLines={1}>{`Total ${scoreAfter}%`}</Text>
        </Fly>
        <Fly piece={flight ? 'totalBar' : undefined} stretch style={styles.gainBar}>
          <ScoreBar from={scoreBefore} to={scoreAfter} />
        </Fly>
        <Text style={[styles.gainChip, styles.scoreChip]}>{scoreBefore !== scoreAfter ? signed(scoreAfter - scoreBefore, '%') : '+0%'}</Text>
      </View>
      </CoveredByStage>
      {party.playing ? <SkillStage skills={party.playing.skills} word={party.playing.text ?? entry.word} meaning={party.playing.meaning} icons={party.icons} /> : null}
      {party.word ? <TrackConfetti /> : null}
      </View>
      <LevelStepRow ids={[entry.id]} />
    </View>
  );
}

/** The line's other saved words a right Fill in the blank gave Meaning points to, each with its Meaning row like LevelTrack's */
export function BoostedWords({ gains }: { gains: LineBoostGain[] }) {
  return (
    <View style={styles.boostBox} accessible accessibilityLabel={`Also got points: ${gains.map((g) => `${g.entry.word} Meaning ${g.from} → ${g.to}/100`).join(', ')}`}>
      <BelowMark />
      <View style={styles.boostHeader}>
        <Text style={styles.boostTitle}>Also got points</Text>
        <Text style={styles.boostSubtitle} numberOfLines={1}>other saved words in this line</Text>
      </View>
      {gains.map(({ entry, from, to }) => {
        const meaning = entry.definitions?.[0]?.text ?? entry.contexts?.find((c) => c.definition)?.definition;
        return (
          <View key={entry.id} style={styles.boostWord}>
            <View style={styles.boostWordRow}>
              <View style={[styles.boostDot, { backgroundColor: getMasteryLevelColor(entry.masteryLevel) }]} />
              <Text style={styles.boostWordText} numberOfLines={1}>{entry.word}</Text>
              {meaning ? <Text style={styles.boostMeaning} numberOfLines={1}>{meaning}</Text> : <View style={styles.boostSpacer} />}
              <Text style={styles.boostFromTo}>{`${from}→${to}/100`}</Text>
            </View>
            <View style={styles.gainRow}>
              <Ionicons name={to >= 100 ? FULL_ICONS.meaning : (SKILL_ICONS.meaning as any)} size={16} color={Colors.success} />
              <Text style={[styles.gainName, { color: Colors.success }]} numberOfLines={1}>{`${SKILL_NAMES.meaning} ${to}%`}</Text>
              <StepBar before={from} after={to} />
              <Text style={[styles.gainChip, { color: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.15)' }]}>{signed(to - from)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** React Native draws experimental_backgroundImage; react-native-web drops it, so the web gets the CSS backgroundImage */
const SCORE_GRADIENT_STYLE = gradientStyle(Platform.OS, SCORE_GRADIENT);
/** The green of points a skill already had, dimmer than what the answer just added */
const STEP_KEPT = 'rgba(0, 184, 148, 0.45)';

const styles = StyleSheet.create({
  quickNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  quickNoteBare: { paddingBottom: 0, borderBottomWidth: 0 },
  quickIcon: { marginTop: 1 },
  quickText: { flex: 1, fontSize: 13, lineHeight: 17, color: Colors.warning },
  segSet: { flexDirection: 'row', alignSelf: 'center', marginTop: 6, borderWidth: 1, borderColor: Colors.primary, borderRadius: 9, overflow: 'hidden' },
  segSetItem: { minWidth: 64, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  segSetItemDivider: { borderLeftWidth: 1, borderLeftColor: Colors.primary },
  segSetItemOn: { backgroundColor: Colors.primary },
  segSetText: { fontSize: 12, fontWeight: '600', color: Colors.primaryLight },
  segSetTextOn: { color: Colors.white },
  container: {
    marginTop: 12,
    gap: QUIZ_GAP,
  },
  answeredContainer: {
    gap: 10,
  },
  verdictSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  verdictNote: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  promptRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  promptRowCentered: {
    justifyContent: 'center',
    // The flag button sits level with the prompt beside it (LYR-201)
    alignItems: 'center',
  },
  promptTextCentered: {
    flexShrink: 1,
  },
  flag: {
    fontSize: 16,
    lineHeight: 20,
  },
  // A light box shows the flag can be tapped
  // Its box reaches past the text line by the same amount above and below, so its middle stays on the line's
  flagButton: { paddingHorizontal: 6, paddingVertical: 2, marginVertical: -3, borderRadius: Radius.badge, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  promptText: {
    flex: 1,
  },
  prompt: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionsWide: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  option: {
    flexBasis: '45%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.tile,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  optionWide: {
    justifyContent: 'flex-start',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 12,
  },
  optionTextWide: {
    flex: 1,
    fontSize: 17,
  },
  optionKey: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionKeySelected: {
    borderColor: Colors.primary,
  },
  optionKeyText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  optionRight: {
    borderColor: Colors.success,
    backgroundColor: 'rgba(0, 184, 148, 0.12)',
  },
  optionWrong: {
    borderColor: Colors.danger,
    backgroundColor: 'rgba(255, 107, 107, 0.12)',
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(108, 92, 231, 0.18)',
  },
  optionDimmed: {
    opacity: 0.45,
  },
  optionTextSelected: {
    fontWeight: '600',
  },
  // A kept option once answered (LYR-163): its tick at the top, beside the word
  optionGrown: {
    alignItems: 'flex-start',
    overflow: 'hidden',
  },
  optionBody: {
    flexShrink: 1,
    flexGrow: 1,
    gap: 2,
  },
  // A word line and its IPA: side by side, the IPA at the right; a word too long for both wraps the IPA under it,
  // where space-between leaves it at the start (LYR-163)
  optionIpaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: 8,
  },
  // Takes its own width (up to the line's), not the row's leftover space (optionText's flex), so it wraps the IPA instead of itself
  // A grown option's tick, at the top right over its padding, out of the lines' way (LYR-163)
  optionTick: {
    position: 'absolute',
    top: 10,
    right: 12,
  },
  optionTickWide: {
    top: 16,
    right: 16,
  },
  // The tick's width and the gap before it, kept clear on the word's line only
  optionTickRoom: {
    paddingRight: 22,
  },
  optionTextStacked: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    maxWidth: '100%',
  },
  optionIpaBox: {
    maxWidth: '100%',
  },
  optionIpa: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  optionNote: {
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
  },
  pickCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  pickCheckHidden: {
    opacity: 0,
  },
  pickCheckBusy: {
    opacity: 0.85,
  },
  optionText: {
    flexShrink: 1,
    flexGrow: 1,
    fontSize: 15,
    color: Colors.text,
  },
  optionTextRight: {
    fontWeight: '600',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resultText: {
    flexShrink: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  levelText: {
    fontWeight: '700',
  },
  gains: {
    marginTop: 4,
    gap: 10,
  },
  gainRows: { gap: 10 },
  gainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gainHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gainBar: { flex: 1, flexDirection: 'row' },
  gainName: {
    width: 118,
    fontSize: 14,
  },
  steps: {
    flex: 1,
    flexDirection: 'row',
    gap: 3,
  },
  step: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  stepFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
  scoreBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  splitBar: { flex: 1, flexDirection: 'row', gap: 3 },
  splitHalf: { backgroundColor: Colors.surfaceLight },
  splitCover: { position: 'absolute', top: -1, bottom: -1, right: -1, backgroundColor: Colors.surfaceLight },
  splitGradient: { position: 'absolute', top: 0, bottom: 0, width: '200%' },
  scoreCover: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    backgroundColor: Colors.surfaceLight,
  },
  gainChip: {
    minWidth: 44,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  scoreChip: {
    color: Colors.textSecondary,
    backgroundColor: 'rgba(160, 160, 184, 0.12)',
  },
  boostBox: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  boostHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  boostTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  boostSubtitle: { flexShrink: 1, fontSize: 12, color: Colors.textMuted },
  boostWord: { gap: 6 },
  boostWordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  boostDot: { width: 8, height: 8, borderRadius: 4 },
  boostWordText: { flexShrink: 0, maxWidth: '45%', fontSize: 15, fontWeight: '700', color: Colors.text },
  boostMeaning: { flex: 1, fontSize: 12, color: Colors.textMuted },
  boostSpacer: { flex: 1 },
  boostFromTo: { fontSize: 12, color: Colors.textSecondary },
  gainDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
  speakBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  typedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typedInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: Colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  checkButton: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: Radius.button,
    backgroundColor: Colors.primary,
  },
  checkButtonDisabled: {
    opacity: Opacity.disabled,
  },
  checkButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.white,
  },
  giveUp: {
    alignSelf: 'center',
  },
  giveUpText: {
    fontSize: 13,
    color: Colors.textSecondary,
    textDecorationLine: 'underline',
  },
  dontCount: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primaryLight,
  },
  undoText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
});
