import { setStudyLanguage } from '../services/usageTime';
import { shortcut } from '../utils/webShortcuts';
import { shuffle } from '../utils/shuffle';
import SliderTrack from './SliderTrack';
import ReviewSkillsStrip from './ReviewSkillsStrip';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { duckQuizSong, pauseQuizSong, playQuizSong, prepareQuizSong, restoreQuizSongVolume, unduckQuizSong } from '../services/music';
import { songModeOn, songModeOnNow } from '../services/spotify';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, ToastAndroid, TouchableOpacity, View } from 'react-native';
import AppModal from './AppModal';
import BusyTouchable from './BusyTouchable';
import Animated, { Easing, FadeIn, LinearTransition, SlideInLeft, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFlagForLanguage, getLanguageNameFromCode, isSameLanguage, languageKey } from '../constants/languages';
import LanguageSelect from './LanguageSelect';
import { InModal } from './InModal';
import type { Rect } from '../utils/dropdownPlace';
import { lineLanguagesOf } from '../utils/lineLanguage';
import { REVIEW_CARD_GAP, SKILLS_DOCK_GAP } from '../utils/reviewSkillRows';
import { lineIgnoreKey } from '../utils/ignoredLines';
import { Colors, getMasteryLevelColor, Radius, Tint, ui } from '../constants/theme';
import { useBooks } from '../store/useBooks';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { afterPaint } from '../utils/afterPaint';
import { reviewAsksSetup, setupOnly, stillDueIn } from '../utils/dueReviewSetup';
import { answeredBefore, askedBefore as askedWordsBefore, saveReviewProgress, clearReviewProgress, reviewSnapshot, pastAndNow, pastLanguages, languageProgress, restoreRetries, resumedAnswerOf, NO_PAST, type ReviewPast, type SavedAnswer } from '../utils/reviewProgress';
import { movedWords, wordsAtStart } from '../utils/reviewRound';
import { endReview, getHostedReview, startReview } from '../navigation/reviewHost';
import { getWiktionaryDefinitions } from '../utils/wiktionary';
import { audioState, moveReadyFirst, preloadAudio } from '../utils/audioPreload';
import { buildReviewItems, reviewItems, canReview, dueWords, dueTally, tallyBySkills, countsForSkills, orderExtraWords, buildTypeItems, DEFAULT_REVIEW_PRIORITY, DEFAULT_REVIEW_SKILLS, isReviewSkills, skillFilter, toggleSkill, prioritizeItems, extraPool, isReviewPriority, normalizeReviewPriority, REVIEW_FIRSTS, REVIEW_PRIORITY_KEY, type ReviewFirst, type StoredReviewPriority, moreRoundSize, moreWordsLabel, pauseSpeakingQuizzes, fallbackForSpeaking, QUIZ_TYPES, pickReviewItems, rebuildReviewQuiz, editedMeaning, reviewIpa, REVIEW_SIZES, speakingPaused, pickSwapItem, pickVersionOf, type ReviewItem, type SkillTally, reviewBoostLine } from '../utils/reviewQuiz';
import { holdReviewingWords } from '../utils/reviewingWords';
import { dueTypes, type Quiz, isTypedQuiz } from '../utils/wordQuiz';
import { offersSayIt, type SayItState } from '../utils/sayLine';
import { easedTypeId, hintCost, hintCostLabel, hintSegmentLabel, isWritingQuiz, paidHints, PICK_SEGMENT_LABEL, writingHintCost } from '../utils/hintSection';
import { afterTypeAnswer, answerGain, askableTypes, countsSkill, hintedTypePoints, isRefreshDue, isTicked, QUIZ_HINT_COST, quizHintedPoints, sayItGain, scoreLevel, SKILLS, type Skill, SKILL_ICONS, SKILL_NAMES, skillType, TYPE_POINTS, wordScore } from '../utils/skills';
import ContextLyricLine from './ContextLyricLine';
import { findWordOccurrences } from '../utils/wordOccurrences';
import { shownDefinition } from '../utils/partOfSpeech';
import { findMeaningHighlight, findPickedHighlight } from '../utils/definitionHighlight';
import { fetchSynonyms, useSynonyms } from '../utils/meaningSynonyms';
import { formatIpa } from '../utils/ipaDisplay';
import { slipDiff } from '../utils/letterDiff';
import TypedDiff from './TypedDiff';
import { contextTranslation } from '../utils/wordOfTheDay';
import SwipeBack from './SwipeBack';
import { Text } from './Text';
import { TabSwitch } from './TabSwitch';
import MoreBelowScroll, { BelowMark, FollowedCards, type MoreBelowHandle } from './MoreBelowScroll';
import QuizBuildingBar from './QuizBuildingBar';
import { beginReviewLog, endReviewLog, runningReviewLog, saveReviewResult, subscribeReviewLogs } from '../utils/reviewLog';
import { askedCards, askedLines, askedWordIds, askedWordOf, reviewPoints } from '../utils/reviewDone';
import { useReviewLog } from '../hooks/useReviewLog';
import ReviewDoneView from './ReviewDoneView';
import { currentScreenName, openReviewHistory, openSnippetAt, openSongAtLine, returnToScreen } from '../navigation/navigationRef';
import { useSnippets } from '../store/useSnippets';
import { snippetIdOf, snippetPlace, snippetSavedTitle } from '../utils/snippets/snippets';
import { openWordDetails, useEmbeddedLookup, type LookupParams } from '../navigation/embeddedLookup';
import { withSavedPlace } from '../utils/savedLine';
import { lineWordsOf } from '../utils/lineWords';
import { clearReviewResume, resumeReview, setReviewResume, type ReviewAside } from '../navigation/reviewResume';
import PlayLineButton, { useLinePlayback } from './PlayLineButton';
import LineTypingQuiz from './LineTypingQuiz';
import HintButton from './HintButton';
import DelayedReveal, { HINT_DELAY_MS, useDelayed } from './DelayedReveal';
import { CardRings, CelebrationProvider, HoppingWord, Pop, useCelebrating, useCelebrations, usePanelHeld, useStage, WordCelebration } from './Celebration';
import SayItRow from './SayItRow';
import SayMore from './SayMore';
import NextQuizNote from './NextQuizNote';
import { canAskSpeaking } from '../services/speechRecognition';
import { writesDone } from '../services/storageWrites';
import { QuizStandingPill, useWarmWordRanking, WordFacts, WrongPill } from './WordStanding';
import Reveal, { REVEAL, REVEAL_MS } from './Reveal';
import StepHeader from './StepHeader';
import { FlightLayer, FlightsProvider, HeaderWorth, useFlightsRaise, useSkillFlights } from './SkillFlights';
import { pillWorth, skillGains } from '../utils/skillFlights';
import { perfMark, perfMarkPainted, perfTime, usePerfRender } from '../utils/perfLog';
import SwitchQuizButton from './SwitchQuizButton';
import { enterGoesNext } from '../utils/quizKeys';
import WordQuiz, { AnswerAudio, ListenAudio, flushPendingQuizSaves, PickCheckButton, QUIZ_GAP, type AnsweredVerdict, type PickCheck } from './WordQuiz';
import { type AnswerDetails, type Song, type TextSource, type WordEntry } from '../types';
import { QuizAwayContext, QuizResumedContext } from '../hooks/useAnswerTimer';
import { holdLevelsForReview } from '../utils/earnedPoints';
import { useAnswerIpa } from '../hooks/useAnswerIpa';
import { seenInLines, seenLinesOf, type SeenLine } from '../utils/quickBonus';
import { dueCountAt } from '../utils/reviewReminder';
import { cefrOfSkills, type CefrProgress, cefrScale, cefrStep } from '../utils/cefr';
import { levelNow, levelSkillLabel, nextLevel, offeredLevel, nextLevelKind, targetProgress, withUnsaved, wordsLeftLabel, type LevelTarget } from '../utils/levelReview';
import { levelQuizWords, levelQuizzes } from '../navigation/levelReview';
import { nextLevelKey, useNextLevels } from '../hooks/useNextLevels';
import { NextLevelAction, NextLevelStrip, ReachEnd } from './ReachLevel';
import { compactLevelGains, reviewLevelGains } from '../utils/reviewLevels';
import { cancelReviewLabel, retryColumns, segmentTone, showsCancelReview } from '../utils/reviewBar';
import { CefrMiniBar, CefrPill, LevelRowHead, LevelRowTexts } from './CefrLevel';
import Collapse from './Collapse';
import { SETUP_COLUMNS_MIN, setupOptionsLabel, startCountLabel } from '../utils/reviewSetup';
import { answeredDueCounts, countsToday, goalRound, goalsMetBy, languageGoals, type GoalRound, type LanguageGoal } from '../utils/reviewGoal';
import { HIDDEN_STREAKS_KEY, isHiddenStreaks, isStreakGoals, STREAK_GOALS_KEY } from '../utils/languageStreaks';
import { levelMoves, sourceGains } from '../utils/reviewGains';
import { songSavedWords } from '../utils/songSavedWords';
import { GOAL_LINE_HEIGHT, GoalButton, GoalLine } from './ReviewGoal';
import LetterRound from './LetterRound';
import LetterResults, { type LetterResult } from './LetterResults';
import LettersReviewRow from './LettersReviewRow';
import { hasAlphabetVoice, useLetters, useShowsLetters } from '../hooks/useLetters';
import { alphabetOf, KOREAN, RUSSIAN, type Alphabet, type AlphabetId } from '../languages/alphabets';
import { dueLetters, letterStreakWords, typedInWords, type DueLetter } from '../utils/letters';
import { usePersistedState } from '../hooks/usePersistedState';
import { hasVocabTest } from '../utils/vocabTest';
import { sliderPositionOf, sliderValueAt } from '../utils/sliderScale';
import { speechDeviceWord, type SpeechMode } from '../services/speechRecognition';

/** Prioritize Most: Missed, Seen (in the user's own songs) or Common (the language's frequency list) */
const CARD_PADDING = 16;
const PRIORITIZE_LABEL = 'Prioritize most';
const FIRST_LABELS: Record<ReviewFirst, string> = { missed: 'Missed', seen: 'Seen', common: 'Common' };

interface ReviewSessionProps {
  /** A quiz for each due word (buildReviewItems) */
  dueItems: ReviewItem[];
  onClose: () => void;
  isWide?: boolean;
  /** Starts a session of this many right away, without asking (a daily batch); the rest of dueItems is for more */
  startSize?: number;
  /** A review carried on after a reload: how its words answered before went, so "Review 2 of 20" and the bar keep the whole review */
  past?: ReviewPast;
  /** Every word due in each language, when dueItems is only a part of them (the launch review) */
  dueTotals?: Record<string, number>;
  /** With dueTotals: the words of one language to review, in order; their quizzes are built when it's picked (the launch review) */
  wordsForLanguage?: (language: string) => WordEntry[];
  /** The session's own quizzes still being built after the first one shows: the review waits for them before it ends */
  building?: { done: number; total: number };
  /** A look at a quiz type from the word page: every answer is practice, nothing is saved, and it closes when done */
  preview?: boolean;
  /** Shown in place of Learn's lyrics (Quiz mode) instead of in a dialog */
  inline?: boolean;
  /** Inline: where the review is, so Learn can show the quizzed word's song */
  onStatus?: (status: ReviewStatus) => void;
  /** Inline: once done, carries on with the open song's line by line quiz */
  onLineByLine?: () => void;
  /** The skills ticked in the picker, when not all four: "more words" asks only those */
  skills?: Skill[];
  /** Back to the language and count choice, from the done screen */
  onChoose?: () => void;
  /** A review carried on after a reload: goes straight to its words, whatever their languages */
  resume?: boolean;
  /** It has a setup of its own to go back to (HostedReview's `setup`): one carried on after a reload, or one to the next level (LYR-591) */
  toSetup?: boolean;
  /** Which of All | Songs | Books | Snippets it asks, for the next level's review started from its setup */
  source?: TextSource;
  /** It goes on asking due words until this step of a level is reached (LYR-591) */
  until?: LevelTarget;
  /** A warm-up before a song or chapter (LYR-370): goes back there once its words are asked, or when cancelled, with no Review done */
  onDone?: () => void;
  /** Only these words are asked: counts, "more words" and swaps leave the rest out (Books' Learn, LYR-267) */
  wordFilter?: (word: WordEntry) => boolean;
  /** What the picker says when no word is due (a review of All | Songs | Books) */
  emptyText?: string;
}

export interface ReviewStatus {
  /** The quiz shown now, none while picking or once done */
  item?: ReviewItem;
  index: number;
  total: number;
  finished: boolean;
  /** The shown quiz is answered (its song is no longer locked) */
  answered?: boolean;
  /** Once answered: whether it was answered right */
  correct?: boolean;
  /** Where the review is, as its header says it, e.g. Review 3 of 20 */
  label: string;
  /** A review to the next level: how far that is, e.g. 9 words to A0.1 */
  goal?: string;
  /** Asking how many (a single language's count screen), where Learn keeps its header */
  counting?: boolean;
}

/** The song a review quiz's line is from */
export function reviewItemSongId(item: ReviewItem): string | undefined {
  if (item.lineTyping) return item.lineTyping.songId;
  if (item.unsaved) return item.unsaved.songId;
  const line = item.line?.trim();
  return (line ? item.entry.contexts?.find((c) => c.context?.trim() === line)?.songId : undefined) ?? item.entry.contexts?.find((c) => c.songId)?.songId;
}

/** The song a word quiz plays in song mode, with the line to start after; the same one ReviewQuestion plays */
export function reviewQuizSong(item: ReviewItem, songs: Song[]): { songName?: string; artistName?: string; song?: Song; line?: string } {
  const { entry, line, unsaved } = item;
  // A line from another song the word wasn't saved from has no saved context
  const context = unsaved ? undefined : entry.contexts?.find((c) => c.context?.trim() === line);
  const songId = unsaved?.songId ?? context?.songId;
  const song = songId ? songs.find((x) => x.id === songId) : undefined;
  return {
    songName: unsaved ? unsaved.songName : context?.songName || song?.songName,
    artistName: unsaved ? unsaved.artistName : song?.artistName,
    song,
    line: line ?? undefined,
  };
}

/**
 * Song mode: quizzes from the same song come one after another, the songs in the order their first quiz
 * came, so the song isn't switched back and forth. Ones with no song stay put.
 */
export function groupBySong(items: ReviewItem[]): ReviewItem[] {
  if (!songModeOnNow()) return items;
  const bySong = new Map<string, ReviewItem[]>();
  for (const item of items) {
    const songId = reviewItemSongId(item);
    if (songId) bySong.set(songId, [...(bySong.get(songId) ?? []), item]);
  }
  const grouped = [...bySong.values()].flat();
  let next = 0;
  return items.map((item) => (reviewItemSongId(item) ? grouped[next++] : item));
}

/** A dialog over the screen, or (inline) a card filling the space it's given */
/** The skills panel stays up while points fly to it, and while what they earned plays on it (LYR-635) */
function usePanelHeldForPoints(): boolean {
  const celebrating = usePanelHeld();
  const flying = useFlightsRaise();
  return celebrating || flying;
}

function Shell({ inline, visible = true, onRequestClose, isWide, children }: { inline?: boolean; visible?: boolean; onRequestClose: () => void; isWide?: boolean; children: React.ReactNode }) {
  if (inline) return <View style={[styles.inlineCard, !visible && { display: 'none' }]}>{children}</View>;
  return (
    <AppModal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
      {/* A Modal is outside the app's own root, so gestures in it need one of their own on Android (LYR-575) */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SwipeBack onBack={onRequestClose}>
          <View style={styles.overlay}>
            <View style={[styles.card, isWide && styles.cardWide]}>
              <InModal.Provider value>{children}</InModal.Provider>
            </View>
          </View>
        </SwipeBack>
      </GestureHandlerRootView>
    </AppModal>
  );
}

const GAP = '_____';

/** The bar's fill, sliding to its new width as each quiz is answered */
function ProgressFill({ fraction }: { fraction: number }) {
  const width = useSharedValue(fraction);
  useEffect(() => {
    width.value = withTiming(Math.max(0, Math.min(1, fraction)), { duration: 450, easing: Easing.out(Easing.cubic) });
  }, [fraction, width]);
  const style = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return <Animated.View style={[styles.progressFill, style]} />;
}

/** One segment of the review bar, filling left to right when its quiz is answered */
function SegmentFill({ filled, color }: { filled: boolean; color: string }) {
  const width = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    width.value = withTiming(filled ? 1 : 0, { duration: 350, easing: Easing.out(Easing.cubic) });
  }, [filled, width]);
  const style = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return <Animated.View style={[styles.progressFill, { backgroundColor: color }, style]} />;
}

/** The review's progress, one segment per quiz; past 30 quizzes the segments would be slivers, so it is one continuous bar.
 * Missed words' "Once more" bars sit in a second row, each under its own red bar */
function SegmentedProgress({ done, total, answers, partials, firstTotal, retryCount }: { done: number; total: number; answers: boolean[]; partials: Record<number, 'close' | 'hinted'>; firstTotal: number; retryCount: number }) {
  if (total > 30) {
    return (
      <View style={styles.progressBar}>
        <ProgressFill fraction={done / Math.max(1, total)} />
      </View>
    );
  }
  const perColumn = retryColumns(answers.slice(0, firstTotal), firstTotal, retryCount);
  let next = firstTotal;
  return (
    <View style={{ gap: 3 }} accessibilityLabel={`${Math.min(done, total)} of ${total} quizzes answered`}>
      <View style={styles.segments}>
        {Array.from({ length: firstTotal }, (_, i) => (
          <View key={i} style={styles.segment}>
            <SegmentFill filled={i < done} color={Colors[segmentTone(answers[i], partials[i])]} />
          </View>
        ))}
      </View>
      {retryCount > 0 && (
        <View style={styles.segments}>
          {perColumn.map((n, i) => (
            <View key={i} style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
              {Array.from({ length: n }, (_, k) => {
                const at = next++;
                return (
                  <View key={k} style={styles.segment}>
                    <SegmentFill filled={at < done} color={Colors[segmentTone(answers[at], partials[at])]} />
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const isWordChar = (ch: string | undefined) => !!ch && (ch.toLowerCase() !== ch.toUpperCase() || /\d/.test(ch));
/** The text with every whole-word copy of the word gapped too, e.g. a "(Zimmer)" echo after the gap */
function gapRepeats(text: string, word: string): string {
  if (!word) return text;
  const lower = text.toLowerCase();
  const target = word.toLowerCase();
  let out = '';
  let at = 0;
  for (let i = lower.indexOf(target); i !== -1; i = lower.indexOf(target, at)) {
    const end = i + target.length;
    if (isWordChar(text[i - 1]) || isWordChar(text[end])) {
      out += text.slice(at, end);
    } else {
      out += text.slice(at, i) + GAP;
    }
    at = end;
  }
  return out + text.slice(at);
}

/** A review question's own state beside its quiz's, kept with an answered quiz (LYR-165) */
interface QuestionState {
  key: string;
  hints: number;
  pickSwitched: boolean;
  /** A speaking gap quiz's hints taken, by name (LYR-201) */
  sayHints?: SayHint[];
  /** "I can't say it" was tapped: the word shows and plays, to be said after hearing it */
  cantSay?: boolean;
  /** The say-it row after a right answer (LYR-205), and Say the whole line under it */
  sayIt?: SayItState | null;
  /** The same as it was once the points earned there were written: what a reload brings back (LYR-417) */
  sayItSaved?: SayItState | null;
}

/** A speaking gap quiz's hints (LYR-201): meanings over the line's words, the translation, then the meaning highlighted in it */
type SayHint = 'meanings' | 'reveal' | 'highlight';
const SAY_HINT_LABELS: Record<SayHint, string> = { meanings: 'Show meanings', reveal: 'Show translation', highlight: 'Highlight in translation' };
const SAY_HINT_ICONS: Record<SayHint, string> = { meanings: 'text-outline', reveal: 'bulb-outline', highlight: 'color-wand-outline' };

/** Which time the word at `start` comes up in the line, counting whole-word copies */
function occurrenceAt(line: string, word: string, start: number): number {
  const at = findWordOccurrences(line, word).findIndex(([s]) => s === start);
  return at >= 0 ? at + 1 : 1;
}

/** One of a speaking gap quiz's hints, drawn by the shared HintButton (LYR-201) */
function SayHintButton({ hint, used, costs, onPress }: { hint: SayHint; used: boolean; costs: boolean; onPress: () => void }) {
  return <HintButton icon={SAY_HINT_ICONS[hint]} label={SAY_HINT_LABELS[hint]} used={used} costs={costs} onPress={onPress} />;
}

/** One of a speaking quiz's actions in their shared box: I don't remember, I can't say it, Can't use the mic (LYR-201) */
function SayAction({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <BusyTouchable spinnerColor={Colors.textSecondary} onPress={onPress} hitSlop={4} style={styles.sayAction} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon as any} size={18} color={Colors.textSecondary} />
      <Text style={styles.sayActionText}>{label}</Text>
    </BusyTouchable>
  );
}

/** The same options in another order, so a retried word isn't answered from where it was */
function reshuffle(quiz: Quiz): Quiz {
  const order = shuffle(quiz.options.map((_, i) => i));
  return { options: order.map((i) => quiz.options[i]), answerIndex: order.indexOf(quiz.answerIndex) };
}

/** The languages of the items, the one of the most recently opened song first */
function languagesByRecency(codes: string[]): string[] {
  const rank = new Map<string, number>();
  for (const song of useStore.getState().songs) {
    const lang = song.originalLanguages?.[0];
    if (lang) rank.set(lang, Math.max(rank.get(lang) ?? 0, song.lastOpenedAt ?? 0));
  }
  const recency = (lang: string) => rank.get(lang) ?? rank.get(getLanguageNameFromCode(lang) ?? '') ?? 0;
  return [...new Set(codes)].sort((a, b) => recency(b) - recency(a));
}


/** The label over the Newest | Oldest switch of the review picker's Prioritize section */
const SAVED_LABEL = 'Recently saved';
const NO_GOALS: Record<string, number> = {};
const NO_HIDDEN: string[] = [];
const PER_LANGUAGE_PRESETS = [1, 3, 5, 10, 20];

/** A slider from 1 to max: linear up to LINEAR_SLIDER_MAX, above that steps grow the further right it goes, so small counts are easy to hit */
function LogSlider({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  return (
    <SliderTrack
      style={{ alignSelf: 'stretch' }}
      position={sliderPositionOf(value, max)}
      onSlide={(t) => onChange(sliderValueAt(t, max))}
      label="Words per language"
      min={1}
      max={max}
      value={value}
    />
  );
}

/** One word from each language in turn, so any first N words are an equal mix of the languages */
function interleaveLanguages(items: ReviewItem[], languages: string[]): ReviewItem[] {
  const lists = languages.map((l) => items.filter((i) => i.entry.language === l));
  const out: ReviewItem[] = [];
  for (let n = 0; out.length < items.length; n++) {
    for (const list of lists) if (n < list.length) out.push(list[n]);
  }
  return out;
}

/** Back to setup from a review carried on after a reload, or to the next level: the setup the app opens with, for the words due now */
function setupAfterResume() {
  const setup = getHostedReview()?.setup?.();
  if (setup) startReview(setup);
  else endReview();
}

/** The last due tally over the saved words, for a minute or until they change (LYR-177) */
let tallyKept: { words: readonly WordEntry[]; excluded: unknown; at: number; tally: SkillTally } | null = null;
const TALLY_KEPT_MS = 60_000;
export function keptDueTally(words: readonly WordEntry[], excluded: unknown, now = Date.now()): SkillTally | null {
  return tallyKept && tallyKept.words === words && tallyKept.excluded === excluded && now - tallyKept.at < TALLY_KEPT_MS ? tallyKept.tally : null;
}
function dueTallyKept(words: WordEntry[], excluded: Parameters<typeof isLanguageExcluded>[0]): SkillTally {
  const now = Date.now();
  const tally = dueTally(words, now, (l) => isLanguageExcluded(excluded, l));
  tallyKept = { words, excluded, at: now, tally };
  return tally;
}

/** Asks which language to review first when the due words are in more than one, then the session */
export default function ReviewSession(props: ReviewSessionProps) {
  usePerfRender('Review picker');
  const byLanguage = !!props.wordsForLanguage && !!props.dueTotals;
  const languages = useMemo(
    () => languagesByRecency(props.dueTotals ? Object.keys(props.dueTotals) : props.dueItems.map((i) => i.entry.language)),
    [props.dueItems, props.dueTotals, byLanguage]
  );
  // Each language's CEFR level, shown beside its due count
  const allWords = useStoreWhileShown((s) => s.words);
  const knownLists = useStore((s) => s.knownLists);
  // Languages ticked for this review; none to start with
  const [ticked, setPicked] = useState<string[] | null>(null);
  // A setup with no quiz built yet (Books', every due word in Songs' Learn) always asks, even for one
  // language: its quizzes are built for the count picked, not for every due word (LYR-290)
  const setupFirst = setupOnly({ byLanguage, builtItems: props.dueItems.length });
  // Each alphabet course's letters have a row of their own, ticked apart from the words (LYR-611), unless switched off (LYR-636)
  const letters = useLetters();
  const [russianShown] = useShowsLetters(RUSSIAN, letters);
  const [koreanShown] = useShowsLetters(KOREAN, letters);
  const courses = props.wordFilter ? [] : [...(russianShown ? [RUSSIAN] : []), ...(koreanShown ? [KOREAN] : [])];
  const showLetters = courses.length > 0;
  const courseFor = (language: string) => courses.find((c) => c.id === languageKey(language));
  // Their languages ask too, even alone: the letters have their row in the setup (LYR-611)
  const forLetters = !props.startSize && languages.some((l) => courseFor(l));
  // A setup with one language starts with it ticked
  const pickedSel = ticked ?? ((setupFirst || forLetters) && languages.length === 1 ? languages : []);
  const [sizePick, setSizePick] = useState<number>(10);
  const [perLanguage, setPerLanguage] = useState<number>(5);
  // What comes first in the review, kept for next time
  const [storedPriority, setPriority] = usePersistedState<StoredReviewPriority>(REVIEW_PRIORITY_KEY, DEFAULT_REVIEW_PRIORITY, isReviewPriority);
  const priority = normalizeReviewPriority(storedPriority);
  // Common needs a frequency list (vocabTest.ts); with none for any language here it isn't offered
  const firsts = REVIEW_FIRSTS.filter((key) => key !== 'common' || languages.some(hasVocabTest));
  // Kept as Common but no list here: the review goes by Missed
  const most = firsts.includes(priority.most) ? priority.most : 'missed';
  // Which skills' quizzes are asked, kept for next time; all four to start with
  const [skillsPicked, setSkillsPicked] = usePersistedState('@lyricsionary_review_skills', DEFAULT_REVIEW_SKILLS, isReviewSkills);
  const skills = skillFilter(skillsPicked);
  const [started, setStarted] = useState<{ items: ReviewItem[]; size: number; building?: { done: number; total: number } } | null>(null);
  const [lettersTicked, setLettersTicked] = useState<AlphabetId[]>([]);
  // The letters' round, asked before the words; and how the last one went, shown on the words' Review done
  const [letterRound, setLetterRound] = useState<{ due: DueLetter[]; words: boolean } | null>(null);
  const [lettersDone, setLettersDone] = useState<{ results: LetterResult[]; startedAt: number } | null>(null);
  // Which start the quizzes being built belong to, so going back to the choice stops them
  const startToken = useRef(0);
  // The quizzes of the picked words are built a few at a time, so the button can show how far it is
  const [building, setBuilding] = useState<{ done: number; total: number } | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  // Only while the choice shows: during the quizzes it counted every saved word again on each answer
  const askSetup = reviewAsksSetup({ languages: languages.length, byLanguage, builtItems: props.dueItems.length }) || forLetters;
  const choosing = askSetup && !started;
  // The words the counts are of
  const poolWords = useMemo(() => (props.wordFilter ? allWords.filter(props.wordFilter) : allWords), [allWords, props.wordFilter]);
  // The ticked skill's level, or the average of several
  const levels = useMemo(
    () => (choosing ? Object.fromEntries(languages.map((l) => [l, cefrOfSkills(allWords, l, skillsPicked, knownLists)])) : {}),
    [choosing, languages, allWords, knownLists, skillsPicked]
  ) as Record<string, CefrProgress>;
  // Each language's due count from the saved words as they are now: a sync (or a review elsewhere) can
  // change them after this review was opened with its counts
  const excludedLanguages = useStore((s) => s.excludedLanguages);
  // Which skills each due word could be asked about, worked out once: before, every skill toggle went
  // through every saved word's quiz types again to count them, which held the tap up (LYR-160)
  // The tally over every saved word took over a second on a phone with 1,880 words, and held the picker up
  // when the app opens on it (LYR-177): the picker draws first with the counts it was opened with, and the
  // tally comes a frame later (kept, so the picker drawn again as Learn changes layout doesn't redo it)
  const [savedTally, setSavedTally] = useState<SkillTally | null>(() => (props.dueTotals ? keptDueTally(poolWords, excludedLanguages) : null));
  useEffect(() => {
    if (!choosing || !props.dueTotals) return;
    const kept = keptDueTally(poolWords, excludedLanguages);
    if (kept) return setSavedTally(kept);
    // Another set of words: the last set's counts don't stand for it
    if (props.wordFilter) setSavedTally(null);
    let live = true;
    void afterPaint(() => {
      if (live) setSavedTally(dueTallyKept(poolWords, excludedLanguages));
    });
    return () => {
      live = false;
    };
  }, [choosing, props.dueTotals, poolWords, excludedLanguages]);
  const itemsTally = useMemo(
    () => (choosing && !props.dueTotals ? tallyBySkills(props.dueItems.map((i) => i.entry), Date.now()) : null),
    [choosing, props.dueTotals, props.dueItems]
  );
  const tally = !choosing ? null : props.dueTotals ? savedTally : itemsTally;
  // A toggle only adds up the tally's numbers for the ticked skills
  const tallied = useMemo(() => (tally ? countsForSkills(tally, skills) : null), [tally, skillsPicked]); // eslint-disable-line react-hooks/exhaustive-deps
  const liveDue = props.dueTotals ? tallied : null;
  // Each language's streak and today's goal (LYR-370), a frame after the picker shows: they go through every answer of its words
  const [streakGoals] = usePersistedState<Record<string, number>>(STREAK_GOALS_KEY, NO_GOALS, isStreakGoals);
  const [hiddenStreaks] = usePersistedState<string[]>(HIDDEN_STREAKS_KEY, NO_HIDDEN, isHiddenStreaks);
  const [goals, setGoals] = useState<Record<string, LanguageGoal> | null>(null);
  const [answeredToday, setAnsweredToday] = useState<WordEntry[]>([]);
  useEffect(() => {
    if (!choosing || !languages.length) return;
    let live = true;
    void afterPaint(() => {
      if (!live) return;
      const now = Date.now();
      setAnsweredToday(poolWords.filter((w) => countsToday(w, now) && canReview(w)));
      setGoals(languageGoals([...allWords, ...letterStreakWords(letters)], languages, streakGoals, hiddenStreaks, now));
    });
    return () => {
      live = false;
    };
  }, [choosing, languages, allWords, poolWords, streakGoals, hiddenStreaks, letters]);
  // Counted for the ticked skills, as the due counts they are taken from are
  const answeredDue = useMemo(
    () => answeredDueCounts(answeredToday, languages, skills, Date.now()),
    [answeredToday, languages, skillsPicked] // eslint-disable-line react-hooks/exhaustive-deps
  );
  // The rows' levels: a review can go for the nearest one's next step (LYR-591)
  const stepLevels = useMemo(() => (choosing && props.dueTotals && skillsPicked.length ? Object.values(levels) : null), [choosing, !!props.dueTotals, !!skillsPicked.length, levels]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextLevels = useNextLevels(stepLevels, allWords, poolWords);
  // Which of the two buttons is building its review
  const [startingGoal, setStartingGoal] = useState(false);
  const insets = useSafeAreaInsets();
  // The skills and the order fold into one line, shut each time the setup shows (LYR-652)
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [setupWidth, setSetupWidth] = useState(0);
  // The choice shows again (first time or back from the done screen): Learn hides the song header for it
  useEffect(() => {
    // Not for a review carried on after a reload: it shows its quiz at once, and this would hide its song's names
    if (!started && askSetup && !props.resume && !props.toSetup && !props.onDone) props.onStatus?.({ index: 0, total: 0, finished: false, label: 'Review' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started]);
  // A review carried on after a reload, or to the next level, goes back to the usual setup (the one the app opens with), not to a count of its own words
  if (props.resume || props.toSetup) return <LanguageReview {...props} skills={getHostedReview()?.skills} onChoose={setupAfterResume} />;
  if (props.onDone) return <LanguageReview {...props} onChoose={props.onDone} />;
  if (!askSetup) return <LanguageReview {...props} />;
  if (started && !letterRound) {
    return (
      <LanguageReview
        {...props}
        dueItems={started.items}
        skills={skills}
        startSize={started.size}
        building={started.building}
        letterRound={lettersDone ?? undefined}
        onChoose={() => {
          startToken.current++;
          setStarted(null);
          setLettersDone(null);
        }}
      />
    );
  }

  const counts: Record<string, number> = Object.fromEntries(
    languages.map((l) => [l, liveDue ? liveDue[l] ?? 0 : props.dueTotals?.[l] ?? tallied?.[l] ?? 0])
  );
  // A language with nothing due can't be ticked, counted or started (LYR-199)
  const picked = pickedSel.filter((l) => counts[l] > 0);
  const fresh = showLetters && skillsPicked.length ? typedInWords(allWords) : {};
  const dueBy = Object.fromEntries(
    courses.map((alphabet) => [alphabet.id, skillsPicked.length ? dueLetters(letters, Date.now(), { alphabet, skills, ear: hasAlphabetVoice(alphabet), fresh }) : []])
  ) as Partial<Record<AlphabetId, DueLetter[]>>;
  // The ticked courses' due letters, one course after another
  const due = courses.flatMap((c) => (lettersTicked.includes(c.id) ? dueBy[c.id]! : []));
  const lettersOn = due.length > 0;
  // No ticked skill means nothing to ask, so Start review is off
  const canStart = (picked.length > 0 || lettersOn) && skillsPicked.length > 0;
  const total = picked.reduce((sum, l) => sum + counts[l], 0);
  // One language: 5, 10, 20, All. Several: the count is per language, so 3 of 3 languages is 9 words
  const multi = picked.length > 1;
  const maxPer = Math.max(1, ...picked.map((l) => counts[l]));
  const perEach = Math.min(perLanguage, maxPer);
  // The slider's quick picks under it, up to the most there is
  const tickMax = multi ? maxPer : total;
  const ticks = tickMax ? [...(multi ? PER_LANGUAGE_PRESETS : REVIEW_SIZES).filter((n) => n < tickMax), tickMax] : multi ? PER_LANGUAGE_PRESETS : REVIEW_SIZES;
  const shown = multi ? perEach : Math.min(sizePick, total);
  const share: Record<string, number> = Object.fromEntries(picked.map((l) => [l, multi ? Math.min(perEach, counts[l]) : 0]));
  const size = multi ? picked.reduce((sum, l) => sum + share[l], 0) : shown;
  if (!multi) {
    for (let left = size, progress = true; left > 0 && progress; ) {
      progress = false;
      for (const l of picked) {
        if (left > 0 && share[l] < counts[l]) { share[l]++; left--; progress = true; }
      }
    }
  }
  const toggle = (lang: string) => {
    if (!counts[lang]) return;
    setPicked(pickedSel.includes(lang) ? pickedSel.filter((l) => l !== lang) : [...pickedSel, lang]);
  };
  // Only a step that can be reached now has its card (LYR-680)
  const offered = nextLevels ? offeredLevel(Object.values(nextLevels).filter((n) => nextLevelKind(n) === 'reach'), picked) : undefined;
  const goalWords = goals && skillsPicked.length ? goalRound(languages, picked, goals, counts, answeredDue) : null;
  // Start review asks the count picked; the goal button only what's left of today's goals, in words not answered yet today
  const confirm = async (goal?: GoalRound) => {
    const langs = goal ? Object.keys(goal.words) : picked;
    const ask = goal ? goal.words : share;
    const total = goal ? goal.total : size;
    // Ticked letters are asked first; the words follow as picked
    if (!goal && lettersOn && !lettersDone) {
      if (canStart && !building) setLetterRound({ due, words: total > 0 });
      if (!total) return;
    }
    if ((!goal && !canStart) || !total || building) return;
    setStartingGoal(!!goal);
    setBuilding({ done: 0, total });
    const now = Date.now();
    const suits = (w: WordEntry) => !goal || !countsToday(w, now);
    const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    await tick();
    const state = useStore.getState();
    if (byLanguage) {
      // The first quiz is built now and shows at once; the rest are built one at a time behind it, in
      // the same order the review would have taken them (languages in turn, each in Prioritize order)
      await songModeOn();
      const counts = new Map();
      const queues = langs.map((l) => {
        const listed = stillDueIn(props.wordsForLanguage!(l), state.words, Date.now(), skills);
        const ordered = prioritizeItems(listed.filter(suits).map((entry) => ({ entry })), { ...priority, most }, state.songs, state.words).map((o) => o.entry);
        const items = reviewItems(ordered, state.words, Math.random, counts, state.songs, undefined, { keepOrder: true, skills });
        return { items, left: goal ? ask[l] : Infinity };
      });
      const next = (): ReviewItem | undefined => {
        while (queues.length) {
          const q = queues.shift()!;
          const r = q.items.next();
          if (r.done) continue;
          if (--q.left > 0) queues.push(q);
          return r.value;
        }
        return undefined;
      };
      const first = next();
      setBuilding(null);
      if (!first || !mounted.current) return;
      const token = ++startToken.current;
      let done = 1;
      setStarted({ items: [first], size: total, building: total > 1 ? { done, total } : undefined });
      if (total <= 1) return;
      const step = () => {
        if (!mounted.current || startToken.current !== token) return;
        const item = next();
        if (item) done++;
        const more = !!item && done < total;
        setStarted((prev) =>
          prev && startToken.current === token
            ? { ...prev, items: item ? [...prev.items, item] : prev.items, building: more ? { done, total } : undefined }
            : prev
        );
        if (more) setTimeout(step, 40);
      };
      setTimeout(step, 300);
      return;
    }
    // Words no longer due since the review opened (e.g. answered on another device and synced) are left out
    const stillDue = liveDue ? new Set(dueWords(state.words, Date.now(), state.words, skills).map((w) => w.id)) : null;
    const items = props.dueItems.filter((i) => langs.includes(i.entry.language) && suits(i.entry) && (!stillDue || stillDue.has(i.entry.id)) && (!skills || dueTypes(i.entry, Date.now(), skills).length > 0));
    const ordered = prioritizeItems(items, { ...priority, most }, state.songs, state.words);
    await songModeOn();
    if (skills) {
      // The listed quizzes were planned for any skill, so each word's quiz is made again from the ticked ones
      const counts = new Map();
      const made = langs.flatMap((l) => {
        const entries = ordered.filter((o) => o.entry.language === l).map((o) => o.entry);
        const gen = reviewItems(entries, state.words, Math.random, counts, state.songs, undefined, { keepOrder: true, skills });
        const out: ReviewItem[] = [];
        for (let r = gen.next(); !r.done && out.length < ask[l]; r = gen.next()) out.push(r.value);
        return out;
      });
      setBuilding(null);
      const chosenSkilled = groupBySong(interleaveLanguages(made, langs));
      setStarted({ items: chosenSkilled, size: chosenSkilled.length });
      return;
    }
    const mixed = interleaveLanguages(ordered, langs);
    const taken: Record<string, number> = {};
    const wanted = goal ? mixed.filter((i) => (taken[i.entry.language] = (taken[i.entry.language] ?? 0) + 1) <= ask[i.entry.language]) : mixed;
    const chosen = groupBySong(pickReviewItems(wanted, total));
    // Each quiz is made when it comes up (the review rebuilds a word's quiz as it shows it), so the first one starts at once
    setBuilding(null);
    setStarted({ items: chosen, size: chosen.length });
  };
  if (letterRound) {
    const leave = () => {
      startToken.current++;
      setStarted(null);
      setLetterRound(null);
      setLettersDone(null);
    };
    return (
      <Shell inline={props.inline} onRequestClose={leave} isWide={props.isWide}>
        <LetterRound
          due={letterRound.due}
          wordsAfter={letterRound.words}
          onClose={leave}
          onStatus={(at, total) => props.onStatus?.({ index: at, total, finished: at >= total, label: at >= total ? 'Review done' : `Letter ${at + 1} of ${total}` })}
          onFinish={(results, startedAt) => {
            // With words to follow, they're built by now or show as they're built
            setLettersDone(letterRound.words ? { results, startedAt } : null);
            setLetterRound(null);
          }}
        />
      </Shell>
    );
  }
  // Ticked with every skill off, Start review shows dimmed rather than not at all
  const somethingTicked = picked.length > 0 || lettersOn;
  const optionsLabel = setupOptionsLabel(skillsPicked, most, priority.saved);
  // Wide enough: the languages on the left and everything else beside them, with nothing folded or docked (LYR-652)
  const columns = setupWidth >= SETUP_COLUMNS_MIN;
  const lettersRow = (alphabet: Alphabet, divider: boolean) => (
    <LettersReviewRow
      alphabet={alphabet}
      due={dueBy[alphabet.id]?.length ?? 0}
      on={lettersTicked.includes(alphabet.id)}
      onToggle={() => setLettersTicked((ids) => (ids.includes(alphabet.id) ? ids.filter((id) => id !== alphabet.id) : [...ids, alphabet.id]))}
      divider={divider}
    />
  );
  const languageList = (
    <>
      {!languages.length && !showLetters && !!props.emptyText && (
        <Text style={[styles.sizeHint, { textAlign: 'center', paddingVertical: 24 }]}>{props.emptyText}</Text>
      )}
      <View style={styles.languageList}>
        {languages.map((lang, i) => {
          const none = !counts[lang];
          const on = !none && picked.includes(lang);
          const name = getLanguageNameFromCode(lang) ?? lang;
          // On a phone a language's details show once it's ticked; in two columns there's room for all of them
          const detailed = columns || on;
          const streakLine = !hiddenStreaks.includes(languageKey(lang));
          return (
            <React.Fragment key={lang}>
            <TouchableOpacity
              style={[styles.languageRow, i > 0 && styles.languageRowDivider, on && styles.languageRowOn, none && { opacity: 0.35 }]}
              onPress={() => toggle(lang)}
              disabled={none}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: none }}
              accessibilityLabel={`${name}, ${counts[lang]} due`}
            >
              <LevelRowHead
                progress={levels[lang]}
                action={<NextLevelAction progress={levels[lang]} next={nextLevels?.[nextLevelKey(levels[lang])]} source={props.source} />}
              />
              <View style={styles.languageUnder}>
                <View style={styles.languageTexts}>
                  <Collapse open={detailed}>
                    <LevelRowTexts progress={levels[lang]} />
                  </Collapse>
                  {streakLine && <GoalLine goal={goals?.[lang]} />}
                </View>
                {/* "5 / 51 due": how many of the language's due words this review asks */}
                {/* Level with the quizzes line when the details show, with the streak line when they don't */}
                <View style={[styles.languageDue, detailed && streakLine && { marginBottom: GOAL_LINE_HEIGHT }]}>
                  <Text style={[styles.dueCount, { marginLeft: 0 }]}>
                    {on && <Text style={[styles.toReview, { fontSize: 13 }]}>{`${share[lang]} / `}</Text>}
                    {`${counts[lang].toLocaleString('en-US')} due`}
                  </Text>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? Colors.primaryLight : Colors.textMuted} />
                </View>
              </View>
            </TouchableOpacity>
            {courseFor(lang) && lettersRow(courseFor(lang)!, true)}
            </React.Fragment>
          );
        })}
        {courses
          .filter((c) => !languages.some((l) => languageKey(l) === c.id))
          .map((c, i) => <React.Fragment key={c.id}>{lettersRow(c, languages.length > 0 || i > 0)}</React.Fragment>)}
      </View>
    </>
  );
  const nextLevel = (gap: number) => (
    <NextLevelStrip next={offered} working={!nextLevels} wanted={!!props.dueTotals && languages.length > 0 && skillsPicked.length > 0} source={props.source} gap={gap} />
  );
  const skillOptions = (
    <View style={styles.priorityCard}>
      <Text style={styles.sectionLabel}>Skills</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        {SKILLS.map((skill) => {
          const on = skillsPicked.includes(skill);
          return (
            <TouchableOpacity
              key={skill}
              style={[styles.skillChip, on && ui.tileOn]}
              onPress={() => setSkillsPicked(toggleSkill(skillsPicked, skill))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={SKILL_NAMES[skill]}
            >
              <Ionicons name={SKILL_ICONS[skill] as any} size={18} color={on ? Colors.primaryLight : Colors.textMuted} />
              <Text style={[styles.skillChipText, on && { color: Colors.text }]} numberOfLines={1}>{SKILL_NAMES[skill]}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
  const orderOptions = (
    <View style={[styles.priorityCard, styles.priorityRowCard]}>
      <View style={styles.priorityGroup}>
        <Text style={styles.sectionLabel}>{PRIORITIZE_LABEL}</Text>
        <TabSwitch
          selected={most}
          compact
          onSelect={(key) => setPriority({ ...priority, most: key })}
          options={firsts.map((key) => ({ key, label: FIRST_LABELS[key], accessibilityLabel: `Most ${key}` }))}
        />
      </View>
      <View style={styles.priorityGroup}>
        <Text style={styles.sectionLabel}>{SAVED_LABEL}</Text>
        <TabSwitch
          selected={priority.saved}
          compact
          onSelect={(key) => setPriority({ ...priority, saved: key })}
          options={(['newest', 'oldest'] as const).map((key) => ({ key, label: key === 'newest' ? 'Newest' : 'Oldest', accessibilityLabel: `${key === 'newest' ? 'Newest' : 'Oldest'} saved first` }))}
        />
      </View>
    </View>
  );
  const count = (
    <Collapse open={picked.length > 0 || lettersOn}>
      <View style={styles.count}>
        {picked.length === 0 ? (
          <Text style={[styles.countLabel, { textAlign: 'right' }]}>
            {'Total: '}
            <Text style={styles.countTotal}>{startCountLabel(0, due.length)}</Text>
          </Text>
        ) : (
          <>
            <View style={styles.countHeader}>
              <Text style={styles.countLabel}>
                {multi ? 'Each language ' : 'How many'}
                {multi && <Text style={styles.countTotal}>{`× ${picked.length}`}</Text>}
              </Text>
              <Text style={styles.countLabel}>
                {'Total: '}
                <Text style={styles.countTotal}>{startCountLabel(size, lettersOn ? due.length : 0)}</Text>
              </Text>
            </View>
            <LogSlider value={multi ? perEach : Math.max(1, shown)} max={multi ? maxPer : Math.max(1, total)} onChange={multi ? setPerLanguage : setSizePick} />
            <View style={styles.ticks}>
              {ticks.map((s) => {
                const sel = s === (multi ? perEach : shown);
                return (
                  <TouchableOpacity
                    key={s}
                    style={[styles.tick, sel && styles.tickOn]}
                    onPress={() => (multi ? setPerLanguage(s) : setSizePick(s))}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityState={{ selected: sel }}
                    accessibilityLabel={multi ? `Review ${s} of each language` : `Review ${s}`}
                  >
                    <Text style={[styles.tickText, sel && { color: Colors.white }]}>{s.toLocaleString('en-US')}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </View>
    </Collapse>
  );
  // With a goal left to finish, that is the main button: over Start review, or beside it once a language is ticked (LYR-370)
  const startButtons = (alwaysStart: boolean) => (
    <View style={goalWords && canStart ? styles.startRow : styles.startColumn}>
      {goalWords && (
        <GoalButton round={goalWords} beside={canStart} busy={!!building && startingGoal} disabled={!!building} onPress={() => void confirm(goalWords)} />
      )}
      {(alwaysStart || somethingTicked) && (
        <TouchableOpacity
          style={[styles.button, !!goalWords && styles.outlineButton, styles.startButton, !!goalWords && canStart && styles.startBeside, (!canStart || !!building) && { opacity: 0.4 }]}
          disabled={!canStart || !!building}
          onPress={() => void confirm()}
          accessibilityRole="button"
          accessibilityLabel="Start review"
          accessibilityState={{ disabled: !canStart }}
        >
          {building && !startingGoal ? (
            <ActivityIndicator size="small" color={goalWords ? Colors.primaryLight : Colors.white} />
          ) : (
            <Text style={goalWords ? styles.outlineText : styles.buttonText}>Start review</Text>
          )}
          {canStart && !(building && !startingGoal) && (
            <Text style={[styles.startCount, !goalWords && { color: Colors.white }]}>{startCountLabel(size, lettersOn ? due.length : 0)}</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
  return (
    <Shell inline={props.inline} onRequestClose={props.onClose} isWide={props.isWide}>
          {/* Inline, the song header is hidden while this shows, so the title sits right under the top edge */}
          <View style={[styles.header, { marginBottom: -6 }, props.inline && { marginTop: -12 }]}>
            <Text style={styles.title}>Choose languages to review</Text>
            {/* A dialog would stay over the history, so only the inline review (Learn) offers it */}
            {props.inline && <HistoryButton onPress={openReviewHistory} />}
            {!props.inline && (
              <TouchableOpacity {...shortcut('A')} onPress={props.onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close review">
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
          <View style={[props.inline ? styles.inlineBody : styles.languageScroll, props.isWide && !setupWidth && { opacity: 0 }]} onLayout={(e) => setSetupWidth(e.nativeEvent.layout.width)}>
            {columns ? (
              <View style={styles.setupColumns}>
                <ScrollView style={styles.setupColumn}>{languageList}</ScrollView>
                <ScrollView style={styles.setupColumn} contentContainerStyle={{ paddingBottom: 8 }}>
                  {nextLevel(6)}
                  {skillOptions}
                  <View style={{ marginTop: 6 }}>{orderOptions}</View>
                  {count}
                  <View style={{ marginTop: 10 }}>{startButtons(true)}</View>
                </ScrollView>
              </View>
            ) : (
              <>
                <ScrollView style={props.inline ? styles.inlineBody : styles.languageScroll} contentContainerStyle={{ paddingBottom: 8 }}>
                  {languageList}
                  <View style={styles.optionsCard}>
                    <TouchableOpacity
                      style={styles.optionsLine}
                      onPress={() => setOptionsOpen(!optionsOpen)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: optionsOpen }}
                      accessibilityLabel={`Skills and order: ${optionsLabel}`}
                    >
                      <Ionicons name="options-outline" size={20} color={Colors.primaryLight} />
                      <Text style={styles.optionsText}>{optionsLabel}</Text>
                      <Ionicons name={optionsOpen ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.primaryLight} />
                    </TouchableOpacity>
                    <Collapse open={optionsOpen}>
                      <View style={styles.optionsDivider}>{skillOptions}</View>
                      <View style={styles.optionsDivider}>{orderOptions}</View>
                    </Collapse>
                  </View>
                  <View style={{ marginTop: 6 }}>{nextLevel(0)}</View>
                </ScrollView>
                {/* Nothing is docked until there's something to start: then the count and Start review slide up */}
                {count}
                <Collapse open={somethingTicked || !!goalWords}>
                  <View style={{ paddingTop: 8 }}>{startButtons(false)}</View>
                </Collapse>
              </>
            )}
            {!props.inline && <View style={{ height: Math.max(insets.bottom, 48) / 2 + 8 }} />}
          </View>
    </Shell>
  );
}

/** Quizzes made ahead of the one shown in a review that goes on until a level's step (LYR-591), so Next never waits for one */
const QUIZZES_AHEAD = 3;

/** One quiz after another for every due word, then how many were right */
function LanguageReview({ dueItems, onClose, isWide, startSize, past, preview, inline, onStatus, onLineByLine, onChoose, building: growing, skills, resume, wordFilter, onDone, until: startedUntil, letterRound: lettersBefore }: ReviewSessionProps & { letterRound?: { results: LetterResult[]; startedAt: number } }) {
  usePerfRender('Review');
  // A review carried on after a reload: its answers from before, which only its first round counts on from
  const [earlier, setEarlier] = useState<ReviewPast>(past ?? NO_PAST);
  // "Can't speak right now" on a Bonus Speaking card: none is offered again while this review is open, nor after
  // a reload carries it on (LYR-671)
  const [noSayBonus, setNoSayBonus] = useState(!!past?.noSayBonus);
  const keptPast = noSayBonus ? { ...earlier, noSayBonus: true } : earlier;
  const doneBefore = earlier.results.length;
  // The missed words already asked once more before it, and every quiz answered before it
  const retriedBefore = earlier.retried?.length ?? 0;
  const answersBefore = answeredBefore(earlier);
  const letterRound = lettersBefore ?? earlier.letters;
  // Asks how many first when more words are due than the smallest session
  const [session, setSession] = useState<ReviewItem[] | null>(() =>
    // A review carried on after a reload asks its words in the order they were left in, not shuffled again
    resume && startSize
      ? dueItems
      : startSize
      ? groupBySong(pickReviewItems(dueItems, startSize))
      : dueItems.length <= REVIEW_SIZES[0]
        ? groupBySong(pickReviewItems(dueItems, dueItems.length))
        : null
  );
  // Reloaded while the first quiz's result was showing (LYR-165): it comes back answered, counted once
  const [resumed] = useState(() => {
    const first = resume && startSize ? dueItems[0] : undefined;
    const answer = resumedAnswerOf(first);
    return first && answer ? { item: first, answer, key: `${first.entry.id}-f` } : null;
  });
  const insets = useSafeAreaInsets();
  const words = useStore((s) => s.words);
  // The first answer's Top #n needs every song's words counted; do it now, in small steps
  useWarmWordRanking();
  // The quizzes of a picked count are made a few at a time, so the dialog can show how far it is
  const [building, setBuilding] = useState<{ done: number; total: number } | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  // The count picked, which "more words" asks again even when fewer quizzes could be made
  const [pickedSize, setPickedSize] = useState(0);
  // The saved words as they were when this round started, for the levels Review done moves from
  // A review carried on goes from where it first started, not from where it was left (LYR-682)
  const [startWords] = useState(() => (past?.startedAt !== undefined ? wordsAtStart(words, past.moved ?? {}, past.startedAt) : words));
  const roundStartWords = useRef(startWords);
  const [openedAt] = useState(() => past?.startedAt ?? Date.now());
  const roundStartedAt = useRef(openedAt);
  const beginRound = () => {
    roundStartWords.current = useStore.getState().words;
    roundStartedAt.current = Date.now();
  };
  const startSession = async (size: number) => {
    if (building) return;
    setPickedSize(size);
    setEarlier(NO_PAST);
    beginRound();
    await songModeOn();
    const picked = groupBySong(pickReviewItems(dueItems, size));
    setBuilding({ done: 0, total: picked.length });
    const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    await tick();
    setBuilding(null);
    setSession(picked);
  };
  useEffect(() => setStudyLanguage(dueItems[0]?.entry.language ?? past?.languages?.[0]), [dueItems]); // eslint-disable-line react-hooks/exhaustive-deps
  // Trying one quiz type: a round of 5 words that counts like any review
  const [typePicker, setTypePicker] = useState(false);
  const [typeCount, setTypeCount] = useState(1);
  const [typeNote, setTypeNote] = useState<string | null>(null);
  const language = dueItems[0]?.entry.language ?? session?.[0]?.entry.language;
  const tryType = (type: (typeof QUIZ_TYPES)[number]) => {
    const picked = buildTypeItems(type, language!, words, useStore.getState().songs, typeCount);
    if (!picked.length) return setTypeNote(`No ${getLanguageNameFromCode(language!) ?? language} words suit "${type.label}" yet`);
    setTypeNote(null);
    setTypePicker(false);
    endUntil();
    setEarlier({ ...NO_PAST, seen: seenSoFar() });
    beginRound();
    setRetries([]);
    setIndex(0);
    setAnswers([]);
    setPartials({});
    setSession(picked);
  };
  // Reach A0.1 (LYR-591): the round goes on with the next due word until the step is reached; one started after it is a usual one
  const [until, setUntil] = useState<LevelTarget | undefined>(startedUntil);
  // Whether due words may be left for it; while they are, the round isn't over and a missed word waits to be asked again
  // Carried on with only missed words left: its due words were all asked
  const [untilMore, setUntilMore] = useState(!!startedUntil && (!past || dueItems.length > 0));
  // The words answered before it was carried on aren't asked again by it
  const [wordsBefore] = useState(() => askedWordIds(past?.asked ?? []));
  // The most it can ask: with too few due words for the step, it ends when they do
  const [untilMost] = useState(() => (startedUntil ? dueItems.length + levelQuizWords(startedUntil, new Set([...wordsBefore, ...dueItems.map((d) => d.entry.id)]), wordFilter).length : 0));
  const untilQuizzes = useRef<Generator<ReviewItem> | null>(null);
  const nextUntilQuiz = (): ReviewItem | undefined => {
    if (!until || !untilMore) return undefined;
    untilQuizzes.current ??= levelQuizzes(until, new Set([...doneIds, ...(session ?? []).map((s) => s.entry.id)]), wordFilter);
    const next = untilQuizzes.current.next();
    if (!next.done) return next.value;
    setUntilMore(false);
    return undefined;
  };
  const endUntil = () => {
    setUntil(undefined);
    setUntilMore(false);
  };
  // Words from earlier sessions of this review, which "more" skips
  const [doneIds, setDoneIds] = useState<Set<string>>(wordsBefore);
  const remaining = dueItems.filter((d) => !doneIds.has(d.entry.id) && !session?.some((s) => s.entry.id === d.entry.id));
  // A quiz dropped (its line set to another language, or a voice quiz the mic can't answer): another word
  // of the same language takes its place, so the review's total and each language's count stay the same
  const skipQuiz = () => swapQuiz(index);
  const swapQuiz = (at: number) => {
    const language = items[at]?.entry.language ?? '';
    const extras = function* () {
      const st = useStore.getState();
      const asked = new Set([...doneIds, ...(session ?? []).map((s) => s.entry.id), ...remaining.map((d) => d.entry.id)]);
      const pool = extraPool(wordFilter ? st.words.filter(wordFilter) : st.words, asked, new Set([language]), (l) => isLanguageExcluded(st.excludedLanguages, l), Date.now(), skills);
      yield* reviewItems(orderExtraWords(pool, st.songs, st.words), st.words, Math.random, new Map(), st.songs, undefined, { keepOrder: true, skills, lines: false });
    };
    const swap = nextUntilQuiz() ?? pickSwapItem(language, remaining, extras);
    setSession((prev) => {
      const next = [...(prev ?? [])];
      if (swap) next[at] = swap;
      else next.splice(at, 1);
      return next;
    });
  };
  // Back to asking how many (or, with several languages, which too)
  const chooseAgain = () => {
    // Left for the setup: a restart opens the setup too, not this review again
    if (inline && !preview) clearReviewProgress();
    if (onChoose) return onChoose();
    endUntil();
    setEarlier(NO_PAST);
    setSession(null);
    setRetries([]);
    setIndex(0);
    setAnswers([]);
    setPartials({});
    setDoneIds(new Set());
  };
  // Nothing due is left: the same number of other saved words (of this round's languages) come next,
  // none asked earlier in this review, and the ones answered in the last few hours last
  const roundLanguages = () => [...new Set([...pastLanguages(earlier).filter(Boolean), ...(session ?? []).map((s) => s.entry.language)])];
  const extraWordsPool = () => {
    if (remaining.length > 0) return [];
    const st = useStore.getState();
    const asked = new Set([...doneIds, ...(session ?? []).map((s) => s.entry.id)]);
    const langs = new Set(roundLanguages());
    return extraPool(wordFilter ? st.words.filter(wordFilter) : st.words, asked, langs, (l) => isLanguageExcluded(st.excludedLanguages, l), Date.now(), skills);
  };
  const roundSize = moreRoundSize((session?.length ?? 0) + doneBefore, startSize ?? 0, pickedSize);
  // Only how many there are: putting them in order reads every song's lines for each word, which held up every
  // answer and every change to a saved word, base forms too (LYR-398)
  const extraCount = useMemo(() => Math.min(roundSize, extraWordsPool().length), [session, lineWordsOf(words), remaining.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const moreCount = remaining.length > 0 ? Math.min(roundSize, remaining.length) : extraCount;
  const startMore = () => {
    let next: ReviewItem[];
    // Mixed like the first round, so every language of it gets its pill again
    const roundLangs = roundLanguages();
    const mix = (list: ReviewItem[]) => interleaveLanguages(list, [...new Set([...roundLangs, ...list.map((i) => i.entry.language)])]);
    if (remaining.length > 0) next = groupBySong(pickReviewItems(mix(remaining), moreCount));
    else {
      const st = useStore.getState();
      const extra = orderExtraWords(extraWordsPool(), st.songs, st.words);
      const langs = roundLangs.filter((l) => extra.some((w) => w.language === l));
      // One quiz from each language in turn, so the split stays equal even when some words of a
      // language can't be quizzed (no usable line); a language that runs out leaves its turns to the others
      const counts = new Map();
      const queues = (langs.length ? langs : [undefined]).map((l) =>
        reviewItems(l ? extra.filter((w) => w.language === l) : extra, st.words, Math.random, counts, st.songs, undefined, { keepOrder: true, skills })
      );
      const made: ReviewItem[] = [];
      while (queues.length && made.length < moreCount) {
        const q = queues.shift()!;
        const r = q.next();
        if (r.done) continue;
        made.push(r.value);
        queues.push(q);
      }
      next = groupBySong(pickReviewItems(made, moreCount));
    }
    setDoneIds((prev) => new Set([...prev, ...(session ?? []).map((s) => s.entry.id)]));
    endUntil();
    setEarlier({ ...NO_PAST, seen: seenSoFar() });
    beginRound();
    setSession(next);
    setRetries([]);
    setIndex(0);
    setAnswers([]);
    setPartials({});
  };
  // Words answered wrong come back once at the end, for practice that isn't saved
  const [retries, setRetries] = useState<ReviewItem[]>(() => [
    ...restoreRetries(past, words),
    ...(resumed && !resumed.answer.correct ? [{ ...resumed.item, resumedAnswer: undefined, quiz: reshuffle(resumed.item.quiz) }] : []),
  ]);
  const firstTries = session ?? [];
  // For another round of this review: every line shown up to the quiz on screen
  const seenSoFar = () => [...(earlier.seen ?? []), ...seenLinesOf(items.slice(0, index + 1))];
  const items = untilMore ? firstTries : [...firstTries, ...retries];
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>(() => (resumed ? [resumed.answer.correct] : []));
  // Which right answers were only partly right (accents off, or hinted), by quiz position, for the bar's colors
  const [partials, setPartials] = useState<Record<number, 'close' | 'hinted'>>(() => (resumed?.answer.partial ? { 0: resumed.answer.partial } : ({} as Record<number, 'close' | 'hinted'>)));
  const lookUpRef = useRef<(() => void) | null>(null);
  // Hidden, not closed, while a Look Up page is open, so Back finds the quiz as it was
  const [hidden, setHidden] = useState(false);
  // The quiz's state, kept while it's hidden, since hiding the dialog unmounts it
  const quizState = useRef<{ key: string; state: any } | null>(resumed ? { key: resumed.key, state: { ...resumed.answer.state, fromReload: true } } : null);
  // The question's own part of an answered quiz (hints taken, a typed quiz switched to picking), kept with it across a reload
  const questionState = useRef<QuestionState | null>(resumed ? { key: resumed.key, hints: resumed.answer.hints ?? 0, pickSwitched: !!resumed.answer.pickSwitched, sayIt: resumed.answer.sayIt, sayItSaved: resumed.answer.sayIt } : null);
  // The screen the review was opened on, which it goes back to before showing again (returnToScreen)
  const homeScreen = useRef<string | undefined>(undefined);
  // Brings it back; one function for this review, so another review's resume isn't cleared when this one closes
  // The asked word's quiz as it is now, for Back from Look up (kept up to date below)
  const shownItem = useRef<ReviewItem | undefined>(undefined);
  const show = useRef(() => {
    // A meaning edited in Look up goes into the answered quiz: its right option is made again from
    // the word as saved now, the options and the pick staying where they were
    const asked = shownItem.current;
    const state = quizState.current?.state;
    if (asked?.kind === 'meaning' && state?.quiz && !asked.lineTyping) {
      const answer = editedMeaning(asked, useStore.getState().words);
      if (answer && !state.quiz.options.includes(answer)) {
        const options = [...state.quiz.options];
        options[state.quiz.answerIndex] = answer;
        quizState.current = { ...quizState.current!, state: { ...state, quiz: { ...state.quiz, options } } };
      }
    }
    returnToScreen(homeScreen.current, () => setHidden(false));
  }).current;
  const stepAside = (reason: ReviewAside = 'lookup') => {
    // Inline in Learn, the review stays where it is: the line's song opens in Song mode, with Quiz to come back
    if (inline && reason === 'song') return;
    homeScreen.current = currentScreenName();
    setReviewResume(show, reason);
    if (!inline) setHidden(true);
  };
  useEffect(() => () => clearReviewResume(show), [show]);
  // Look up: in the right panel when wide (LYR-123), the inline review staying put; a review dialog steps
  // aside until the panel closes. Else it steps aside for Look Up's own screen.
  const lookUp = (asked: LookupParams) => {
    // What's set by hand there isn't earned
    celebrations.disarm();
    // The quiz's line may be a book's sentence: Look up opens on that saved context, not a second one (LYR-408)
    const params = withSavedPlace(asked, useStore.getState().words.find((w) => w.id === asked.wordId)?.contexts);
    if (openWordDetails(params, { beforeScreen: () => stepAside() }) === 'screen' || inline) return;
    stepAside();
    const stop = useEmbeddedLookup.subscribe((state) => {
      if (state.params) return;
      stop();
      resumeReview('lookup');
    });
  };
  const isRetry = index >= firstTries.length;
  // A first try's quiz is built again when it's shown, so a word answered right earlier today, also
  // in this session, isn't one of its wrong options. A retry keeps the options it was missed with.
  const listed: ReviewItem | undefined = items[index];
  // The next quiz is built while the answer is read, so Next only has to show it: building compares
  // every saved word, which held Next back on a phone
  const prebuilt = useRef(new WeakMap<ReviewItem, Quiz>());
  const item = useMemo(
    () => {
      // A quiz carried on after a reload shows as it was built before it
      if (!listed || isRetry || listed.restored) return listed;
      const ready = prebuilt.current.get(listed);
      return { ...listed, quiz: ready ?? perfTime('build quiz on Next', () => rebuildReviewQuiz(listed, useStore.getState().words)) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listed?.entry.id, isRetry, index]
  );
  shownItem.current = item;
  // The sidebar's Quick quiz leaves out what's being asked here, so it gives nothing away (LYR-480)
  useEffect(() => {
    if (!item) return;
    return holdReviewingWords([item.entry.id, ...(item.lineTyping?.graded.map((g) => g.entry.id) ?? [])]);
  }, [item?.entry.id]);
  const answered = answers.length > index;
  // A word an earlier quiz's line showed gets no Quick Bonus
  const seen = useMemo(
    () => [...(earlier.seen ?? []), ...seenLinesOf(items.slice(0, index))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [earlier, index]
  );
  // The reviewed word as the quiz shows it, with this answer's points before they're saved
  const [shown, setShown] = useState<{ entry: WordEntry; quick?: string; mid?: WordEntry } | null>(null);
  const shownEntry = shown?.entry ?? null;
  // What's left to the step, this answer counted at once
  const knownLists = useStore((s) => s.knownLists);
  const countsShown = until && answered && !isRetry && shownEntry?.id === item?.entry.id ? shownEntry : null;
  // Kept past Next, until each answer is saved
  const answeredWords = useRef(new Map<string, WordEntry>());
  if (countsShown) answeredWords.current.set(countsShown.id, countsShown);
  const toStep = useMemo(
    () => (until ? targetProgress(until, withUnsaved(words, answeredWords.current), knownLists) : null),
    [until, countsShown, words, knownLists]
  );
  // Quiz timing: when the shown quiz changes, mark it on screen and drawn
  React.useLayoutEffect(() => {
    if (!item) return;
    perfMark(`quiz committed ${index + 1}`);
    perfMarkPainted('quiz painted');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, item?.entry.id]);
  const upNext: ReviewItem | undefined = answered && index + 1 < firstTries.length ? items[index + 1] : undefined;
  useEffect(() => {
    if (!upNext || prebuilt.current.has(upNext)) return;
    // Right after the answer is drawn, while its result pops in, so it's done long before Next is tapped
    // The word's Wiktionary meanings are read first, so none of them is offered as a wrong answer
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const build = () => {
      if (!cancelled && !prebuilt.current.has(upNext)) prebuilt.current.set(upNext, perfTime('prebuild next quiz', () => rebuildReviewQuiz(upNext, useStore.getState().words)));
    };
    timer = setTimeout(() => {
      const { word, language } = upNext.entry;
      // Their direct synonyms too, as far as there's time (LYR-568)
      const read = getWiktionaryDefinitions(word, language ?? '').then((definitions) =>
        fetchSynonyms([...(upNext.target ? [{ text: upNext.target.answer, partOfSpeech: upNext.target.partOfSpeech }] : []), ...(definitions ?? [])], language, () => cancelled, { deeper: false })
      );
      Promise.race([read, new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(build);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [upNext]);
  // Song mode: the next quiz's song is looked up while this answer shows, so Next only has to switch to it (LYR-169)
  useEffect(() => {
    if (!upNext || preview || upNext.lineTyping) return;
    const next = reviewQuizSong(upNext, useStore.getState().songs);
    if (next.songName) void prepareQuizSong(next.songName, next.artistName ?? '', next.song && next.line ? { song: next.song, line: next.line } : undefined);
  }, [upNext, preview]);
  // Quizzes built after the first one join the ones not asked yet, shuffled like the rest of a session
  const indexNow = useRef(index);
  indexNow.current = index;
  // Only a session started with quizzes still to build grows (not one whose host adds more due words)
  const grows = useRef(!!growing).current;
  useEffect(() => {
    if (!grows) return;
    setSession((prev) => {
      if (!prev) return prev;
      const inSession = new Set(prev.map((s) => s.entry.id));
      const added = dueItems.filter((d) => !inSession.has(d.entry.id));
      if (!added.length) return prev;
      const asked = prev.slice(0, indexNow.current + 1);
      const ahead = prev.slice(indexNow.current + 1);
      return [...asked, ...groupBySong(pickReviewItems([...ahead, ...added], ahead.length + added.length))];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueItems]);
  // The next due words' quizzes are made a few ahead, one at a time once the shown one is drawn
  const quizzesAhead = firstTries.length - index;
  useEffect(() => {
    if (!untilMore || !session || toStep?.reached || quizzesAhead > QUIZZES_AHEAD) return;
    const timer = setTimeout(() => {
      const next = nextUntilQuiz();
      if (next) setSession((prev) => (prev ? [...prev, next] : prev));
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [untilMore, !!session, toStep?.reached, quizzesAhead]);
  // How many this session will have once every quiz is built, for "Review 2 of 10" while they still are. One that goes on
  // until a step has the ones answered and the right answers left, up to the words due for it
  const plannedTotal = until && !isRetry ? Math.max(index + 1, Math.min(answers.length + (toStep?.answers ?? 0), untilMore ? untilMost : firstTries.length)) : Math.max(firstTries.length, growing?.total ?? 0);
  // Reached: this was the last one
  const lastOne = !!until && !isRetry && !!toStep?.reached;
  // Just what's left to the step: with the count too, it took two lines beside the quiz type on a phone
  const reviewLabel = until && toStep
    ? toStep.reached ? `${until.goal} reached` : wordsLeftLabel({ goal: until.goal, wordsLeft: toStep.wordsLeft })
    : `Review ${index + 1 + doneBefore} of ${plannedTotal + doneBefore}`;
  const onceMoreLabel = `Once more: ${index - firstTries.length + 1 + retriedBefore} of ${retries.length + retriedBefore}`;
  // The last quiz built so far is answered while more are coming: Next waits for the next one
  const waitingForQuiz = (!!growing || (untilMore && !lastOne)) && index + 1 >= firstTries.length;
  const finished = !!session && index >= items.length && !growing && !untilMore;
  // Out of due words before the step: where it stands, and when the next ones are ready
  const untilOver = finished && !!until && !toStep?.reached;
  const untilEnd = useMemo(() => {
    if (!untilOver || !until) return null;
    const progress = levelNow(until, words, knownLists);
    return { progress, next: nextLevel(progress, words, Date.now(), wordFilter ? words.filter(wordFilter) : words) };
  }, [untilOver, until, words, knownLists, wordFilter]);
  // Web: Enter on an answered quiz presses Next (the quiz's own Enter checks the pick or typed answer)
  const actionsRef = useRef<View>(null);
  const answeredAt = useRef(0);
  const enterState = useRef({ answered: false, blocked: true, next: () => {} });
  // Next first shows what the floating arrow points at, once for each result, then moves on (LYR-418)
  const below = useRef<MoreBelowHandle>(null);
  const shownBelowAt = useRef(-1);
  const goNext = () => {
    if (shownBelowAt.current !== index && below.current?.toBottomIfMore()) shownBelowAt.current = index;
    else {
      shownBelowAt.current = -1;
      if (lastOne) {
        // The step is reached: on to Review done, without the quizzes made ahead or the missed words
        void flushPendingQuizSaves();
        setSession((prev) => prev && prev.slice(0, index + 1));
        setRetries([]);
        setUntilMore(false);
      } else lineUpNext(index + 1);
      setIndex(index + 1);
    }
  };
  // A listening quiz never keeps Next waiting for its sound (LYR-555): one not here yet goes after the next
  // quiz that can be shown, and one that won't come is swapped out. With only listening quizzes left it shows
  // and loads there
  const soundOf = (it: ReviewItem) => (it.listen ? audioState(useStore.getState().words.find((w) => w.id === it.entry.id) ?? it.entry) : 'ready');
  const lineUpNext = (at: number) => {
    const next = at < firstTries.length ? firstTries[at] : undefined;
    if (!next) return;
    const sound = soundOf(next);
    if (sound === 'ready') return;
    if (sound === 'failed') return swapQuiz(at);
    setSession((prev) => (prev ? moveReadyFirst(prev, at, (it) => soundOf(it) === 'ready') : prev));
  };
  // The sound of the next two listening quizzes loads while this one is up
  const soundsAhead = items.slice(index + 1, index + 3).filter((it) => it.listen);
  useEffect(() => {
    const saved = useStore.getState().words;
    for (const it of soundsAhead) void preloadAudio(saved.find((w) => w.id === it.entry.id) ?? it.entry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundsAhead.map((it) => it.entry.id).join()]);
  // The next quiz starts at its top: the scroll carries over from the result before it, so a shorter quiz
  // opened at its end, with the line it asks about scrolled away (LYR-427)
  const shownQuiz = `${index} ${item?.entry.id} ${finished}`;
  useLayoutEffect(() => below.current?.toTop(), [shownQuiz]);
  if (answered && !enterState.current.answered) answeredAt.current = Date.now();
  enterState.current = { answered, blocked: waitingForQuiz || finished || !!typePicker || !session, next: goNext };
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const st = enterState.current;
      const t = e.target as HTMLElement | null;
      const inField = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      const node = actionsRef.current as unknown as HTMLElement | null;
      // Hidden quizzes (display none) have no offsetParent
      if (!node || node.offsetParent === null) return;
      if (!enterGoesNext({ key: e.key, repeat: e.repeat, inField, answered: st.answered, blocked: st.blocked, msSinceAnswer: Date.now() - answeredAt.current })) return;
      e.preventDefault();
      flushPendingQuizSaves();
      st.next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The words still to ask, with their quiz types, and how the asked ones went (right, wrong or partly
  // right) are remembered while the review runs, so a reload carries on with them and keeps the bar's colors
  // A quiz whose result is showing stays first, with its answer, so a reload comes back to that result (LYR-165)
  const askedBefore = answered ? index + 1 : index;
  const shownTries = firstTries.map((t, i) => (i === index && item ? { ...item, entry: t.entry } : t));
  const snapshot = useMemo(
    () => (session && !finished && !preview && inline ? JSON.stringify(reviewSnapshot(shownTries, answers, partials, askedBefore, keptPast, skills, undefined, until, { retries })) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, finished, preview, inline, item, answers, partials, askedBefore, earlier, noSayBonus, skills, until, retries]
  );
  // The shown quiz's answer as it can be kept: read when saving, since the quiz's state changes without this redrawing
  const shownAnswer = (): SavedAnswer | undefined => {
    if (!answered || isRetry || !item || item.lineTyping) return undefined;
    const key = `${item.entry.id}-f`;
    const quiz = quizState.current;
    if (quiz?.key !== key || !quiz.state) return undefined;
    const { fromReload, ...state } = quiz.state;
    const question = questionState.current?.key === key ? questionState.current : null;
    return {
      correct: answers[index],
      ...(partials[index] ? { partial: partials[index] } : {}),
      state,
      ...(question?.hints ? { hints: question.hints } : {}),
      ...(question?.pickSwitched ? { pickSwitched: true } : {}),
      ...(question?.sayItSaved ? { sayIt: question.sayItSaved } : {}),
    };
  };
  const saveProgress = useRef(() => {});
  saveProgress.current = () => {
    if (snapshot === null) return;
    const answer = shownAnswer();
    // What Review done needs of the whole round, so it's all there after the review is carried on (LYR-682)
    const kept = {
      // A shown wrong answer's own repeat is made again with it
      retries: answer && !answer.correct ? retries.slice(0, -1) : retries,
      startedAt: roundStartedAt.current,
      moved: movedWords(roundStartWords.current, useStore.getState().words, [...pastLanguages(earlier), ...items.map((it) => it.entry.language)].filter(Boolean), earlier.moved),
      log: runningReviewLog(),
      letters: letterRound,
    };
    const saved = reviewSnapshot(shownTries, answers, partials, answer ? index : askedBefore, keptPast, skills, answer, until, kept);
    if (saved.ids.length || saved.results.length) saveReviewProgress(saved);
    else clearReviewProgress();
  };
  // Saved again when the shown quiz's answer changes (answered, saved to the word, undone)
  const onQuizStateChange = useRef(() => saveProgress.current()).current;
  useEffect(() => {
    saveProgress.current();
  }, [snapshot]);
  useEffect(() => {
    if (finished && !preview) clearReviewProgress();
  }, [finished, preview]);
  useEffect(() => {
    if (preview && finished) onClose();
  }, [preview, finished, onClose]);
  // Each round's first tries are saved as one past review (Review history); a new round, once this one is done, starts another
  const roundRunning = !!session && !preview && !finished;
  // A new level reached half way is celebrated on Review done (LYR-580); a warm-up has none, so its levels show at once
  const away = useRef(false);
  away.current = useContext(QuizAwayContext);
  const askedLanguages = [...new Set(items.map((it) => languageKey(it.entry.language)))].sort().join('|');
  const levelsWait = roundRunning && !onDone;
  useEffect(() => {
    if (!levelsWait) return;
    return holdLevelsForReview({ languages: new Set(askedLanguages.split('|')), shown: () => !away.current && (!inline || currentScreenName() === 'Learn') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelsWait, askedLanguages]);
  useEffect(() => {
    // Left after its last answer, before Review done was seen: its log is opened only for its result
    const onlyDone = finished && !preview && !session?.length && !!earlier.log && index === 0;
    if (!roundRunning && !onlyDone) return;
    beginReviewLog(earlier.log);
    if (onlyDone) return endReviewLog();
    // The points an answer earned come once it's saved, a while after it's given: they're remembered with the review too
    const unsubscribe = subscribeReviewLogs(() => saveProgress.current());
    return () => {
      unsubscribe();
      endReviewLog();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundRunning]);
  useEffect(() => {
    const label = !session ? 'Review' : finished ? 'Review done' : isRetry ? onceMoreLabel : reviewLabel;
    onStatus?.({ item: session && !finished && !typePicker ? item : undefined, index: index + answersBefore, total: plannedTotal + doneBefore, finished, answered, correct: answered ? answers[index] : undefined, label, goal: until && toStep ? reviewLabel : undefined, counting: !session });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, index, answersBefore, items.length, plannedTotal, reviewLabel, onceMoreLabel, finished, answered, answers[index], !!session, typePicker]);
  // The bar: the answers from before a reload, right or wrong, then this round's
  const bar = pastAndNow(earlier, answers, partials);
  // The score is the first tries, the ones from before it was carried on too; retries are practice
  const firstAnswers = [...earlier.results, ...answers.slice(0, firstTries.length)];
  const right = firstAnswers.filter(Boolean).length;
  const retryAnswers = [...(earlier.retried ?? []), ...answers.slice(firstTries.length)];
  const retriesDone = retries.length + retriedBefore ? { right: retryAnswers.filter(Boolean).length, total: retries.length + retriedBefore } : undefined;
  // Every word the round asked, as Review done shows it
  const askedWords = () => [...askedWordsBefore(earlier), ...firstTries.map(askedWordOf)];
  const askedIds = () => askedWordIds(askedWords());
  const quizzed = () => askedWords().flatMap((w, i) => {
    const language = w?.language ?? earlier.languages?.[i];
    return language ? [{ language, typeId: w?.type }] : [];
  });
  const levelChanges = useMemo(
    () => (finished ? levelMoves(roundStartWords.current, words, askedIds()) : { up: 0, down: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finished, words]
  );
  // Each language's quizzed skills, their levels before this round and now; retries are practice and don't count
  const levelGains = useMemo(
    () => (finished && !preview ? reviewLevelGains(roundStartWords.current, words, quizzed(), knownLists) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finished, preview, words, knownLists]
  );
  // The streak goals this round met, and the songs and books whose words it moved up (LYR-370)
  const [streakGoals] = usePersistedState<Record<string, number>>(STREAK_GOALS_KEY, NO_GOALS, isStreakGoals);
  const [hiddenStreaks] = usePersistedState<string[]>(HIDDEN_STREAKS_KEY, NO_HIDDEN, isHiddenStreaks);
  const showsWins = finished && !preview && !onDone;
  // Letters count toward the goal like words, the ones asked just before this round too (LYR-611)
  const letters = useLetters();
  const goalsMet = useMemo(
    () =>
      showsWins
        ? goalsMetBy(
            [...roundStartWords.current, ...letterStreakWords(letters, letterRound?.startedAt)],
            [...words, ...letterStreakWords(letters)],
            [...new Set([...roundLanguages(), ...(letterRound?.results.map((r) => alphabetOf(r.letter).language) ?? [])])],
            streakGoals,
            hiddenStreaks,
            Date.now()
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showsWins, words, letters, streakGoals, hiddenStreaks]
  );
  const gains = useMemo(() => {
    if (!showsWins) return [];
    const { songs } = useStore.getState();
    return sourceGains(roundStartWords.current, words, askedIds(), songs, songSavedWords(songs, words, knownLists), useBooks.getState().books);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showsWins, words, knownLists]);
  // Every word due in any language, as the review reminder counts them
  const dueLeft = useMemo(() => (finished ? dueCountAt(words, Date.now()) : 0), [finished, words]);
  // The round's result is kept with its log, so Review history opens it as this same page (LYR-122)
  const [doneLogId, setDoneLogId] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!finished || preview) {
      setDoneLogId(undefined);
      return;
    }
    setDoneLogId(
      saveReviewResult(
        {
          ...(retriesDone ? { retries: retriesDone } : {}),
          leveledUp: levelChanges.up,
          dropped: levelChanges.down,
          levels: compactLevelGains(levelGains),
          ...(goalsMet.length ? { goals: goalsMet } : {}),
          ...(gains.length ? { gains } : {}),
        },
        askedLines(askedWords())
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, preview]);
  // A warm-up's words are all asked: back to its song or chapter, once the round above is saved
  useEffect(() => {
    if (finished) onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);
  const doneLog = useReviewLog(doneLogId);
  // A quiz answered twice at once (Done on the keyboard and Check, or a double tap) counts once,
  // else every question after it would start already answered
  const answeredItem = useRef<ReviewItem | undefined>(resumed?.item);
  const onAnswered = (correct: boolean, partial?: 'close' | 'hinted', details?: AnswerDetails) => {
    if (answeredItem.current === item) return;
    answeredItem.current = item;
    // The points it earns are celebrated where they take a skill or the word to 100% (LYR-430)
    if (correct && !isRetry && !preview && item) celebrations.arm('answer', shownEntry?.id === item.entry.id ? shownEntry : item.entry);
    if (partial) setPartials((prev) => ({ ...prev, [answers.length]: partial }));
    setAnswers((prev) => [...prev, correct]);
    if (!correct && isRetry && !preview && item?.typeId) void useStore.getState().recordRetryMiss(item.entry.id, item.typeId, item.kind, item.target?.answer, details);
    if (!correct && !isRetry && !preview && item) setRetries((prev) => [...prev, { ...item, quiz: reshuffle(item.quiz) }]);
  };
  // A whole line: right when every saved word in it was; each missed word comes back on its own at the end
  const onLineAnswered = (verdicts: { id: string; correct: boolean }[]) => {
    if (answeredItem.current === item) return;
    answeredItem.current = item;
    setAnswers((prev) => [...prev, verdicts.every((v) => v.correct)]);
    if (isRetry || preview || !item) return;
    const { words: current, songs } = useStore.getState();
    const missed = verdicts.filter((v) => !v.correct).flatMap((v) => current.filter((w) => w.id === v.id));
    if (missed.length) setRetries((prev) => [...prev, ...buildReviewItems(missed, current, Math.random, new Map(), songs, undefined, { lines: false })]);
  };

  // Each language's words answered so far out of the session's, when the session mixes languages
  const langProgress = languageProgress(earlier, firstTries, answers.length);
  const [typeTag, setTypeTag] = useState<TypeTag | null>(null);
  const onShownEntry = useCallback((entry: WordEntry, quick?: string, mid?: WordEntry) => setShown({ entry, quick, mid }), []);
  const celebrations = useCelebrations(shownEntry, `${index}-${item?.entry.id}-${isRetry}`);
  // Right answers send their points to the skills (LYR-635)
  const flights = useSkillFlights(celebrations.hold);
  const flightEntry = item && (shownEntry?.id === item.entry.id ? shownEntry : item.entry);
  const flightShown = shownEntry?.id === item?.entry.id ? shown : null;
  useLayoutEffect(() => {
    if (!flightEntry) return;
    flights.update({ key: `${index}-${item!.entry.id}-${isRetry}`, entry: flightEntry, mid: flightShown?.mid, quick: isRetry ? undefined : flightShown?.quick, answered, reach: !!until && !isRetry, counts: !isRetry && !preview });
  }, [flights, flightEntry, flightShown, answered, index, isRetry]);
  // A pick quiz's Check, docked under the quiz; Look up and Next end the answered quiz instead (LYR-638)
  const [pickCheck, setPickCheck] = useState<PickCheck | null>(null);
  const buildingShown = session && !finished && !typePicker && !preview && growing;
  // The skills strip is docked last, under Check, so it stays put whatever the quiz type (LYR-163)
  const skillsDocked = !!session && !finished && !typePicker && !!item && !item.lineTyping;
  const checkShown = !!session && !finished && !answered && !typePicker && !!pickCheck;
  const nextShown = !!session && !finished && answered && !typePicker;
  // What sits last keeps clear of the navigation bar
  // The skills panel sits right under the scrolling quiz when no Check or building bar is between them,
  // so the quiz's content ends with this gap, clear of the panel once scrolled to the bottom (LYR-201)
  const dockTouching = skillsDocked && !checkShown && !buildingShown;
  const bottomPad = !inline && buildingShown ? { paddingBottom: Math.max(insets.bottom, 48) / 2 } : null;
  const closeButtons = (
    <>
      {!inline && (
        <TouchableOpacity {...shortcut('A')} onPress={onClose} disabled={!!building} style={building ? { opacity: 0.3 } : undefined} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close review">
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      )}
      {showsCancelReview(inline, !!session, finished) && (
        <TouchableOpacity {...shortcut('A')} onPress={chooseAgain} hitSlop={8} accessibilityRole="button" accessibilityLabel={cancelReviewLabel(!!onChoose, !!onDone)}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      )}
    </>
  );
  return (
    <CelebrationProvider stage={celebrations}>
    <FlightsProvider value={flights}>
    <Shell inline={inline} visible={!hidden} onRequestClose={onClose} isWide={isWide}>
          {session && langProgress.length > 1 && (
            <View style={styles.langPills}>
              {langProgress.map(([lang, done, all]) => (
                <LanguagePill key={lang} lang={lang} done={done} all={all} current={lang === item?.entry.language} />
              ))}
            </View>
          )}
          {until && toStep && !isRetry && !!session && !finished && !typePicker ? (
            <StepHeader
              flag={getFlagForLanguage(until.language)}
              skill={levelSkillLabel(until.skill)}
              from={cefrStep(cefrScale(until.language), until.goalWords - 1).label}
              goal={until.goal}
              points={toStep.points}
              wordsLeft={toStep.wordsLeft}
              quizzesLeft={toStep.answers}
              fraction={toStep.fraction}
              close={closeButtons}
              quiz={typeTag ?? undefined}
              quizKey={`${index}-${item?.entry.id}`}
              right={answered ? answers[index] : undefined}
            />
          ) : (
            <>
            <View style={styles.header}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
              <Text style={styles.title}>
                {!session
                  ? `${dueItems.length} words due`
                  : preview
                    ? 'Preview, not saved'
                    : finished
                    ? 'Review done'
                    : isRetry
                      ? onceMoreLabel
                      : reviewLabel}
              </Text>
              {typeTag && session && !finished && !typePicker ? (
                <View style={styles.typeTagRow}>
                  <Text style={styles.typeTagName} numberOfLines={1}>{typeTag.name}</Text>
                  <Text style={[styles.typeTag, { color: typeTag.hard ? Colors.danger : Colors.success }]}>{typeTag.hard ? 'Hard' : 'Easy'}</Text>
                  {typeTag.refresh ? <Text style={[styles.typeTag, { color: Colors.primaryLight }]}>Refresh</Text> : null}
                  <HeaderWorth points={typeTag.skillWorth} quizKey={`${index}-${item?.entry.id}-${isRetry}`} right={answered ? answers[index] : undefined} />
                </View>
              ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                {!session && <HistoryButton onPress={() => { stepAside(); openReviewHistory(); }} />}
                {closeButtons}
              </View>
            </View>
            </>
          )}
          {typePicker && (
            <ScrollView style={inline ? styles.inlineBody : undefined} contentContainerStyle={[styles.body, { paddingBottom: 16 + insets.bottom }]}>
              <Text style={styles.summaryText}>Try a quiz type</Text>
              <Text style={[styles.sizeHint, { textAlign: 'center' }]}>{`${getFlagForLanguage(language!)} ${getLanguageNameFromCode(language!) ?? language}`}</Text>
              <View style={{ flexDirection: 'row', alignSelf: 'center', borderWidth: 1, borderColor: Colors.primary, borderRadius: 10, overflow: 'hidden' }}>
                {[1, 3, 5, 10].map((n, i) => (
                  <TouchableOpacity
                    key={n}
                    style={{ minWidth: 52, paddingVertical: 8, alignItems: 'center', backgroundColor: n === typeCount ? Colors.primary : 'transparent', borderLeftWidth: i ? 1 : 0, borderLeftColor: Colors.primary }}
                    onPress={() => setTypeCount(n)}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} ${n === 1 ? 'word' : 'words'}`}
                  >
                    <Text style={n === typeCount ? styles.buttonText : styles.outlineText}>{n}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {QUIZ_TYPES.map((type) => (
                <TouchableOpacity key={type.id} style={styles.languageRow} onPress={() => tryType(type)} accessibilityRole="button" accessibilityLabel={type.label}>
                  <Ionicons name={type.icon as any} size={22} color={Colors.primaryLight} />
                  <View style={styles.languageInfo}>
                    <Text style={styles.languageNameText}>{type.label}</Text>
                    <Text style={styles.sizeHint}>{type.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                </TouchableOpacity>
              ))}
              {typeNote ? <Text style={styles.sizeHint}>{typeNote}</Text> : null}
              <TouchableOpacity style={[styles.button, styles.outlineButton]} onPress={() => setTypePicker(false)} accessibilityRole="button" accessibilityLabel="Back">
                <Text style={styles.outlineText}>Back</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
          {session && !finished && !typePicker && !(until && toStep && !isRetry) && (
            <SegmentedProgress
              done={bar.results.length}
              answers={bar.results}
              partials={bar.partials}
              total={(until && !isRetry ? plannedTotal : Math.max(items.length, plannedTotal)) + answersBefore}
              firstTotal={plannedTotal + doneBefore}
              retryCount={until && !isRetry ? 0 : retries.length + retriedBefore}
            />
          )}
          <MoreBelowScroll arrow={nextShown || (finished && !onDone)} handle={below} wrapStyle={typePicker ? { display: 'none' } : [styles.quizScroll, inline && styles.inlineBody]} style={inline ? styles.inlineBody : undefined} contentContainerStyle={[styles.body, dockTouching && styles.bodyAboveDock, styles.quizScrollBody]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
            columnGap={REVIEW_CARD_GAP}
            footerGap={!dockTouching}
            dockColor={inline ? Colors.background : Colors.surface}
            footer={buildingShown || checkShown ? (
              <>
                {buildingShown ? <QuizBuildingBar building={growing!} inline={inline} below={(!!pickCheck || skillsDocked) && !finished} /> : null}
                {checkShown && (
                  <View style={[styles.actions, !skillsDocked && bottomPad]}>
                    <PickCheckButton pick={pickCheck!} style={{ flex: 1 }} />
                  </View>
                )}
              </>
            ) : null}
            panel={skillsDocked ? (
              // Stays shown through the answer (no hide and pop, LYR-163): its bars and score move to the new points in place
              <View key={`${item.entry.id}-${isRetry}`} style={[styles.skillsDock, checkShown && styles.skillsDockUnderButtons, bottomPad]}>
                {/* Its space under the buttons goes down with it, so they end up close to the bottom (LYR-413) */}
                <View style={checkShown && styles.skillsDockSpace}>
                  <ReviewSkillsStrip entry={shownEntry?.id === item.entry.id ? shownEntry : item.entry} typeId={item.typeId} practice={isRetry || !!preview} quick={shownEntry?.id === item.entry.id && !isRetry ? shown?.quick : undefined} countdown={pickCheck?.bonus} judged={!!flightShown?.mid} answered={answered} asked={typeTag?.asked} />
                </View>
              </View>
            ) : null}
            // Up until the skills have played on it (LYR-430)
            usePanelHeld={usePanelHeldForPoints}
          >
            {!session && building ? (
              <View style={[styles.summary, { paddingBottom: 16 + insets.bottom }]}>
                <Ionicons name="hourglass-outline" size={32} color={Colors.primaryLight} />
                <Text style={styles.summaryText}>{`Building ${building.done}/${building.total} quizzes...`}</Text>
                <View style={[styles.progressBar, { alignSelf: 'stretch' }]}>
                  <ProgressFill fraction={building.done / Math.max(1, building.total)} />
                </View>
              </View>
            ) : !session ? (
              <View style={styles.summary}>
                <Text style={styles.summaryText}>How many do you want to review?</Text>
                <View style={styles.sizes}>
                  {[...REVIEW_SIZES.filter((size) => size < dueItems.length), dueItems.length].map((size) => (
                    <BusyTouchable spinnerColor={Colors.white}
                      key={size}
                      style={styles.sizeButton}
                      onPress={() => startSession(size)}
                      accessibilityRole="button"
                      accessibilityLabel={size === dueItems.length ? `Review all ${size}` : `Review ${size}`}
                    >
                      <Text style={styles.buttonText}>{size === dueItems.length ? `All ${size}` : size}</Text>
                    </BusyTouchable>
                  ))}
                </View>
                <Text style={styles.sizeHint}>Words you missed and the ones you see most come first</Text>
              </View>
            ) : finished && onDone ? null : finished ? (
              <View style={[styles.summary, { paddingBottom: 8 }]}>
                {until && toStep && untilEnd && <ReachEnd target={until} progress={untilEnd.progress} left={toStep} asked={firstTries.length + doneBefore} next={untilEnd.next} />}
                {letterRound && <LetterResults results={letterRound.results} />}
                <ReviewDoneView
                  right={right}
                  total={firstAnswers.length}
                  retries={retriesDone}
                  points={doneLog ? reviewPoints(doneLog.items) : undefined}
                  leveledUp={levelChanges.up}
                  dropped={levelChanges.down}
                  dueLeft={dueLeft}
                  levels={levelGains}
                  goals={goalsMet}
                  gains={gains}
                  cards={askedCards(askedWords(), firstAnswers, doneLog?.items)}
                  onOpenLine={(target) => {
                    stepAside('song');
                    openSongAtLine(target.songId, { word: target.word, line: target.line, occurrence: target.occurrence });
                  }}
                  onOpenWord={(card) => lookUp({ word: card.word, wordId: card.wordId, originalLanguages: [card.language], source: 'Words' })}
                />
                <TouchableOpacity
                  style={styles.historyLink}
                  onPress={() => {
                    stepAside();
                    openReviewHistory();
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.historyLinkText}>See all past reviews</Text>
                  <Ionicons name="chevron-forward" size={16} color={Colors.primaryLight} />
                </TouchableOpacity>
                {/* After the words, scrolling with them; the padding keeps them clear of the navigation bar (LYR-429) */}
                <View style={[styles.finishedActions, { paddingBottom: inline ? 6 : Math.max(insets.bottom, 48) / 2 + 8 }]}>
                  {moreCount > 0 && (
                    <BusyTouchable spinnerColor={Colors.white}
                      style={[styles.button, styles.moreButton]}
                      onPress={startMore}
                      accessibilityRole="button"
                      accessibilityLabel={moreWordsLabel(moreCount)}
                    >
                      <Ionicons name="add" size={18} color={Colors.white} />
                      <Text style={styles.buttonText}>{moreWordsLabel(moreCount)}</Text>
                    </BusyTouchable>
                  )}
                  {/* Back to setup and Line by line (or Done) share one row under the primary, to save height */}
                  <View style={styles.dockRow}>
                    <BelowMark />
                    <BusyTouchable spinnerColor={moreCount > 0 ? Colors.primary : Colors.white}
                      style={[styles.button, styles.moreButton, styles.dockRowButton, moreCount > 0 && styles.outlineButton]}
                      onPress={chooseAgain}
                      accessibilityRole="button"
                      accessibilityLabel={onChoose ? 'Back to setup: choose languages and how many again' : 'Back to setup: choose how many again'}
                    >
                      <Ionicons name="arrow-undo-outline" size={18} color={moreCount > 0 ? Colors.primary : Colors.white} />
                      <Text style={moreCount > 0 ? styles.outlineText : styles.buttonText} numberOfLines={1}>Back to setup</Text>
                    </BusyTouchable>
                    {onLineByLine && (
                      <BusyTouchable spinnerColor={Colors.primary}
                        style={[styles.button, styles.moreButton, styles.dockRowButton, styles.outlineButton]}
                        onPress={onLineByLine}
                        accessibilityRole="button"
                        accessibilityLabel="Quiz this song line by line"
                      >
                        <Ionicons name="school-outline" size={18} color={Colors.primary} />
                        <Text style={styles.outlineText} numberOfLines={1}>Line by line</Text>
                      </BusyTouchable>
                    )}
                    {!inline && (
                      <BusyTouchable spinnerColor={Colors.primary}
                        style={[styles.button, styles.moreButton, styles.dockRowButton, styles.outlineButton]}
                        onPress={onClose}
                        accessibilityRole="button"
                        accessibilityLabel="Done"
                      >
                        <Text style={styles.outlineText} numberOfLines={1}>Done</Text>
                      </BusyTouchable>
                    )}
                  </View>
                </View>
              </View>
            ) : (
              // The question a review was picked up at was seen before, so it isn't timed
              <QuizResumedContext.Provider value={!!resume && index === 0}>
              {item.lineTyping ? (
              <ReviewLineQuestion
                key={`line-${item.entry.id}-${isRetry}`}
                item={item}
                practice={isRetry || !!preview}
                seen={seen}
                lookUpRef={lookUpRef}
                quizState={quizState}
                onTypeTag={setTypeTag}
                onAnswered={onLineAnswered}
                onLookUp={(entry, line, songId, songName) =>
                  lookUp({ word: entry.word, wordId: entry.id, songId, songName, lyricsLine: line ?? undefined, source: 'Words', quizLine: !!line })
                }
              />
            ) : (
              <ReviewQuestion
                key={`${item.entry.id}-${isRetry}`}
                item={item}
                answered={answered}
                onPickCheck={setPickCheck}
                onAnswered={onAnswered}
                isWide={isWide}
                practice={isRetry || !!preview}
                seenBefore={seenInLines(item.entry, seen)}
                lookUpRef={lookUpRef}
                quizState={quizState}
                questionState={questionState}
                onQuizStateChange={onQuizStateChange}
                onCloseReview={stepAside}
                onLockedTap={() => below.current?.toBottomIfMore()}
                noSayBonus={noSayBonus}
                onNoSayBonus={() => setNoSayBonus(true)}
                onTypeTag={setTypeTag}
                onShownEntry={onShownEntry}
                onWrongLanguage={skipQuiz}
                inline={inline}
                onLookUp={(entry, line, songId, songName) =>
                  lookUp({ word: entry.word, wordId: entry.id, songId, songName, lyricsLine: line ?? undefined, source: 'Words', quizLine: !!line })
                }
              />
              )}
              </QuizResumedContext.Provider>
            )}
            {/* Look up and Next aren't docked: they end the answered quiz and scroll with it, giving it their height (LYR-638) */}
            {nextShown && (
              // Kept as a native view: flattened away, the slide and fade inside also animated the row's moves (LYR-516)
              <View ref={actionsRef} collapsable={false} style={styles.actions}>
                {/* The arrow points here while the buttons are below the fold */}
                <BelowMark />
                {/* A sliding view keeps the spot it started in, so when the skills panel grew and the row moved up,
                   Look up stayed low, under the panel (LYR-392): it slides inside a plain view that moves with the row */}
                <View collapsable={false}>
                <Animated.View entering={SlideInLeft.duration(REVEAL_MS).easing(Easing.out(Easing.cubic))}>
                  <BusyTouchable spinnerColor={Colors.primary}
                    style={[styles.button, styles.outlineButton, styles.actionButton]}
                    onPress={() => {
                      // The answer is saved when the quiz is left; Look up shows the word as answered
                      flushPendingQuizSaves();
                      lookUpRef.current?.();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Look up ${item.entry.word} to edit it`}
                  >
                    <Ionicons name="search" size={16} color={Colors.primary} />
                    <Text style={styles.outlineText}>Look up</Text>
                  </BusyTouchable>
                </Animated.View>
                </View>
                <Animated.View entering={FadeIn.duration(REVEAL_MS)} style={styles.mainAction}>
                  <BusyTouchable spinnerColor={Colors.white}
                    style={[styles.button, styles.nextButton, styles.actionButton, waitingForQuiz && { opacity: 0.5 }]}
                    disabled={waitingForQuiz}
                    perfLabel="next"
                    onPress={goNext}
                    accessibilityRole="button"
                    accessibilityLabel={waitingForQuiz ? 'Building the next quiz' : !lastOne && index + 1 < items.length ? 'Next word' : 'See results'}
                  >
                    <Text style={styles.buttonText}>
                      {waitingForQuiz ? 'Building next quiz...' : lastOne ? 'Finish' : until && !isRetry && index + 1 < items.length ? 'Next' : index + 1 < Math.max(items.length, plannedTotal) ? `Next ${index + 1 + answersBefore}/${(isRetry ? items.length : plannedTotal) + answersBefore}` : 'Finish'}
                    </Text>
                  </BusyTouchable>
                </Animated.View>
              </View>
            )}
          </MoreBelowScroll>
          {skillsDocked ? <WordCelebration counted={SKILLS.filter((s) => countsSkill(shownEntry?.id === item.entry.id ? shownEntry : item.entry, s))} /> : null}
          <FlightLayer />
    </Shell>
    </FlightsProvider>
    </CelebrationProvider>
  );
}

/** Opens Review history (LYR-67) from the review's setup */
function HistoryButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity {...shortcut('Y')} onPress={onPress} hitSlop={8} style={styles.historyButton} accessibilityRole="button" accessibilityLabel="Review history">
      <Ionicons name="time-outline" size={20} color={Colors.primaryLight} />
    </TouchableOpacity>
  );
}

/** The quiz's type shown in the header beside "Review n of n" */
type TypeTag = { name: string; hard: boolean; refresh?: boolean; /** The quiz's own parts sit in the middle: spoken, heard, IPA, and wide web's picks */ centered?: boolean; /** Points a right answer adds */ worth?: number; /** The most one skill or meaning gets of them, for the pill that flies there */ skillWorth?: number; /** The meaning asked about */ asked?: string };

/** A language's answered/total pill; the quiz's own language pops when its count goes up, after the answer has come in */
function LanguagePill({ lang, done, all, current }: { lang: string; done: number; all: number; current: boolean }) {
  const pop = useSharedValue(0);
  // The number counts up as the pop peaks, not before it starts
  const [shown, setShown] = useState(done);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!current || done <= shown) { setShown(done); return; }
    pop.value = withDelay(REVEAL.language, withSequence(withTiming(1, { duration: REVEAL_MS / 2, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: REVEAL_MS / 2, easing: Easing.in(Easing.cubic) })));
    const timer = setTimeout(() => setShown(done), REVEAL.language + REVEAL_MS / 2);
    return () => clearTimeout(timer);
  }, [done]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.25 * pop.value }] }));
  return (
    <Animated.View style={[styles.langPill, current && { borderColor: Colors.primary }, style]} accessibilityLabel={`${getLanguageNameFromCode(lang) ?? lang}, ${done} of ${all}`}>
      <Text style={styles.langPillFlag}>{getFlagForLanguage(lang)}</Text>
      <Text style={styles.langPillText}>{`${shown}/${all}`}</Text>
    </Animated.View>
  );
}

function ReviewQuestion({
  item: askedItem,
  answered,
  onAnswered,
  isWide,
  practice,
  lookUpRef,
  quizState,
  questionState,
  onQuizStateChange,
  onLookUp,
  onCloseReview,
  onLockedTap,
  noSayBonus,
  onNoSayBonus,
  onTypeTag,
  onShownEntry,
  onWrongLanguage,
  inline,
  onPickCheck,
  seenBefore,
}: {
  /** The word was in an earlier quiz's line this review */
  seenBefore?: boolean;
  onShownEntry?: (entry: WordEntry, quick?: string, mid?: WordEntry) => void;
  onPickCheck?: (pick: PickCheck | null) => void;
  onTypeTag: (tag: TypeTag | null) => void;
  /** The quiz is dropped (its line was set to another language, or only speaking types are left and the mic is skipped): another takes its place */
  onWrongLanguage: () => void;
  /** Inline in Learn, the header already names the song */
  inline?: boolean;
  quizState: React.MutableRefObject<{ key: string; state: any } | null>;
  /** Where the question keeps its hints and pick switch, so a reload brings an answered quiz back as it was */
  questionState?: React.MutableRefObject<QuestionState | null>;
  /** The quiz's answer changed (answered, saved, undone) */
  onQuizStateChange?: () => void;
  // Filled with what the Look up button beside Next opens
  lookUpRef: React.MutableRefObject<(() => void) | null>;
  onLookUp: (entry: ReviewItem['entry'], line?: string | null, songId?: string, songName?: string) => void;
  /** Steps the review aside, before a word's page or ('song') the line's song opens */
  onCloseReview: (reason?: ReviewAside) => void;
  /** Something locked by Bonus Speaking was tapped: brings its say-it row into view (LYR-576) */
  onLockedTap?: () => void;
  /** Bonus Speaking was turned off for the rest of this review (LYR-671) */
  noSayBonus: boolean;
  onNoSayBonus: () => void;
  item: ReviewItem;
  answered: boolean;
  onAnswered: (correct: boolean, partial?: 'close' | 'hinted', details?: AnswerDetails) => void;
  isWide?: boolean;
  practice?: boolean;
}) {
  // A listening quiz that can't be heard is asked without its recording instead
  // A voice quiz queued before "Can't use the mic?" was tapped is asked another way while paused,
  // unless it was picked on purpose
  const [noAudio, setNoAudio] = useState(() => !!askedItem.speak && !askedItem.forced && speakingPaused());
  // The quiz type not done yet that replaces a skipped voice quiz; none fitting leaves the pick quiz
  const [fallback, setFallback] = useState<ReviewItem | null>(() => {
    if (!askedItem.speak || askedItem.forced || !speakingPaused()) return null;
    const { words, songs } = useStore.getState();
    return fallbackForSpeaking(askedItem, words, songs);
  });
  // Queued before the mic was skipped and only speaking types are left: another word takes its place
  useEffect(() => {
    if (!practice && !askedItem.resumedAnswer && askedItem.speak && !askedItem.forced && speakingPaused() && !fallback) onWrongLanguage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const baseItem: ReviewItem = fallback
    ? fallback
    : noAudio
    ? { ...askedItem, listen: false, speak: false, ipa: undefined, way: askedItem.kind === 'meaning' ? 'meaning' : 'lyric' }
    : askedItem;
  // A typed quiz's Hint can switch it to picking from 4 for the same word and line
  // An answered quiz coming back (a reload, or Back from Look up) keeps the hints and pick switch it was answered with
  const questionKey = `${askedItem.entry.id}-${practice ? 'r' : 'f'}`;
  const [kept] = useState(() => (questionState?.current?.key === questionKey && quizState.current?.key === questionKey ? questionState.current : null));
  const [pickSwitched, setPickSwitched] = useState(!!kept?.pickSwitched);
  const pickVersion = pickVersionOf(baseItem);
  const item: ReviewItem = pickSwitched && pickVersion ? pickVersion : baseItem;
  const { entry, kind, line, wordAt, hint, listen, ipa, speak, unsaved } = item;
  const lineWord = line && wordAt ? line.slice(wordAt.start, wordAt.end) : null;
  // A line from another song the word wasn't saved from has no saved context
  const context = unsaved ? undefined : entry.contexts?.find((c) => c.context?.trim() === line);
  const songId = unsaved?.songId ?? context?.songId;
  const song = useStore((s) => (songId ? s.songs.find((x) => x.id === songId) : undefined));
  const songName = unsaved ? unsaved.songName : context?.songName || song?.songName;
  const artistName = unsaved ? unsaved.artistName : song?.artistName;
  // A line saved from a snippet (LYR-488) says who wrote it, and opens it
  const snippetId = snippetIdOf(context?.bookId);
  const snippet = useSnippets((s) => (snippetId ? s.snippets.find((x) => x.id === snippetId) : undefined));
  const snippetLine = snippetId ? (snippet ? snippetSavedTitle(snippet) : context?.bookTitle) : undefined;
  const snippetRow = snippetLine ? (
    <View style={styles.songRow}>
      <Ionicons name="chatbubble-ellipses-outline" size={15} color={Colors.textSecondary} />
      <Text style={[styles.songName, { flexShrink: 1 }]}>{snippetLine}</Text>
      {snippet && context ? (
        <BusyTouchable spinnerColor={Colors.primaryLight}
          hitSlop={10}
          onPress={() => {
            onCloseReview('song');
            openSnippetAt(context.bookId!, snippetPlace(snippet, context));
          }}
          accessibilityRole="button"
          accessibilityLabel="Open the snippet at this line"
        >
          <Ionicons name="open-outline" size={18} color={Colors.primaryLight} />
        </BusyTouchable>
      ) : null}
    </View>
  ) : null;
  // The translation saved with the word, or else the song's translation of the line
  const translation = line
    ? unsaved ? unsaved.translation || contextTranslation(song, line) : contextTranslation(song, line, context?.translation)
    : null;
  const songStarted = useRef(false);
  const startSong = () => {
    // A line that comes with the answer isn't heard before it either
    if (practice || songStarted.current || !songName || (item.lineAfter && !answered)) return;
    songStarted.current = true;
    void playQuizSong(songName, artistName ?? '', true, song && line ? { song, line } : undefined);
  };
  // Song mode: the line's song plays from the start; a listening quiz pauses it for its own recording
  useEffect(() => {
    if (practice) return; // a preview quiz never touches the song
    // A listening quiz plays its own recording first; the song follows once that ends
    // A listening quiz brought back answered after a reload has no recording left to wait for
    if (listen && !askedItem.resumedAnswer) void pauseQuizSong();
    else startSong();
    // Never leave the song lowered by a replay once the quiz goes
    return () => {
      if (listen) restoreQuizSongVolume();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A listening quiz switched to another way has no recording to wait for
  useEffect(() => {
    if (!noAudio) return;
    if (fallback?.listen) void pauseQuizSong();
    else startSong();
    return () => {
      if (fallback?.listen) restoreQuizSongVolume();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noAudio]);
  useEffect(() => {
    if (answered && item.lineAfter) startSong();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answered]);
  const updateWordEntry = useStore((s) => s.updateWordEntry);
  const [savedLine, setSavedLine] = useState(false);
  // Saying a word is asked with its IPA, as there's no spelling to go by, unless it's tried from the quiz types list
  const speakIpa = speak && kind === 'meaning' && !item.forced ? reviewIpa(entry, context) : undefined;
  lookUpRef.current = () => guardPeek(() => onLookUp(entry, line, songId, songName));
  // The word card's IPA and meaning once answered
  const savedIpa = ipa ?? reviewIpa(entry, context);
  const answerIpa = useAnswerIpa(entry.word, entry.language, savedIpa);
  const meaning = item.target?.answer ?? context?.definition ?? unsaved?.definition ?? (kind === 'meaning' ? item.quiz.options[item.quiz.answerIndex] : undefined);
  const meaningType = item.target?.answer ? item.target.partOfSpeech : context?.definition ? context.partOfSpeech : unsaved?.partOfSpeech;
  // Saves the other song's line as one of the word's contexts, with the meaning it was asked for
  const saveLine = () => {
    if (!unsaved || !line) return;
    const current = useStore.getState().words.find((w) => w.id === entry.id);
    if (!current) return;
    const exists = current.contexts.some((c) => c.songId === unsaved.songId && c.context?.trim() === line);
    if (!exists) {
      updateWordEntry(entry.id, {
        contexts: [
          ...current.contexts,
          {
            context: line,
            songId: unsaved.songId,
            songName: unsaved.songName,
            translation: translation || undefined,
            definition: unsaved.definition,
            partOfSpeech: unsaved.partOfSpeech,
            fromSong: true,
            occurrence: 1,
          },
        ],
      });
    }
    setSavedLine(true);
  };
  // A lyric quiz blanks the word out of the line, and shows no line it couldn't find the word in. A
  // listening quiz shows the line and meaning once answered.
  // An IPA quiz shows nothing but the IPA until it's answered, and Pick the word nothing but the meaning.
  const lineAhead = !listen && !ipa && !item.lineAfter;
  const showLine = !!line && (kind === 'meaning' || !!lineWord) && (lineAhead || answered);
  // A lyric quiz fills the gap from the line's translation when there is one, else from the meaning.
  // A meaning quiz shows the translation once answered, since it would give the meaning away.
  // A spelling quiz shows the meaning once answered.
  const shownHint =
    kind === 'lyric' ? (ipa && answered ? hint : (lineWord && translation) || hint) : answered ? translation : null;
  const showHint = !!shownHint && ((!listen && !ipa) || answered) && !(item.noTranslation && !answered);
  // A hint costs points: for a quiz that hides its translation the first press shows it, and the next
  // press (or the first, where it's already shown) highlights the matching meaning in it
  const [hints, setHints] = useState(kept?.hints ?? 0);
  // The speaking gap quiz has hints of its own, each 5 off the 25 a right answer is worth (LYR-201)
  const sayGap = !!speak && kind === 'lyric' && !!lineWord && !!line && !listen && !ipa;
  const [sayHints, setSayHints] = useState<SayHint[]>(kept?.sayHints ?? []);
  // "I can't say it": the word shows and plays, and saying it after hearing it earns nothing but isn't a miss
  const [cantSay, setCantSay] = useState(!!kept?.cantSay);
  // After a right answer, saying the word counts as its next Speaking quiz (LYR-205, LYR-390): offered once the answer is in,
  // for a quiz that neither asked for speech nor played or showed the word's sound (listening, IPA)
  const [sayIt, setSayIt] = useState<SayItState | null>(kept?.sayIt ?? null);
  // The saved word, not the one queued: its Speaking may have been earned in an earlier question's line
  const sayable = useMemo(() => !practice && !speak && !listen && !ipa && offersSayIt(useStore.getState().words.find((w) => w.id === entry.id) ?? entry, item.typeId, Date.now()), [entry, ipa, item.typeId, listen, practice, speak]);
  const offersSay = sayable && canAskSpeaking();
  const lineOpen = !!sayIt?.lineOpen;
  // Said, hinted, opened or closed: remembered, so a reload brings them back as they are (LYR-417). Only once
  // the words' new points are written, a moment later: a reload before that would show points that were lost
  const sayItSaved = useRef<SayItState | null>(kept?.sayItSaved ?? kept?.sayIt ?? null);
  const sayItRecorded = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (!sayIt) return;
    let latest = true;
    void sayItRecorded.current
      .catch(() => {})
      .then(writesDone)
      .then(() => {
        if (!latest) return;
        sayItSaved.current = sayIt;
        if (questionState?.current?.key === questionKey) questionState.current.sayItSaved = sayIt;
        onQuizStateChange?.();
      });
    return () => {
      latest = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sayIt]);
  // Until it's said, the word's IPA and recording stay hidden: the card, the options and the line's playback
  const sayItOpen = !!sayIt && !sayIt.said && !sayIt.skipped;
  // While it's open, the word, its line, Look up and the songs list are locked, as each shows the IPA (LYR-576):
  // a tap shakes the say-it row, which offers to skip the bonus and open what was tapped
  const [lockedTaps, setLockedTaps] = useState(0);
  const heldOpen = useRef<(() => void) | null>(null);
  const guardPeek = (open: () => void) => {
    if (!sayItOpen) return open();
    heldOpen.current = open;
    setLockedTaps((n) => n + 1);
    onLockedTap?.();
  };
  const skipBonus = () => {
    setSayIt((was) => (was ? { ...was, skipped: true } : was));
    const open = heldOpen.current;
    heldOpen.current = null;
    open?.();
  };
  // Skipped like above, so the IPA shows again, and no card comes back this review (LYR-671)
  const cannotSpeak = () => {
    heldOpen.current = null;
    skipBonus();
    onNoSayBonus();
  };
  const answeredRight = (correct: boolean, partial?: 'close' | 'hinted', details?: AnswerDetails) => {
    if (correct && offersSay && !noSayBonus) {
      const offered: SayItState = { hints: [], said: false };
      sayItSaved.current = offered;
      setSayIt(offered);
    }
    onAnswered(correct, partial, details);
  };
  // A listening quiz's recording played through once: from here the answer is timed (LYR-279)
  const [heard, setHeard] = useState(false);
  const stage = useStage();
  // The word as it was before its line was opened to be said: each word of the line earns on the way
  const beforeLine = useRef<WordEntry | null>(null);
  const saidIt = (word: WordEntry) => {
    stage?.arm('said', word);
    const hints = sayIt?.hints.length ?? 0;
    const earned = sayItGain(word, hints, Date.now());
    setSayIt((was) => (was ? { ...was, said: true, earned } : was));
    // The answer itself is saved first, so saying it adds to it rather than being written over
    sayItRecorded.current = flushPendingQuizSaves().then(() => useStore.getState().recordSayIt(entry.id, hints));
  };
  if (questionState) questionState.current = { key: questionKey, hints, pickSwitched, sayHints, cantSay, sayIt, sayItSaved: sayItSaved.current };
  // The hints wait 10 seconds, to give the answer a try first; a quiz coming back with one taken shows them at once
  const hintsReady = useDelayed(HINT_DELAY_MS, hints > 0 || sayHints.length > 0 || pickSwitched);
  // The tapped language flag, while its list of languages is open
  const [lineLanguageFrom, setLineLanguageFrom] = useState<Rect | null>(null);
  const translationHidden = kind === 'meaning' || !!item.noTranslation;
  const hintable = !!translation && !!line && lineAhead && (!speak || sayGap) && (kind === 'meaning' || !!lineWord);
  // The meanings asked about, and their synonyms for a translation that has none of them (LYR-561)
  const askedMeanings = [context?.definition, item.target?.answer, unsaved?.definition, meaning].filter((d): d is string => !!d?.trim());
  const askedSynonyms = useSynonyms(
    askedMeanings.map((text) => ({ text, partOfSpeech: text === meaning ? meaningType : undefined })),
    entry.language,
    !!translation && askedMeanings.length > 0 && !findPickedHighlight(translation, context) && !findMeaningHighlight(translation, askedMeanings),
  );
  const hintRanges = useMemo(() => {
    if (!hintable || !translation) return null;
    if (!askedMeanings.length) return null;
    return findPickedHighlight(translation, context) ?? findMeaningHighlight(translation, askedMeanings, askedSynonyms);
  }, [hintable, translation, context, item.target?.answer, unsaved?.definition, meaning, askedSynonyms]);
  // Once answered, the card's translation highlights the meaning whatever the quiz type
  const answeredRanges = useMemo(() => {
    if (!translation) return null;
    if (!askedMeanings.length) return null;
    return findPickedHighlight(translation, context) ?? findMeaningHighlight(translation, askedMeanings, askedSynonyms);
  }, [translation, context, item.target?.answer, unsaved?.definition, meaning, askedSynonyms]);
  const answeredTranslation = (text: string) => {
    if (!answeredRanges) return text;
    const font = { fontSize: styles.cardTranslation.fontSize };
    const parts: React.ReactNode[] = [];
    let at = 0;
    answeredRanges.forEach(([start, end], i) => {
      parts.push(text.slice(at, start));
      parts.push(<Text key={i} style={[font, styles.hintMatch]}>{text.slice(start, end)}</Text>);
      at = end;
    });
    parts.push(text.slice(at));
    return parts;
  };
  const revealed = sayGap ? sayHints.includes('reveal') : translationHidden && hints >= 1;
  const highlighted = sayGap ? sayHints.includes('highlight') : hints >= (translationHidden ? 2 : 1);
  // Saying a word without its audio: a hint plays it
  // How the word is said here: the switch button names what can't be used (the mic, Dictation, or speech at all)
  const [speechMode, setSpeechMode] = useState<SpeechMode>('recognizer');
  const audioHidden = !!item.blindAudio && speak && kind === 'meaning' && !answered && hints < 1 && !cantSay;
  const nextHint: 'reveal' | 'highlight' | 'audio' | null =
    audioHidden ? 'audio' : !hintable || answered || practice || sayGap ? null : translationHidden && hints === 0 ? 'reveal' : !highlighted && hintRanges ? 'highlight' : null;
  // A hinted answer doesn't tick its quiz type off, and on a refresh it takes the tick away (skills.ts)
  const [refreshing] = useState(() => !practice && isRefreshDue(entry, Date.now()));
  // A writing quiz shows the hidden translation for free and prices each hint on its own segment (LYR-291)
  const writing = isWritingQuiz(baseItem);
  const paid = paidHints(hints, { writing, translationHidden, pickSwitched: pickSwitched && !!pickVersion });
  // Showing the translation also turns a Hard writing quiz into the Easy one (LYR-291)
  const typeId = easedTypeId(item.typeId, hints > 0 && !pickSwitched);
  const eased = typeId !== item.typeId;
  // An Easy answer can't pass a refresh, and adds nothing to a type already ticked off, so it changes no type
  const easedKeeps = eased && (refreshing || isTicked(typeId ?? '', entry.quizTypes?.[typeId ?? '']));
  const hintCostsLevel = nextHint !== null && paid === 0 && !practice && (refreshing || !isTicked(typeId ?? '', entry.quizTypes?.[typeId ?? '']));
  const hintCostsPick = !practice && (refreshing || !isTicked((eased ? typeId : baseItem.typeId) ?? '', entry.quizTypes?.[(eased ? typeId : baseItem.typeId) ?? '']));
  const showPickHint = !!pickVersion && !pickSwitched && !answered && !practice;
  // One label for every hint in the section: what this answer loses if a hint is used now
  const hintSectionCost = writing ? null : hintCost({ costs: hintCostsLevel, refreshing });
  // Pick from 4 leaves no writing to score, so it costs all the points even after another hint
  const nextCost = writing && nextHint ? writingHintCost(nextHint, { costs: hintCostsLevel, refreshing }) : 0;
  const pickCost = writingHintCost('pick', { costs: hintCostsPick, refreshing });
  const hintedTranslation = (text: string) => {
    if (!highlighted || !hintRanges) return text;
    // Text sets its own font size on nested Text, so the parts are given this one
    const font = { fontSize: styles.hint.fontSize };
    const parts: React.ReactNode[] = [];
    let at = 0;
    hintRanges.forEach(([start, end], i) => {
      parts.push(text.slice(at, start));
      parts.push(<Text key={i} style={[font, styles.hintMatch]}>{text.slice(start, end)}</Text>);
      at = end;
    });
    parts.push(text.slice(at));
    return parts;
  };
  const hintText = revealed && !answered ? translation : shownHint;
  const hintShown = (showHint || (revealed && !!translation)) && !answered;
  // The speaking gap quiz's hints that can be taken now: Highlight only once the translation shows
  const sayHintsOpen: SayHint[] = !sayGap || answered || practice || cantSay ? [] : [
    'meanings',
    ...(translationHidden && translation ? (['reveal'] as SayHint[]) : []),
    ...(hintRanges && (!translationHidden || sayHints.includes('reveal')) ? (['highlight'] as SayHint[]) : []),
  ];
  // A hint costs only when the answer would earn the type's points: not yet ticked off, or a refresh
  const sayHintCosts = !practice && (refreshing || !isTicked(item.typeId ?? '', entry.quizTypes?.[item.typeId ?? '']));
  const sayPoints = hintedTypePoints(sayHints.length);
  // Hints taken, for what a right answer is worth: "I can't say it" counts as one that keeps nothing
  const quizHints = (sayGap ? sayHints.length : paid) + (cantSay ? 1 : 0);
  const quizHintPoints = cantSay ? 0 : sayGap ? sayPoints : quizHintedPoints(paid);
  // A speaking quiz's word in its line, which time it comes up, for the line drawn like Learn's (LYR-201)
  const sayOccurrence = speak && line && lineWord && wordAt ? occurrenceAt(line, lineWord, wordAt.start) : 1;
  const switchSpeaking = () => {
    pauseSpeakingQuizzes();
    if (Platform.OS === 'android') ToastAndroid.show('Voice quiz paused for 5 minutes', ToastAndroid.SHORT);
    if (!askedItem.forced) {
      const { words, songs } = useStore.getState();
      const other = fallbackForSpeaking(askedItem, words, songs);
      // Only speaking types are left for this word: another word takes its place
      if (!other && !practice) return onWrongLanguage();
      setFallback(other);
    }
    setNoAudio(true);
  };
  // The quiz type's name and whether it's the Easy or Hard version; a refresh is always Hard
  const quizTypeInfo = skillType(typeId);
  const quizTypeName = (QUIZ_TYPES.find((t) => t.id === typeId)?.label ?? quizTypeInfo?.name)?.replace(/:? no translation$/, '').replace(/, no translation$/, '');
  const typedAnswer = (!!ipa && kind === 'lyric') || !!item.typed;
  const centeredQuiz = !!(speak || listen || ipa) || (!!isWide && !typedAnswer);
  // What a right answer is worth now, with the hints taken; gone once answered, when the skills show what it earned.
  // A quiz swapped for an easier pick that keeps nothing is worth 0
  const worth = answered || practice ? undefined
    : (pickSwitched && !!pickVersion) || easedKeeps ? 0
    : answerGain(useStore.getState().words.find((w) => w.id === entry.id) ?? entry, typeId, quizHints, quizHintPoints, Date.now(), context?.definition);
  const skillWorth = useMemo(() => {
    if (worth === undefined) return undefined;
    const word = useStore.getState().words.find((w) => w.id === entry.id) ?? entry;
    return pillWorth(skillGains(word, { ...word, ...afterTypeAnswer(word, typeId, true, quizHints > 0, Date.now(), context?.definition, quizHintPoints) }));
  }, [worth, entry, typeId]);
  useEffect(() => {
    onTypeTag(quizTypeInfo && quizTypeName ? { name: quizTypeName, hard: quizTypeInfo.version === 'hard', refresh: refreshing, centered: centeredQuiz, worth, skillWorth, asked: context?.definition } : null);
    return () => onTypeTag(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizTypeName, quizTypeInfo?.version, refreshing, centeredQuiz, worth, skillWorth, context?.definition]);
  return (
    <View style={styles.question}>
      {/* Where the word stands in the Prioritize list, not tappable: Words would show the answer (LYR-189) */}
      {!answered && <QuizStandingPill entry={entry} isWide={isWide} centered={listen || speak} />}
      {showLine && !answered && speak && lineWord && wordAt ? (
        // A speaking quiz's line as Learn draws it, in the words' level colors, without IPA (LYR-201): the
        // gap quiz blanks the word out until "I can't say it" shows it, Say the word marks it
        <View style={styles.sayLine}>
          <ContextLyricLine
            line={kind === 'lyric' && !cantSay ? `${gapRepeats(line!.slice(0, wordAt.start), lineWord)}${GAP}${gapRepeats(line!.slice(wordAt.end), lineWord)}` : line!}
            word={kind === 'lyric' && !cantSay ? undefined : lineWord}
            occurrence={sayOccurrence}
            song={song}
            languages={[entry.language]}
            translation={translation ?? undefined}
            fontSize={styles.line.fontSize}
            showIpa={false}
            showMeanings={sayHints.includes('meanings')}
            gapToken={GAP}
            centered
            // Tighter rows than Learn's, with room above the words only once meanings show there
            lineHeightRatio={1.35}
            annotationRoom={sayHints.includes('meanings')}
          />
        </View>
      ) : showLine && !answered && (
        <Text style={[styles.line, speak && styles.lineCentered]}>
          {lineWord && wordAt ? (
            <>
              {kind === 'lyric' && !answered && !listen ? gapRepeats(line!.slice(0, wordAt.start), lineWord) : line!.slice(0, wordAt.start)}
              {kind === 'lyric' && !answered && !listen ? (
                GAP
              ) : (
                <Text style={[styles.line, styles.lineWord, kind === 'lyric' && styles.lineAnswer]}>{lineWord}</Text>
              )}
              {kind === 'lyric' && !answered && !listen ? gapRepeats(line!.slice(wordAt.end), lineWord) : line!.slice(wordAt.end)}
            </>
          ) : (
            line
          )}
        </Text>
      )}
      {showLine && songName && !answered && !inline ? (
        <View style={styles.songRow}>
          <Text style={[styles.songName, { flexShrink: 1 }]}>
            {artistName ? `${songName} · ${artistName}` : songName}
            {unsaved && !savedLine ? ' · not saved here yet' : ''}
          </Text>
          {songId && line ? (
            <BusyTouchable spinnerColor={Colors.primaryLight}
              hitSlop={10}
              onPress={() => {
                onCloseReview('song');
                openSongAtLine(songId, { word: entry.word, line, occurrence: context?.occurrence });
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open ${songName} at this line`}
            >
              <Ionicons name="open-outline" size={18} color={Colors.primaryLight} />
            </BusyTouchable>
          ) : null}
        </View>
      ) : null}
      {showLine && !answered && !inline ? snippetRow : null}
      {!answered && !practice && songId && song && line ? (
        <View>
          <LanguageSelect
            anchor={lineLanguageFrom}
            onClose={() => setLineLanguageFrom(null)}
            priorityLanguages={song.originalLanguages}
            value={lineLanguagesOf(song, line, useStore.getState().words)?.[0] ?? ''}
            onValueChange={(language) => {
              const current = lineLanguagesOf(song, line, useStore.getState().words)?.[0] ?? '';
              if (!language || isSameLanguage(language, current)) return;
              // Same setting as holding the line in Learn: the song's own language takes it off
              const key = lineIgnoreKey(line);
              const next = { ...(song.lineLanguages ?? {}) };
              if (isSameLanguage(language, song.originalLanguages?.[0] ?? '')) delete next[key];
              else next[key] = language;
              void useStore.getState().updateSong(song.id, { lineLanguages: Object.keys(next).length ? next : undefined });
              onWrongLanguage();
            }}
          />
        </View>
      ) : null}
      {listen && !answered && <ListenAudio entry={entry} autoPlay onAutoPlayDone={() => { setHeard(true); startSong(); }} onReplay={practice ? undefined : duckQuizSong} onReplayEnd={practice ? undefined : unduckQuizSong} big={isWide} replayKeys="main" keyHint={item.typed || isTypedQuiz(entry.masteryLevel, kind) ? 'Enter' : 'Space'} />}
      {ipa && !answered && <Text style={styles.ipa}>{formatIpa(ipa, true)}</Text>}
      {hintShown && item.way !== 'word' ? <Text style={[styles.hint, speak && styles.lineCentered]}>{hintedTranslation(hintText!)}</Text> : null}
      <WordQuiz
        hideLevelTrack
        quickBonus
        seenBefore={seenBefore}
        // A speaking quiz's IPA and recordings go under the mic, so the mic stays clear of the skills panel (LYR-201)
        belowSpeak={speak ? (
          <View style={styles.sayBelow}>
            {speakIpa && <Text style={styles.ipa}>{formatIpa(speakIpa, true)}</Text>}
            {kind === 'meaning' && !audioHidden && <ListenAudio key={cantSay ? 'again' : 'asked'} entry={entry} big={isWide} autoPlay={cantSay} />}
            {/* "I can't say it" in a gap quiz: the word's recording plays, to be said after it */}
            {kind === 'lyric' && cantSay ? (
              <View style={styles.sayAudio}>
                <AnswerAudio entry={entry} autoPlay />
              </View>
            ) : null}
          </View>
        ) : undefined}
        aboveGiveUp={sayHintsOpen.length ? (
          <DelayedReveal shown={hintsReady} gap={QUIZ_GAP}>
          <View style={styles.hintSection}>
            <View style={styles.hintLabelRow} accessible accessibilityLabel={sayHintCosts ? `Hints. This answer earns ${sayPoints} points of ${TYPE_POINTS}` : 'Hints'}>
              <Text style={styles.hintLabelTitle}>Hints</Text>
              {sayHintCosts ? (
                <>
                  <Text style={styles.hintLabel}> · this answer earns </Text>
                  {sayHints.length ? <Text style={[styles.hintLabel, styles.hintLabelStruck]}>+{TYPE_POINTS}</Text> : null}
                  <Text style={styles.hintLabelTitle}>{sayHints.length ? ' ' : ''}+{sayPoints}</Text>
                </>
              ) : null}
            </View>
            <View style={styles.sayHintRow}>
              {sayHintsOpen.filter((h) => h !== 'highlight').map((h) => (
                <SayHintButton key={h} hint={h} used={sayHints.includes(h)} costs={sayHintCosts} onPress={() => setSayHints((was) => (was.includes(h) ? was : [...was, h]))} />
              ))}
            </View>
            {/* Highlight slides in once the translation shows */}
            {sayHintsOpen.includes('highlight') ? (
              <Animated.View entering={FadeIn.duration(450)} layout={LinearTransition.duration(450).easing(Easing.out(Easing.cubic))} style={styles.sayHintRow}>
                <SayHintButton hint="highlight" used={sayHints.includes('highlight')} costs={sayHintCosts} onPress={() => setSayHints((was) => (was.includes('highlight') ? was : [...was, 'highlight']))} />
              </Animated.View>
            ) : null}
          </View>
          </DelayedReveal>
        ) : nextHint || showPickHint ? (
        <DelayedReveal shown={hintsReady} gap={QUIZ_GAP}>
        <View style={styles.hintSection}>
          <View style={styles.hintLabelRow} accessible accessibilityLabel={hintCostLabel(hintSectionCost)}>
            <Text style={styles.hintLabelTitle}>Hints</Text>
            {hintSectionCost?.kind === 'lose' ? (
              <>
                <Text style={styles.hintLabel}> · </Text>
                <Text style={styles.hintLabelTitle}>−{QUIZ_HINT_COST}</Text>
                <Text style={styles.hintLabel}> points</Text>
              </>
            ) : hintSectionCost?.kind === 'refresh' ? (
              <Text style={styles.hintLabel}> · −{hintSectionCost.points} points</Text>
            ) : null}
          </View>
          <View style={styles.hintSegments}>
            {nextHint ? (
              <BusyTouchable spinnerColor={Colors.primaryLight}
                onPress={() => setHints(hints + 1)}
                hitSlop={4}
                style={styles.hintSegment}
                accessibilityRole="button"
                accessibilityLabel={`Hint: ${nextHint === 'audio' ? 'hear the word' : nextHint === 'reveal' ? 'show the translation' : 'highlight the meaning in the translation'}${nextCost ? `, costs ${nextCost} points` : ''}`}
              >
                <Ionicons name={nextHint === 'audio' ? 'volume-high-outline' : nextHint === 'reveal' ? 'bulb-outline' : 'color-wand-outline'} size={16} color={Colors.primaryLight} />
                <Text style={styles.hintButtonText}>{hintSegmentLabel(nextHint)}</Text>
                {nextCost ? <Text style={styles.hintSegmentCost}>−{nextCost}</Text> : null}
              </BusyTouchable>
            ) : null}
            {showPickHint ? (
              <BusyTouchable spinnerColor={Colors.primaryLight}
                onPress={() => {
                  setHints((h) => Math.max(h, 1));
                  setPickSwitched(true);
                }}
                hitSlop={4}
                style={[styles.hintSegment, nextHint ? styles.hintSegmentDivided : null]}
                accessibilityRole="button"
                accessibilityLabel={`Hint: switch to picking from 4${pickCost ? `, costs ${pickCost} points` : ''}`}
              >
                <Ionicons name="list-outline" size={16} color={Colors.primaryLight} />
                <Text style={styles.hintButtonText}>{PICK_SEGMENT_LABEL}</Text>
                {pickCost ? <Text style={styles.hintSegmentCost}>−{pickCost}</Text> : null}
              </BusyTouchable>
            ) : null}
          </View>
        </View>
        </DelayedReveal>
        ) : null}
        onShownEntry={(word, quick, mid) => {
          if (!lineOpen) beforeLine.current = word;
          onShownEntry?.(word, quick, mid);
        }}
        awaitsAudio={listen && !heard}
        onReportLanguage={!practice && songId && song && line && !item.lineAfter ? setLineLanguageFrom : undefined}
        // Remounted for the swapped quiz, so how it's answered (typed or picked) is decided again
        key={`${noAudio ? 'swapped' : 'asked'}${pickSwitched && pickVersion ? '-pick' : ''}`}
        entry={entry}
        kind={kind}
        boostLine={reviewBoostLine(kind, line, offersSay)}
        meaning={item.target?.answer}
        prompt={
          speak ? (
            kind === 'meaning' ? (
              <>
                Say <Text style={styles.quizWord}>{entry.word}</Text> {cantSay ? 'after hearing it' : 'out loud'}
              </>
            ) : cantSay ? (
              'Say it after hearing it'
            ) : lineWord ? (
              'Say the word that goes in the gap'
            ) : (
              'Say the word that means this'
            )
          ) : kind === 'meaning' && ipa && !answered ? (
            'What does this word mean?'
          ) : kind === 'meaning' && listen && !answered ? (
            'What does the word you heard mean?'
          ) : kind === 'meaning' ? (
            <>
              What does <Text style={styles.quizWord}>{entry.word}</Text> mean{showLine && !unsaved ? ' here' : ''}?
            </>
          ) : ipa ? (
            'Spell the word pronounced like this'
          ) : listen ? (
            'Which word did you hear?'
          ) : item.way === 'word' ? (
            // The meaning is the question itself, so it's part of the prompt rather than a hint above it
            <>
              {item.typed ? 'Type the word that means' : 'Which word means'} <Text style={styles.quizWord}>{item.target?.answer}</Text>
              {item.typed ? '' : '?'}
            </>
          ) : lineWord ? (
            'Which word goes in the gap?'
          ) : (
            'Which word means this?'
          )
        }
        build={() => item.quiz}
        onPickCheck={onPickCheck}
        restoreRef={quizState}
        restoreKey={`${entry.id}-${practice ? "r" : "f"}`}
        onRestoreChange={onQuizStateChange}
        onAnswered={answeredRight}
        hideAnswerIpa={sayItOpen}
        answerIpa={answerIpa}
        isWide={isWide}
        practice={practice}
        typed={(!!ipa && kind === 'lyric') || !!item.typed}
        fixedType={!!item.typeId}
        wordOnly={item.way === 'word'}
        spoken={speak}
        onSpeechMode={setSpeechMode}
        force={item.forced || !!item.typeId}
        noHint={item.noTranslation && !eased}
        switchedHint={(pickSwitched && !!pickVersion) || easedKeeps}
        hints={quizHints}
        hintPoints={quizHintPoints}
        // A speaking quiz's actions sit together in one box (LYR-201)
        renderGiveUp={speak ? (giveUp) => (
          <View style={styles.sayActions}>
            {kind === 'lyric' ? <SayAction icon="help-circle-outline" label="I don't remember" onPress={giveUp} /> : null}
            {!cantSay && speechMode !== 'none' ? <SayAction icon="volume-medium-outline" label="I can't say it" onPress={() => setCantSay(true)} /> : null}
            <SayAction icon="swap-horizontal" label={speechMode === 'none' ? `No speech on this ${speechDeviceWord()}? Try another quiz` : speechMode === 'dictation' ? "Can't use dictation?" : "Can't use the mic?"} onPress={switchSpeaking} />
          </View>
        ) : undefined}
        noAudio={!!item.blindAudio}
        ipaShown={!!speakIpa || !!ipa}
        audio={!listen}
        listenQuiz={!!listen}
        onLookUpWord={onCloseReview}
        guardOpen={guardPeek}
        missedNote="Again at the end"
        // A pick quiz's options stay put once answered and grow into their meanings and IPA (LYR-163)
        keepOptions
        // The songs and Top #n pills sit in the word card (LYR-163)
        hideFacts
        renderAnswered={(current, correct, verdict) => ({
          // The word card and the line's context above, the kept options at the bottom (LYR-163)
          top: (
          <>
            <Reveal delay={REVEAL.word}>
              <AnsweredWordCard entry={current} replayKeys={listen ? 'main' : undefined} ipa={sayItOpen ? undefined : answerIpa} meaning={meaning} partOfSpeech={meaningType} autoPlay={correct} hideAudio={sayItOpen} locked={sayItOpen} correct={correct} verdict={verdict} onLookUp={() => guardPeek(() => onLookUp(entry, line, songId, songName))} facts={<WordFacts entry={current} onLookUpWord={onCloseReview} guardOpen={guardPeek} segmented />} wrong={<WrongPill entry={current} />} note={practice ? null : <NextQuizNote entry={current} skill={skillType(item.typeId)?.skills[0]} />} />
            </Reveal>
            {line ? (
              <Reveal delay={REVEAL.context}>
              <TouchableOpacity
                activeOpacity={songId ? 0.7 : 1}
                disabled={!songId}
                onPress={() =>
                  guardPeek(() => {
                    onCloseReview('song');
                    openSongAtLine(songId!, { word: entry.word, line, occurrence: context?.occurrence });
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`Open ${songName ?? 'the song'} at this line`}
                style={styles.lineCard}
              >
                <BelowMark />
                {sayItOpen && songId ? <Ionicons name="lock-closed-outline" size={14} color={Colors.textMuted} style={styles.lineLock} accessibilityLabel="Locked until you say the word" /> : null}
                <Text style={styles.cardLine}>
                  {lineWord && wordAt ? (
                    <>
                      {line.slice(0, wordAt.start)}
                      <Text style={[styles.cardLine, styles.lineWord, styles.lineAnswer]}>{lineWord}</Text>
                      {line.slice(wordAt.end)}
                    </>
                  ) : (
                    line
                  )}
                </Text>
                {translation ? <Text style={styles.cardTranslation}>{answeredTranslation(translation)}</Text> : null}
                {snippetRow}
                {inline && !(!practice && unsaved) ? null : (
                <View style={styles.songRow}>
                  <Text style={[styles.songName, { flex: 1 }]} numberOfLines={2}>
                    {inline ? '' : songName ? (artistName ? `${songName} · ${artistName}` : songName) : ''}
                  </Text>
                  {!practice && unsaved && (
                    <BusyTouchable spinnerColor={Colors.primaryLight}
                      onPress={saveLine}
                      disabled={savedLine}
                      hitSlop={6}
                      style={styles.iconButton}
                      accessibilityRole="button"
                      accessibilityLabel={savedLine ? `Saved this line to ${entry.word}` : `Save this line to ${entry.word}`}
                    >
                      <Ionicons name={savedLine ? 'checkmark-circle' : 'bookmark-outline'} size={15} color={savedLine ? Colors.success : Colors.primaryLight} />
                      <Text style={[styles.iconButtonText, savedLine && { color: Colors.success }]}>{savedLine ? 'Saved' : 'Save'}</Text>
                    </BusyTouchable>
                  )}
                  {inline || sayItOpen ? null : <PlayLineButton song={song} line={line} style={styles.iconButton} />}
                  {songId && !inline ? (
                    <BusyTouchable spinnerColor={Colors.primaryLight}
                      hitSlop={6}
                      style={styles.iconButton}
                      onPress={() =>
                        guardPeek(() => {
                          onCloseReview('song');
                          openSongAtLine(songId, { word: entry.word, line, occurrence: context?.occurrence });
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${songName} at this line`}
                    >
                      <Ionicons name="open-outline" size={15} color={Colors.primaryLight} />
                    </BusyTouchable>
                  ) : null}
                </View>
                )}
              </TouchableOpacity>
              </Reveal>
            ) : null}
          </>
          ),
          // Say it for Speaking, under the kept options (LYR-205)
          bottom: correct && sayIt && (sayIt.said || !noSayBonus) ? (
            <FollowedCards style={styles.sayCards}>
              {lineOpen ? null : <SayItRow entry={current} ipa={savedIpa} state={sayIt} lockedTaps={lockedTaps} onSkip={skipBonus} onCannotSpeak={cannotSpeak} onHint={(hint) => setSayIt((was) => (was && !was.hints.includes(hint) ? { ...was, hints: [...was.hints, hint] } : was))} onSaid={() => saidIt(current)} />}
              {/* Once the word is said, the rest of its line can be too (LYR-374) */}
              {sayIt.said && line ? (
                <SayMore
                  entry={current}
                  line={line}
                  song={song}
                  open={lineOpen}
                  onOpen={(open) => setSayIt((was) => (was ? { ...was, lineOpen: open, line: undefined } : was))}
                  progress={sayIt.line}
                  onProgress={(progress) => setSayIt((was) => (was ? { ...was, line: progress } : was))}
                  others={sayIt.others ?? []}
                  lineEarned={sayIt.lineEarned}
                  onOther={(id) => setSayIt((was) => (was ? { ...was, others: [...(was.others ?? []), id] } : was))}
                  onLine={(earned) => {
                    stage?.arm('line', beforeLine.current);
                    setSayIt((was) => (was ? { ...was, lineEarned: earned } : was));
                  }}
                />
              ) : null}
            </FollowedCards>
          ) : undefined,
        })}
      />
      {listen && !answered && <SwitchQuizButton onPress={() => setNoAudio(true)} />}
    </View>
  );
}

/** A whole line typed from hearing it on Spotify or from its translation, each saved word in it scored */
function ReviewLineQuestion({
  item,
  practice,
  lookUpRef,
  quizState,
  onAnswered,
  onLookUp,
  onTypeTag,
  seen,
}: {
  /** The lines earlier quizzes of this review showed */
  seen: SeenLine[];
  onTypeTag: (tag: TypeTag | null) => void;
  item: ReviewItem;
  practice: boolean;
  lookUpRef: React.MutableRefObject<(() => void) | null>;
  quizState: React.MutableRefObject<{ key: string; state: any } | null>;
  onAnswered: (verdicts: { id: string; correct: boolean }[]) => void;
  onLookUp: (entry: WordEntry, line?: string | null, songId?: string, songName?: string) => void;
}) {
  const lt = item.lineTyping!;
  const line = item.line ?? '';
  const song = useStore((s) => s.songs.find((x) => x.id === lt.songId));
  const seenIds = useMemo(() => lt.graded.filter((g) => seenInLines(g.entry, seen)).map((g) => g.entry.id), [lt, seen]);
  // Heard lines that can't be played are typed from the translation instead
  const [mode, setMode] = useState(lt.mode);
  const playback = useLinePlayback(mode === 'listen' ? song : undefined, line);
  const [missed, setMissed] = useState<string[]>([]);
  // Song mode plays the song for a line typed from its translation; a heard line plays on its own
  useEffect(() => {
    if (!practice && mode === 'translate' && song) void playQuizSong(song.songName, song.artistName ?? '', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  // Look up opens the first word missed, else the word the line was picked for
  const lookUpEntry = lt.graded.find((g) => missed.includes(g.entry.id))?.entry ?? item.entry;
  lookUpRef.current = () => onLookUp(lookUpEntry, line, lt.songId, song?.songName);
  const [done, setDone] = useState(() => quizState.current?.key.startsWith(`line-${item.entry.id}-`) && !!quizState.current.state?.result);
  const cantPlay = () => {
    if (done) return;
    if (lt.translation) setMode('translate');
    // Nothing else to ask it from: it's let go, saving nothing
    else onAnswered([]);
  };
  // A line with no time in the synced lyrics (or none at all) is typed from its translation right away
  useEffect(() => {
    if (mode === 'listen' && playback.ready === false) cantPlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, playback.ready]);
  useEffect(() => {
    onTypeTag({ name: skillType(`line-${mode}`)?.name ?? '', hard: true });
    return () => onTypeTag(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  return (
    <View style={styles.question}>
      <LineTypingQuiz
        key={mode}
        line={line}
        mode={mode}
        language={lt.language}
        translation={lt.translation}
        songLabel={song ? (song.artistName ? `${song.songName} · ${song.artistName}` : song.songName) : undefined}
        setup={lt}
        practice={practice}
        canPlay={playback.ready}
        playing={playback.playing}
        onPlay={() => void playback.play()}
        onCantPlay={cantPlay}
        missedNote="Again at the end"
        quickBonus
        seenIds={seenIds}
        onAnswered={(verdicts) => {
          setDone(true);
          setMissed(verdicts.filter((v) => !v.correct).map((v) => v.id));
          onAnswered(verdicts);
        }}
        restoreRef={quizState}
        restoreKey={`line-${item.entry.id}-${practice ? 'r' : 'f'}-${mode}`}
      />
    </View>
  );
}

/** The word once answered: its level, recordings, IPA and meaning */
function AnsweredWordCard({ entry, ipa, meaning, partOfSpeech, autoPlay = false, hideAudio = false, locked = false, correct, verdict, onLookUp, facts, wrong, note, replayKeys }: { replayKeys?: 'main'; /** Tapping the word won't open it until it's said for Bonus Speaking (LYR-576) */ locked?: boolean; /** When the word's next quiz counts and what it was asked earlier today, at the bottom (LYR-209) */ note?: React.ReactNode; /** The recording stays hidden, e.g. until the word is said for Speaking (LYR-205); shown again, it plays */ hideAudio?: boolean; onLookUp?: () => void; /** The word's songs and Top #n, beside Don't count */ facts?: React.ReactNode; /** How often it was answered wrong, a pill of its own on the Don't count line (LYR-167) */ wrong?: React.ReactNode; entry: WordEntry; ipa?: string; meaning?: string; partOfSpeech?: string; autoPlay?: boolean; correct?: boolean; verdict?: AnsweredVerdict }) {
  const level = entry.masteryLevel ?? 'Seen';
  const answered = correct !== undefined;
  // A pick quiz's options stay above this card with their meanings, so the card doesn't repeat the wrong pick
  const options = verdict?.options;
  const given = options ? undefined : verdict?.given;
  const missedWord = given && verdict?.part === 'word' ? given : undefined;
  // A typing slip: the word with what was missed marked, and what was typed under it
  const diff = verdict?.typed ? slipDiff(verdict.typed, entry.word) : null;
  const missedMeaning = given && verdict?.part === 'meaning' ? given : undefined;
  // The options already show each meaning
  const shownMeaning = meaning && !options ? shownDefinition(meaning, partOfSpeech) : '';
  // At 100%, the score waits for the skills to fly into the word, then both light up (LYR-430)
  const stage = useStage();
  const now = useCelebrating();
  useLayoutEffect(() => stage?.check(entry), [entry, stage]);
  const celebrated = now.active?.word && now.active.entryId === entry.id ? now.active : null;
  const lit = !!celebrated && now.lit;
  const score = celebrated && !lit ? celebrated.from : wordScore(entry);
  const chip = (
    <View style={[styles.levelChip, { backgroundColor: getMasteryLevelColor(celebrated ? scoreLevel(score) : level) }]}>
      <Text style={styles.levelChipText}>{`${score}%`}</Text>
    </View>
  );
  return (
    <View style={[styles.wordCard, answered && (verdict?.close ? styles.wordCardClose : correct ? styles.wordCardRight : styles.wordCardWrong)]}>
      <BelowMark />
      {lit ? <CardRings radius={14} /> : null}
      <View style={styles.wordCardTop}>
        {lit ? <Pop style={styles.chipPop}>{chip}</Pop> : chip}
        {answered && (
          <View style={[styles.verdictPill, verdict?.close ? styles.verdictPillClose : correct ? styles.verdictPillRight : styles.verdictPillWrong]}>
            <Ionicons name={correct ? 'checkmark' : 'close'} size={14} color={verdict?.close ? Colors.warning : correct ? Colors.success : Colors.danger} />
            <Text style={[styles.verdictPillText, { color: verdict?.close ? Colors.warning : correct ? Colors.success : Colors.danger }]}>{verdict?.close ? 'Close · ½' : correct ? 'Correct' : 'Wrong'}</Text>
          </View>
        )}
        <View style={{ marginLeft: 'auto' }}>
          {hideAudio ? (locked ? <Ionicons name="lock-closed-outline" size={14} color={Colors.textMuted} accessibilityLabel="Locked until you say the word" /> : null) : <AnswerAudio entry={entry} collapsed autoPlay={autoPlay} replayKeys={replayKeys} />}
        </View>
      </View>
      <View style={styles.wordRow}>
        {missedWord && !diff ? <Text style={styles.missedWord}>{missedWord}</Text> : null}
        <View ref={stage?.word} collapsable={false} style={styles.cardWordBox}>
        {lit && !diff ? <HoppingWord word={entry.word} style={styles.cardWord} /> : (
        <Text style={styles.cardWord} onPress={onLookUp} suppressHighlighting accessibilityRole={onLookUp ? 'link' : undefined} accessibilityLabel={onLookUp ? `Look up ${entry.word}` : undefined}>
          {diff ? <TypedDiff ops={diff} side="answer" fontSize={24} bold /> : entry.word}
        </Text>
        )}
        </View>
        {ipa ? <Text style={styles.cardIpa}>{formatIpa(ipa, true)}</Text> : null}
      </View>
      {diff ? (
        <View style={styles.typedRow} accessibilityLabel={`You typed ${verdict?.typed}`}>
          <Ionicons name="pencil" size={12} color={Colors.textMuted} />
          <Text style={styles.typedWord}>
            <TypedDiff ops={diff} side="typed" fontSize={15} />
          </Text>
        </View>
      ) : null}
      {shownMeaning || missedMeaning ? (
        <Text style={styles.cardMeaning}>
          {missedMeaning ? (
            <>
              <Text style={[styles.cardMeaning, styles.missedMeaning]}>{missedMeaning}</Text>
              {'  '}
              <Text style={[styles.cardMeaning, styles.rightMeaning]}>{shownMeaning}</Text>
            </>
          ) : (
            shownMeaning
          )}
        </Text>
      ) : null}
      {/* The word's songs and Top #n as one split pill, left of Don't count (LYR-163). Wrong once is a pill of
          its own on Don't count's line, the two wrapping together under the split pill when it needs the width (LYR-167) */}
      {facts || wrong || verdict?.side ? (
        <View style={styles.factsRow}>
          {facts ? <View style={styles.factsBox}>{facts}</View> : null}
          {wrong || verdict?.side ? (
            <View style={styles.sideLine}>
              {wrong}
              {verdict?.side ? <View style={styles.factsSide}>{verdict.side}</View> : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {missedWord && verdict?.givenMeaning ? (
        <Text style={styles.givenMeaning} numberOfLines={2}>
          <Text style={styles.givenWord}>{missedWord}</Text>
          {` means ${verdict.givenMeaning}`}
        </Text>
      ) : null}
      {note}
    </View>
  );
}

const styles = StyleSheet.create({
  historyButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceLight },
  historyLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, marginTop: 4 },
  historyLinkText: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  wordCard: { backgroundColor: Colors.surfaceLight, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, padding: 12, gap: 6 },
  wordCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 26 },
  levelChip: { borderRadius: Radius.badge, paddingHorizontal: 7, paddingVertical: 3 },
  levelChipText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4, color: Colors.background },
  wordRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10 },
  // Over what's beside it while it pops
  chipPop: { zIndex: 1 },
  cardWordBox: { flexShrink: 1 },
  cardWord: { fontSize: 24, fontWeight: '700', color: Colors.text },
  cardIpa: { fontSize: 15, color: Colors.textSecondary },
  cardMeaning: { fontSize: 15, color: Colors.text },
  // The answer's verdict, inside the word card so the word shows once
  wordCardRight: { borderColor: 'rgba(0, 184, 148, 0.55)', backgroundColor: '#1F3040' },
  wordCardClose: { borderColor: 'rgba(253, 203, 110, 0.55)', backgroundColor: '#383A33' },
  wordCardWrong: { borderColor: 'rgba(255, 107, 107, 0.55)', backgroundColor: '#33263A' },
  verdictPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: Radius.badge, paddingLeft: 6, paddingRight: 9, paddingVertical: 2 },
  verdictPillRight: { backgroundColor: 'rgba(0, 184, 148, 0.16)' },
  verdictPillClose: { backgroundColor: 'rgba(253, 203, 110, 0.16)' },
  verdictPillWrong: { backgroundColor: 'rgba(255, 107, 107, 0.16)' },
  verdictPillText: { fontSize: 13, fontWeight: '700' },
  typedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  typedWord: { fontSize: 15, color: Colors.text, letterSpacing: 0.3, flexShrink: 1 },
  missedWord: { fontSize: 19, fontWeight: '600', color: Colors.danger, textDecorationLine: 'line-through' },
  // The meaning keeps its width, and a long note (Not counted · Again at the end) goes under it, to the right
  factsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 },
  factsBox: { flexShrink: 1, maxWidth: '100%' },
  // Wrong once on the left and Don't count on the right, filling what the split pill leaves
  sideLine: { flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6, maxWidth: '100%' },
  factsSide: { marginLeft: 'auto' },
  givenMeaning: { fontSize: 13, color: Colors.textSecondary },
  givenWord: { color: Colors.danger, fontWeight: '600' },
  missedMeaning: { color: Colors.danger, textDecorationLine: 'line-through' },
  rightMeaning: { color: Colors.success, fontWeight: '700' },
  lineLock: { position: 'absolute', top: 10, right: 10 },
  lineCard: { backgroundColor: Colors.background, borderRadius: Radius.card, borderWidth: 1, borderColor: Colors.border, padding: 12, gap: 6 },
  cardLine: { fontSize: 16, color: Colors.text, lineHeight: 22 },
  cardTranslation: { fontSize: 13, color: Colors.textSecondary, fontStyle: 'italic' },
  iconButton: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.button, paddingHorizontal: 8, height: 32, justifyContent: 'center', minWidth: 32 },
  iconButtonText: { fontSize: 12, fontWeight: '600', color: Colors.primaryLight },
  wrongLanguageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  songRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: CARD_PADDING,
    gap: REVIEW_CARD_GAP,
  },
  cardWide: {
    maxWidth: 640,
  },
  // In Learn's Quiz mode, filling the space under the header. No frame: it's part of the screen, not a dialog over it
  inlineCard: {
    flex: 1,
    paddingHorizontal: CARD_PADDING,
    paddingVertical: 12,
    gap: REVIEW_CARD_GAP,
  },
  inlineBody: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  langPills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  langPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.badge, borderWidth: 1, borderColor: Colors.border },
  langPillFlag: { fontSize: 13 },
  langPillText: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  progressBar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  segments: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  body: {
    gap: 8,
  },
  bodyAboveDock: { paddingBottom: SKILLS_DOCK_GAP },
  // The quiz's scroll reaches out through the card's padding, so its scrollbar runs beside the content, not over it.
  // The content keeps its place by the same padding
  quizScroll: { marginHorizontal: -CARD_PADDING },
  quizScrollBody: { paddingHorizontal: CARD_PADDING },
  typeTagRow: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typeTagName: {
    flexShrink: 1,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  typeTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  question: {
    gap: 6,
  },
  line: {
    fontSize: 18,
    color: Colors.text,
  },
  lineWord: {
    fontWeight: '700',
  },
  lineAnswer: {
    color: Colors.success,
  },
  ipa: {
    fontSize: 26,
    color: Colors.text,
    textAlign: 'center',
    paddingVertical: 8,
  },
  songName: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  hint: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  hintMatch: { fontWeight: '700', fontStyle: 'normal', color: Colors.text },
  lineCentered: {
    textAlign: 'center',
  },
  hintSection: {
    alignSelf: 'stretch',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.surface,
  },
  hintLabelRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', paddingHorizontal: 2 },
  hintLabel: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  hintLabelTitle: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  hintLabelStruck: { textDecorationLine: 'line-through' },
  hintSegments: { flexDirection: 'row', borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.button, overflow: 'hidden' },
  // Each segment grows from its own text width, so a longer label gets the wider half and stays on one line
  hintSegment: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 8 },
  hintSegmentDivided: { borderLeftWidth: 1, borderLeftColor: Colors.primary },
  hintButtonText: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight, flexShrink: 1 },
  hintSegmentCost: { fontSize: 13, fontWeight: '500', color: Colors.textMuted },
  // The speaking quizzes (LYR-201): the line drawn like Learn's, the hints, and the actions' box
  sayLine: { alignSelf: 'stretch', alignItems: 'center' },
  sayAudio: { alignItems: 'center' },
  sayBelow: { alignSelf: 'stretch', alignItems: 'center', gap: 4 },
  sayHintRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sayActions: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 8,
    padding: 8,
    borderRadius: Radius.group,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.surface,
  },
  sayAction: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sayActionText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, textAlign: 'center' },
  quizWord: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  finishedActions: { alignSelf: 'stretch', gap: 8 },
  dockRow: { flexDirection: 'row', gap: 8 },
  dockRowButton: { flex: 1, paddingHorizontal: 8 },
  summary: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  summaryText: {
    fontSize: 16,
    color: Colors.text,
    textAlign: 'center',
  },
  button: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.button,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  startColumn: { gap: 8 },
  startRow: { flexDirection: 'row', gap: 10 },
  startButton: { flexDirection: 'column', justifyContent: 'center' },
  startBeside: { flex: 1, minWidth: 0, paddingHorizontal: 8, paddingVertical: 6, gap: 0 },
  startCount: { fontSize: 12, color: Colors.primaryLight },
  moreButton: {
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
  },
  sizes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  sizeButtonOff: { backgroundColor: 'transparent' },
  sizeButton: {
    minWidth: 72,
    backgroundColor: Colors.primary,
    borderRadius: Radius.button,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  // Many languages scroll inside the dialog instead of running off the screen
  languageScroll: { flexShrink: 1 },
  languages: { gap: 8, paddingTop: 8 },
  languageList: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.group, overflow: 'hidden' },
  languageRow: { paddingVertical: 8, paddingHorizontal: 12 },
  languageRowOn: { backgroundColor: Tint.selected },
  languageMain: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  // The due count and tick end level with the last line of the row's texts
  languageUnder: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  languageTexts: { flex: 1, minWidth: 0 },
  languageDue: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  languageRowDivider: { borderTopWidth: 1, borderTopColor: Colors.border },
  languageFlag: { fontSize: 22 },
  languageName: { flex: 1, fontSize: 16, color: Colors.text },
  languageInfo: { flex: 1, minWidth: 0, marginLeft: 2 },
  languageNameText: { fontSize: 15, color: Colors.text },
  toReview: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
  setupColumns: { flex: 1, flexDirection: 'row', gap: 20 },
  setupColumn: { flex: 1, minWidth: 0 },
  optionsCard: { marginTop: 6, backgroundColor: Colors.surfaceLight, borderRadius: Radius.group, overflow: 'hidden' },
  optionsLine: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, paddingHorizontal: 12 },
  optionsText: { flex: 1, minWidth: 0, fontSize: 14, color: Colors.text },
  optionsDivider: { borderTopWidth: 1, borderTopColor: Colors.border },
  count: { gap: 6, paddingTop: 10 },
  countHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: -4 },
  countLabel: { fontSize: 13, color: Colors.textSecondary },
  countTotal: { fontSize: 16, fontWeight: '700', color: Colors.primaryLight },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -8 },
  tick: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  tickOn: { backgroundColor: Colors.primary },
  tickText: { fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
  sectionLabel: ui.sectionLabel,
  priorityCard: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.group, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 },
  skillChip: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 5, borderRadius: Radius.tile, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  skillChipText: { fontSize: 11, color: Colors.textSecondary },
  // Prioritize most and Recently saved ALWAYS share one row: no flexWrap (it dropped Recently saved to a second row each time the pills grew, LYR-202); the switches are compact so both fit a phone
  priorityRowCard: { flexDirection: 'row', columnGap: 8, alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 10 },
  priorityGroup: { gap: 4, flexShrink: 1 },
  dueCount: { marginLeft: 'auto', fontSize: 13, color: Colors.textSecondary },
  mixFlag: { fontSize: 15 },
  sizeHint: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  // The answered quiz's own gap
  sayCards: { gap: 10 },
  skillsDock: { alignSelf: 'stretch' },
  // Under Check: the space between them is inside what slides down, in place of the column's gap (LYR-153, LYR-163, LYR-413)
  skillsDockUnderButtons: { marginTop: -REVIEW_CARD_GAP },
  skillsDockSpace: { paddingTop: SKILLS_DOCK_GAP },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: 10 },
  // Next, taking the row's width beside Look up (LYR-163)
  mainAction: { flex: 1, flexDirection: 'row' },
  // Check's height
  actionButton: { minHeight: 44, justifyContent: 'center' },
  nextButton: {
    flex: 1,
  },
  outlineButton: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingHorizontal: 16,
  },
  outlineText: { fontSize: 16, fontWeight: '600', color: Colors.primaryLight },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.white,
  },
});
