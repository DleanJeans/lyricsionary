import { usePerfRender } from '../utils/perfLog';
import { shortcut } from '../utils/webShortcuts';
import { afterPaint } from '../utils/afterPaint';
import { clearAutoSaved } from '../utils/autoSavedWord';
import { reviewBadgePosition } from '../utils/quizBadge';
import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useFindShortcut } from '../hooks/useFindShortcut';
import TimedSpinner from '../components/TimedSpinner';
import FindBar from '../components/FindBar';
import Collapse from '../components/Collapse';
import React, { useCallback, useEffect, useMemo, useReducer, useState, useRef } from 'react';
import { ActivityIndicator, Keyboard, LayoutChangeEvent, PanResponder, Platform, Pressable, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import AppModal from '../components/AppModal';
import { appBack } from '../utils/appBack';
import Animated, { FadeInRight, FadeOutRight, LinearTransition, SlideOutUp } from 'react-native-reanimated';
import Toast from '../components/Toast';
import { UNDO_MS } from '../components/barUndo';
import PickWordsBar from '../components/PickWordsBar';
import SongLevelBar from '../components/SongLevelBar';
import WrapAroundNames from '../components/WrapAroundNames';
import QuizSongPill from '../components/QuizSongPill';
import { countKnownWords } from '../utils/wordFrequency';
import { lyricsToLearn } from '../utils/ignoredLines';
import LineActionSheet from '../components/LineActionSheet';
import LearnActionBar, { LineStepper } from '../components/LearnActionBar';
import { GlassActions, GlassBar, GlassGap, GlassPill, GlassPlace, GlassRows, type GlassAction } from '../components/GlassHeader';
import { useGlassHeader } from '../hooks/useGlassHeader';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { useWordProgress } from '../hooks/useWordProgress';
import SongSnippets from '../components/SongSnippets';
import LearnLyricsView, { isShownLine, type LearnLine, type VisibleLines } from '../components/LearnLyricsView';
import LearnSettingsPanel from '../components/LearnSettingsPanel';
import HeaderMenu from '../components/HeaderMenu';
import SettingsPreview from '../components/SettingsPreview';
import EmptyState from '../components/EmptyState';
import ReviewPreparing from '../components/ReviewPreparing';
import ScreenWrapper from '../components/ScreenWrapper';
import { RunsUnderBar, useFloatingBarSpace } from '../navigation/floatingTabBar';
import SongMetadataHeader from '../components/SongMetadataHeader';
import { Text } from '../components/Text';
import LaunchLoading from '../components/LaunchLoading';
import { launchReviewShown, launchSongShown, useLaunchCoverShown, useLaunchPhase } from '../navigation/launchLoading';
import TappedWordCard from '../components/TappedWordCard';
import MeaningGuess from '../components/MeaningGuess';
import { useLookupQuiz } from '../hooks/useLookupQuiz';
import LookupQuizPanel from '../components/LookupQuizPanel';
import { useQuizCooldown } from '../hooks/useQuizCooldown';
import { guessSense } from '../utils/meaningGuess';
import FoldAway, { useSwipe } from '../components/FoldAway';
import WordQuiz from '../components/WordQuiz';
import { getFlagForLanguage, isRomanized, isRtlLanguage, isSameLanguage } from '../constants/languages';
import { Colors, Radius, ui } from '../constants/theme';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { sidebarFirst } from '../navigation/sidebarGesture';
import { findWordIndex } from '../components/SelectableTranslation';
import { liveRects, measuredRect, type MeasuredRect } from '../utils/liveRects';
import { useBackToQuit } from '../hooks/useBackToQuit';
import { useIsWide } from '../hooks/useLayout';
import { useAppActive } from '../hooks/useAppActive';
import { isLanguageExcluded, makeIgnoredWordChecker, useStore } from '../store/useStore';
import { makeKnownListChecker } from '../utils/knownList';
import { isLineIgnored, lineIgnoreKey } from '../utils/ignoredLines';
import { isKnownLanguageLine, isKnownLanguageWord } from '../utils/automaticIgnores';
import { buildLangCtx, type LangCtx } from '../utils/langCtx';
import { lineWordsAt } from '../utils/lineQuiz';
import { contextTranslation } from '../utils/wordOfTheDay';
import { pickedLearnFrom, useLearnFrom } from '../utils/learnFrom';
import { TextSource, MasteryLevel, RootTabParamList, WordContext, WordEntry, HighlightPart } from '../types';
import { pickedChangeText, type PickedChange, type SkillWord } from '../utils/skills';
import { isMultilingualSong } from '../utils/lineFlags';
import { lineLanguagesOf as lineLanguagesFor, lineWordFinder as lineWordFinderFor, wordLanguagesOf as wordLanguagesFor, wordsNeedingMeanings, type LineLanguageCache } from '../utils/lineLanguage';
import { noteMeanings, subscribeMeanings } from '../utils/translationLanguage';
import { cleanLyricWord, isLyricWord, isTappableLyric, removeSpecialChars, splitEdgePunctuation, splitHyphenSentence, splitLyricTokens } from '../utils/cleanLyrics';
import { pickDefinition, withWordForms } from '../utils/definitionHighlight';
import { lineSpelling, opensLine } from '../utils/lineSpelling';
import { formatSongSections } from '../utils/songSections';
import { buildKnownGermanWords, getCompoundParts } from '../languages/german/compounds';
import { renderLyricLine } from '../components/LyricLineWords';
import { createWordPicks } from '../utils/wordPicks';
import { usePickedChange } from '../hooks/usePickedChange';
import { peekSynonyms, useTappedSynonyms, withSynonymsOf } from '../utils/meaningSynonyms';
import { meaningsToMark } from '../utils/meaningInTranslation';
import { wantsFittingMeaning, fittingMeaning as fittingMeaningFor } from '../utils/fittingMeaning';
import { isGermanLanguage } from '../languages/german';
import { textHasWord } from '../utils/textHasWord';
import { keepSameLines } from '../utils/keepSameLines';
import { keptLookups, noteLookups, sameLookups, selectionChangedLines, type LineLookupNotes, type LineSelection, type WordLookups } from '../utils/lineLookups';
import { canFillGaps, gapWord, songWordIndex } from '../utils/lyricGaps';
import { draggedPhrase, isCjkWord } from '../utils/cjkWords';
import { getKoreanStem, isKoreanLanguage } from '../languages/korean';
import { getRomanceBaseWord } from '../languages/romance';
import { romanizeLine } from '../utils/romanize';
import { buildLyricQuiz, buildMeaningQuiz, followsElision, isTricky, quizKindFor } from '../utils/wordQuiz';
import { buildSongReview, canReview, dueWords, lineWords, songDueWords } from '../utils/reviewQuiz';
import { getPlayback } from '../services/music';
import { SPOTIFY_SONG_MODE_KEY } from '../services/spotify';
import SpotifyNowPlaying from '../components/SpotifyNowPlaying';
import ListenSyncTest from '../components/ListenSyncTest';
import { isSameTrack } from '../utils/syncedLyrics';
import HostedReviewPane, { HostedReviewSession } from '../components/HostedReviewPane';
import { LearnWordPlaceholder, learnSplitStyles } from '../components/learnSplitStyles';
import SidePanel from '../components/SidePanel';
import { useLearnSplit } from '../hooks/useLearnSplit';
import { reviewItemSongId, type ReviewStatus } from '../components/ReviewSession';
import ReviewHeader, { ReviewSwitches } from '../components/ReviewHeader';
import { QuizAwayContext } from '../hooks/useAnswerTimer';
import { dismissBackToReview, reviewPlaceOf, setReviewPlace } from '../navigation/backToReview';
import { ReviewCard } from '../components/BackToReviewStrip';
import { LearnModeSwitch, type LearnMode } from '../components/LearnActionBar';
import ReviewSourceSwitch from '../components/ReviewSourceSwitch';
import { isReviewStarted } from '../utils/reviewStarted';
import { startDueReview } from '../navigation/reviewSource';
import WriteMode from '../components/WriteMode';
import { allDueStripShown } from '../utils/allDueStrip';
import { lockedSongFor, setQuizLockedSong, songButtonLocked, songOpenedMidReview, useQuizLockedSong } from '../utils/quizSongLock';
import { endReview, getHostedReview, reviewSourceOf, startReview, updateReview, useHostedReview } from '../navigation/reviewHost';
import { learnAddressParams } from '../navigation/wordUrl';
import { dueReviewSetup, dueTotal } from '../utils/dueReviewSetup';
import { hasAlphabetVoice, useLetters, useShowsLetters } from '../hooks/useLetters';
import { KOREAN, RUSSIAN } from '../languages/alphabets';
import { dueLetters, typedInWords } from '../utils/letters';
import LineDrill from '../components/LineDrill';
import LineQuizMode from '../components/LineQuizMode';
import SpotifyBar from '../components/SpotifyBar';
import SpotifyMenu from '../components/SpotifyMenu';
import YouTubePicker from '../components/YouTubePicker';
import YouTubeVideo, { LyricsTiming, PickVideoButton, YouTubePanel } from '../components/YouTubeVideo';
import { musicReady } from '../utils/musicSources';
import { showsSpotifyBar, showsSpotifyMenu } from '../utils/spotifyMenu';
import { usePersistedState } from '../hooks/usePersistedState';
import { setLyricsShown, setStudyLanguage } from '../services/usageTime';
import { currentLastText } from '../hooks/useLiveTexts';
import { useLastTexts } from '../store/useLastTexts';
import { readerId } from '../utils/lastTexts';
import WordLookupScreen from './WordLookupScreen';
import { hostLookupWhile, onLookupDismissed, openWordDetails, useEmbeddedLookup } from '../navigation/embeddedLookup';
import { fixedSplitWidth, headerButtonsBesideSwitch, headerButtonsCollapse, HEADER_BUTTON_GAP, HEADER_SWITCH_GAP, lookupEffectAction, opensLookupDirectly, quizHeaderRowWidth } from '../utils/splitWidth';
import { useSpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { useFollowPlayer } from '../hooks/useFollowPlayer';
import { AUTO_GET_LYRICS_KEY, canFollowPlayer, FOLLOW_PLAYER_KEY, followLabel, shouldAutoGet, trackKeyOf } from '../utils/followPlayer';
import { FollowOfferHeader, GetLyricsButton } from '../components/FollowOffer';
import { HAS_WEB_TAB } from '../utils/webTab';
import { normalizePartOfSpeech, type PartOfSpeech } from '../utils/partOfSpeech';
import { clippedFormIpa } from '../languages/german/ipa';
import { getWiktionaryDefinitions, getWiktionaryPronunciation, peekWiktionaryDefinitions } from '../utils/wiktionary';
import { meaningsKey } from '../utils/meaningsWiktionary';
import { hasKnownDefinitions } from '../utils/knownLookups';
import { hasUntypedMeaning, isKnownWord, keepReadMeanings } from '../services/knownWordLookups';
import { wiktionaryRequestsWaiting } from '../utils/wiktionaryFetch';
import { meaningQuizHidden, pickWordContext } from '../utils/meaningDisplay';
import { hasContractedPrefix, hasHyphenatedPrefix } from '../utils/wordTransform';
import { fullFormsFor } from '../utils/phraseEntry';
import { getGermanExpandedForm } from '../languages/german/clipped';
import { findWordSpots, stepWordSpot } from '../utils/wordLines';
import WordSpotStepper from '../components/WordSpotStepper';
import { useAutoBaseForm } from '../hooks/useAutoBaseForm';
import WarmUpCard from '../components/WarmUpCard';
import { useWarmUp } from '../hooks/useWarmUp';
import { openSong } from '../navigation/navigationRef';
import { WARM_UP_SIZE } from '../utils/warmUp';
import WordSheet, { SETTINGS_SHEET } from '../components/WordSheet';
import { tapKey, useTapAutoSave } from '../hooks/useTapAutoSave';
import Dictation from '../components/Dictation';
import SayLine from '../components/SayLine';
import { linePoints, SAY_LINE_TYPE, sayLineWords } from '../utils/sayLine';
import SplitPhraseHint from '../components/SplitPhraseHint';
import { findSavedWord, hasExactSpelling, hasSpelling, isCapitalizedWord, spellingsOf } from '../utils/wordForms';
import { withPreferredVariant } from '../languages/portuguese';
import { getFaviconUrl } from '../utils/getFaviconUrl';
import { learnOriginal, originalVersionName, translationNames } from '../utils/translationNames';
import { isNativeLanguage, useNativeLanguages } from '../utils/nativeLanguages';
import { getFreshPreloadedWord, hasPreloadedIpa, loadPreloadedIpa, preloadedIpaKey as preloadKey, getPreloadedWord, setPreloadedWord, type PreloadedWord } from '../utils/preloadedIpa';
import { isSplitPhrase, joinLineWords, phraseOccurrenceAt, splitPhraseParts } from '../utils/splitPhrases';
import { isSelectedPhrase, phraseWordAt, toggleWord, TRIM_WORDS, trimPhrase, type TrimPhrase } from '../utils/phraseTrim';
import { germanSeparableVerb } from '../languages/german/separableVerbs';
import { SongRating, useLyricLevels } from '../features/cefrlex';
import { useSwipeBack } from '../components/SwipeBack';
import { isOnWords, isSwipeBack } from '../utils/swipeBack';

const PREVIEW_MAX_WORDS = 8;
// Words looked up together while preloading, and the delay before the next one starts, so each one's spinner pops up in turn and Wiktionary isn't hammered
const PRELOAD_BATCH = 5;
const PRELOAD_STAGGER_MS = 150;
// The fewest milliseconds between draws of the lines that preloaded or fitted meanings came in for
const PRELOAD_FLUSH_MIN_MS = 120;

const NO_LINES: LearnLine[] = [];
/** The song title's place among the lines when it's drawn as one: it's none of the lyrics' */
const TITLE_LINE = -1;
const TITLE_FONT_SIZE = 18;

// The tracks whose lyrics were asked for since the app opened: auto get asks for each only once
const autoGotTracks = new Set<string>();

export default function LearnScreen() {
  usePerfRender('Learn screen');
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Learn'>>();
  const isWide = useIsWide();
  useBackToQuit();
  const songs = useStore((s) => s.songs);
  // While a review's quiz shows, Learn keeps the words it had: saving each answer recounted the whole
  // song behind the quiz, right when Next was pressed. It catches up as each quiz is shown.
  const holdWords = useRef(false);
  const freshWords = useRef(false);
  const keptWords = useRef<WordEntry[] | null>(null);
  const [, refreshWords] = useReducer((n: number) => n + 1, 0);
  // Whether Learn shows (set from focus events further down)
  const learnFocusedRef = useRef<boolean>(navigation.isFocused?.() ?? true);
  // Hidden behind another screen, Learn keeps its words too: a word saved, marked or deleted in Words or Word
  // Details recounted the whole song behind it, slowing that screen down. Going back shows Learn as it was left,
  // and it catches up right after (LYR-333).
  const storedWords = useStoreWhileShown((s) => {
    if (!holdWords.current || freshWords.current || !keptWords.current) keptWords.current = s.words;
    return keptWords.current;
  });
  useEffect(() => {
    freshWords.current = false;
  });
  const portugueseVariant = useStore((s) => s.portugueseVariant);
  // Portuguese words carry the preferred variant's IPA as their pronunciation here, for the IPA above words
  const words = useMemo(
    () => (portugueseVariant === 'pt' ? storedWords.map((w) => withPreferredVariant(w, 'pt')) : storedWords),
    [storedWords, portugueseVariant]
  );
  const updateSong = useStore((s) => s.updateSong);
  const deleteWord = useStore((s) => s.deleteWord);
  const setPickedWordsSkills = useStore((s) => s.setPickedWordsSkills);
  const ignoreWords = useStore((s) => s.ignoreWords);
  const restoreWord = useStore((s) => s.restoreWord);
  const recordLineAnswer = useStore((s) => s.recordLineAnswer);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const knownLists = useStore((s) => s.knownLists);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const lowercaseWord = useStore((s) => s.lowercaseWord);
  const compoundSplits = useStore((s) => s.compoundSplits);
  const currentSongId = useStore((s) => s.currentSongId);
  const storedFontSize = useStore((s) => s.fontSize);
  // Line by line: one line at a time in bigger text, with the index of the line shown
  const [lineByLine, setLineByLine] = useState<number | null>(null);
  // A held line, or its translation, opens its menu, with the line shown 1 by 1 until the menu closes (LYR-585)
  const [heldLine, setHeldLine] = useState<number | null>(null);
  const [lineMenuSize, setLineMenuSize] = useState({ height: 0, screen: 0 });
  const [lineMenuMax, setLineMenuMax] = useState<number | undefined>();
  const closeLineMenu = () => {
    setHeldLine(null);
    setLineMenuSize({ height: 0, screen: 0 });
    setLineMenuMax(undefined);
  };
  const shownLine = heldLine ?? lineByLine;
  const fontSize = shownLine !== null ? Math.min(storedFontSize + 8, 40) : storedFontSize;
  const setFontSize = useStore((s) => s.setFontSize);
  const showTranslations = useStore((s) => s.showTranslations);
  const toggleTranslations = useStore((s) => s.toggleTranslations);
  const setSelectedTranslationLanguages = useStore((s) => s.setSelectedTranslationLanguages);
  const blurTranslations = useStore((s) => s.blurTranslations);
  const toggleBlurTranslations = useStore((s) => s.toggleBlurTranslations);
  const reverseLyrics = useStore((s) => s.reverseLyrics);
  const toggleReverseLyrics = useStore((s) => s.toggleReverseLyrics);
  // Reverse mode: the original lines tapped to show
  const [revealedOriginals, setRevealedOriginals] = useState<Set<number>>(new Set());
  const showMasteryLevelColors = useStore((s) => s.showMasteryLevelColors);
  const toggleShowMasteryLevelColors = useStore((s) => s.toggleShowMasteryLevelColors);
  const showIpa = useStore((s) => s.showIpa);
  const setShowIpa = useStore((s) => s.setShowIpa);
  const showIpaBrackets = useStore((s) => s.showIpaBrackets);
  const toggleShowIpaBrackets = useStore((s) => s.toggleShowIpaBrackets);
  const showEmoji = useStore((s) => s.showEmoji);
  const showLineFlags = useStore((s) => s.showLineFlags);
  const setShowLineFlags = useStore((s) => s.setShowLineFlags);
  const setShowEmoji = useStore((s) => s.setShowEmoji);
  const showMeaning = useStore((s) => s.showMeaning);
  const setShowMeaning = useStore((s) => s.setShowMeaning);
  const showSections = useStore((s) => s.showSections);
  const toggleShowSections = useStore((s) => s.toggleShowSections);
  const isLoadingSong = useStore((s) => s.isLoadingSong);
  const setIsLoadingSong = useStore((s) => s.setIsLoadingSong);

  const activeSongId = route.params?.songId ?? currentSongId;
  const song = songs.find((s) => s.id === activeSongId);
  const setCurrentSongId = useStore((s) => s.setCurrentSongId);
  // The song open in Learn becomes the current one, so Editor can load it too
  useEffect(() => {
    if (song && song.id !== useStore.getState().currentSongId) setCurrentSongId(song.id);
  }, [song?.id]);
  const knownGermanWords = useMemo(() => buildKnownGermanWords(words), [words]);
  const ignoredLineSet = useMemo(() => new Set(song?.ignoredLines ?? []), [song?.ignoredLines]);
  const toggleLineIgnored = (line: string) => {
    if (!song) return;
    const key = lineIgnoreKey(line);
    if (!key) return;
    const current = song.ignoredLines ?? [];
    const next = current.includes(key) ? current.filter((l) => l !== key) : [...current, key];
    void updateSong(song.id, { ignoredLines: next.length ? next : undefined });
  };
  // Sets the language a line's words are looked up and saved in, for a song in several languages; the song's own
  // language takes the setting off. Nothing shows on the line itself
  const setLineLanguage = (line: string, language: string) => {
    if (!song) return;
    const key = lineIgnoreKey(line);
    if (!key) return;
    const next = { ...(song.lineLanguages ?? {}) };
    if (!language || isSameLanguage(language, song.originalLanguages?.[0] ?? '')) delete next[key];
    else next[key] = language;
    void updateSong(song.id, { lineLanguages: Object.keys(next).length ? next : undefined });
    setSelectedWord(null);
  };
  const isIgnoredWord = useMemo(() => makeIgnoredWordChecker(ignoredWords), [ignoredWords]);
  // Known at 100% without being saved, e.g. marked known from a vocabulary test
  const isListedWord = useMemo(() => makeKnownListChecker(knownLists), [knownLists]);
  const langCtxCache = useMemo(() => ({ ctxs: new Map<string, LangCtx>() }), [words]);
  // Each line's languages (and its words' in a line that mixes them), worked out again when the words or the song change
  // Meanings read to tell a mixed line's words apart by its translation (LYR-13) work the lines out again
  const [meaningsTick, setMeaningsTick] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = subscribeMeanings(() => {
      if (!timer) timer = setTimeout(() => { timer = null; setMeaningsTick((t) => t + 1); }, 150);
    });
    return () => { stop(); if (timer) clearTimeout(timer); };
  }, []);
  const lineLanguageCache = useMemo((): LineLanguageCache => new Map(), [words, song?.lineLanguages, song?.originalLanguages, song?.originalLyrics, song?.translations, meaningsTick]);
  const ctxFor = useCallback(
    (languages?: string[]): LangCtx => {
      const key = (languages ?? []).join('\u0000');
      const cached = langCtxCache.ctxs.get(key);
      if (cached) return cached;
      const built = buildLangCtx(words, languages);
      langCtxCache.ctxs.set(key, built);
      return built;
    },
    [langCtxCache, words]
  );
  // The languages a line's words are looked up, saved and ignored in (lineLanguagesOf)
  const lineLanguagesOf = useCallback(
    (line?: string | null): string[] | undefined => lineLanguagesFor(song, line, words, ctxFor, lineLanguageCache),
    [song?.lineLanguages, song?.originalLanguages, song?.originalLyrics, lineLanguageCache, ctxFor, words]
  );
  // The languages one word of a line is looked up and saved in: its own in a line that mixes the song's
  // languages, e.g. je French in "Per te, je refuserai le paradis"
  const wordLanguagesOf = useCallback(
    (line: string | null | undefined, word: string | null | undefined): string[] | undefined =>
      wordLanguagesFor(song, line, word, words, ctxFor, lineLanguageCache),
    [song?.lineLanguages, song?.originalLanguages, song?.originalLyrics, lineLanguageCache, ctxFor, words]
  );
  // Each word of a line found in its own language, for Quiz mode's line quizzes (LYR-13)
  const lineWordFinderOf = useCallback(
    (line: string) => lineWordFinderFor(song, line, words, ctxFor, lineLanguageCache),
    [song?.lineLanguages, song?.originalLanguages, song?.originalLyrics, lineLanguageCache, ctxFor, words]
  );
  const baseCtx = ctxFor(song?.originalLanguages);
  const { wordEntryIndex } = baseCtx;
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  // The selected word as of the last render, for a word's Wiktionary fetch to tell it's been tapped away from
  const selectedWordRef = useRef(selectedWord);
  selectedWordRef.current = selectedWord;
  // Tapped words whose IPA and meanings are still loading from Wiktionary, as line:occurrence:word,
  // which keep loading after another word is tapped and show a spinner where their IPA goes
  const [loadingWords, setLoadingWords] = useState<ReadonlySet<string>>(() => new Set());
  const loadingWordKey = tapKey;
  // The selected word's fetch, which growing a Chinese or Japanese word from it stops
  const wordFetchRef = useRef<{ word: string; cancelled: boolean } | null>(null);
  // The X on the word card folds it away first on narrow screens, then clears the word
  const [closingWordCard, setClosingWordCard] = useState(false);
  // How much of the lyrics the word sheet covers on a phone
  const [sheetHeight, setSheetHeight] = useState(0);
  const barSpace = useFloatingBarSpace();
  // A new word (or none) stops the folding, so tapping another word mid-close opens the card back up
  useEffect(() => setClosingWordCard(false), [selectedWord]);
  // Wide: Look Up opens in the right panel; it closes when another word is tapped or the song changes
  // Whether Learn shows, from focus events. The focus hook drew the whole of Learn again on leaving it, in the
  // same moment the next screen (Word Details, another tab) drew, which held that screen up on a phone.
  // Now the ref changes at once and the drawn value a frame later; on a phone, leaving draws nothing (what
  // needs it there, the lookups for the lines shown, reads the ref).
  const [learnFocused, setLearnFocused] = useState(learnFocusedRef.current);
  // Counts the returns to Learn, so the lookups for the lines shown start again
  const [learnFocusCount, setLearnFocusCount] = useState(0);
  const drawsOnBlur = isWide || Platform.OS === 'web';
  useEffect(() => {
    const offFocus = navigation.addListener('focus', () => {
      learnFocusedRef.current = true;
      void afterPaint(() => {
        if (!learnFocusedRef.current) return;
        setLearnFocused(true);
        setLearnFocusCount((n) => n + 1);
      });
    });
    const offBlur = navigation.addListener('blur', () => {
      learnFocusedRef.current = false;
      if (drawsOnBlur) void afterPaint(() => {
        if (!learnFocusedRef.current) setLearnFocused(false);
      });
    });
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation, drawsOnBlur]);
  const lookupParams = useEmbeddedLookup((s) => s.params);
  useEffect(() => {
    return hostLookupWhile('Learn', isWide && learnFocused);
  }, [isWide, learnFocused]);
  // (A tapped word closing it, or opening it directly, is done by OpenLookupDirectly)
  useEffect(() => {
    useEmbeddedLookup.getState().close();
  }, [activeSongId]);
  // Dragging the line between the lyrics and the right panel resizes it (width kept)
  const { rightWidth, setMainWidth, splitResizer } = useLearnSplit();
  // The left half's width: the song pill in the quiz header ends at its right edge, not the screen's
  const [leftWidth, setLeftWidth] = useState(0);
  const closeWordCard = useCallback(() => (isWide ? setSelectedWord(null) : setClosingWordCard(true)), [isWide]);
  // Word Details' X in the right panel lets go of the word, so its highlight in the lyrics and translation clears
  useEffect(() => onLookupDismissed(() => {
    setSelectedWord(null);
    setSelectedLine(null);
    setSelectedLineIndex(null);
  }), []);
  const [selectedLine, setSelectedLine] = useState<string | null>(null);
  const [selectedLineIndex, setSelectedLineIndex] = useState<number | null>(null);
  // The words of the selected line are looked up, saved and ignored in the line's language, or in the tapped
  // word's own where the line mixes the song's languages
  const activeCtx = ctxFor(wordLanguagesOf(selectedLine, selectedWord));
  const { savedSplitPhrases, findWordEntry, findSavedEntry, elidedStartsOf, hasFrenchLanguage, hasItalianLanguage, isGermanSong, isKoreanSong, isStressSong, isRtlSong } = activeCtx;
  const [selectedOccurrence, setSelectedOccurrence] = useState<number>(1);
  // Lyrics Display Settings (LYR-258): a sheet over the lyrics on phones, a dialog on wide layouts
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsClosing, setSettingsClosing] = useState(false);
  const settingsShown = settingsOpen && !settingsClosing;
  const closeSettings = useCallback(() => (isWide ? setSettingsOpen(false) : setSettingsClosing(true)), [isWide]);
  const [localSelectedLanguages, setLocalSelectedLanguages] = useState<string[]>([]);
  const [unblurredTranslations, setUnblurredTranslations] = useState<Set<string>>(new Set());
  // Lines whose translation was shown since the song opened, even if blurred again, so the word
  // quiz isn't asked there; all of them once translations were shown unblurred
  const [seenTranslationLines, setSeenTranslationLines] = useState<Set<number>>(new Set());
  const [seenAllTranslations, setSeenAllTranslations] = useState(false);
  // Fill in the lyrics: saved words to recall show as gaps until answered
  // Fill in the lyrics, opened from a song's pencil button in Songs, so the lyrics show with their gaps
  // from the start. Show all turns it off for the rest of the visit.
  const lyricQuiz = !!route.params?.fillIn && route.params.songId === activeSongId;
  const [answeredGaps, setAnsweredGaps] = useState<Set<string>>(new Set());
  // Words (lowercased) whose meaning quiz was answered since the song opened, so tapping one again
  // doesn't ask it again
  const [answeredMeanings, setAnsweredMeanings] = useState<Set<string>>(new Set());
  // The tap whose word was opened in Look Up (word|line|occurrence): its meaning quiz stays hidden on
  // return, since Look Up showed the answer. Another tap, or the same one later, asks it again.
  const [lookedUpTap, setLookedUpTap] = useState<string | null>(null);
  const selectedTap = selectedWord ? `${selectedWord.toLowerCase()}|${selectedLineIndex}|${selectedOccurrence}` : null;
  const selectedTapRef = useRef(selectedTap);
  selectedTapRef.current = selectedTap;
  useEffect(() => navigation.addListener('blur', () => {
    if (selectedTapRef.current) setLookedUpTap(selectedTapRef.current);
  }), [navigation]);
  useEffect(() => {
    if (!selectedWord) setLookedUpTap(null);
  }, [selectedWord]);
  // The selected word's meaning quiz is showing and not answered, so its card hides Also in translations
  const [meaningQuizPending, setMeaningQuizPending] = useState(false);
  const [meaningQuizAnswered, setMeaningQuizAnswered] = useState(false);
  // A word just removed from its card's level picker, or ignored, offered back with Undo for a few seconds
  const [removedWord, setRemovedWord] = useState<{ entry: WordEntry } | null>(null);
  useEffect(() => {
    if (!removedWord) return;
    const timer = setTimeout(() => setRemovedWord(null), 5000);
    return () => clearTimeout(timer);
  }, [removedWord]);
  // The gap being answered, kept while its answer shows even though the word is no longer a gap
  const [gapTarget, setGapTarget] = useState<{ entryId: string; lineIndex: number; occurrence: number } | null>(null);
  const [isRendering, setIsRendering] = useState(true);
  // While the app starts: the update check, then the review or song being built (LYR-158)
  const launchPhase = useLaunchPhase();
  // Stays a moment after the app is ready, while its bar fills and it fades (LYR-177)
  const launchCoverShown = useLaunchCoverShown(launchPhase);
  useEffect(() => {
    if (launchPhase.kind === 'preparing' && launchPhase.waitFor === 'song' && !isLoadingSong && !isRendering) launchSongShown();
  }, [launchPhase, isLoadingSong, isRendering]);
  // The lines and the song they are of. A song just opened has none until its own are worked out: the last song's were
  // drawn once more with the new one's words, and then again as the new one's (LYR-522)
  const [computed, setComputed] = useState<{ songId?: string; lines: LearnLine[] }>({ lines: NO_LINES });
  const computedLines = computed.songId === song?.id ? computed.lines : NO_LINES;

  // Whether a lyric word is a gap to fill in, until it's answered
  const gapEntry = useCallback(
    (cleanedWord: string): WordEntry | undefined => {
      if (!lyricQuiz || !canFillGaps(wordEntryIndex)) return undefined;
      const entry = gapWord(wordEntryIndex, cleanedWord, Date.now());
      return entry && !answeredGaps.has(entry.id) ? entry : undefined;
    },
    [lyricQuiz, wordEntryIndex, answeredGaps]
  );

  // The translations turned off in Learn Settings stay off in every song and after a restart
  const [hiddenTranslations, setHiddenTranslations] = usePersistedState<string[]>(
    '@lyricsionary_hidden_translations',
    [],
    (v): v is string[] => Array.isArray(v) && v.every((k) => typeof k === 'string')
  );
  const filledTranslationsKey = song ? translationNames(song.translations).filter((_, i) => song.translations[i].lyrics.trim()).map(t => t.key).join('|') : '';
  // Initialize selected languages when song changes
  useEffect(() => {
    if (!song) {
      setLocalSelectedLanguages([]);
      setSelectedTranslationLanguages([]);
      return;
    }

    // A language selection belongs to the current song. Reset it when the
    // route changes so the previous song's translations are not carried over.
    // A translation still waiting for DeepL has no lyrics yet: it's selected, and translations turned on, once it fills in
    const availableLanguages = translationNames(song.translations).filter((_, i) => song.translations[i].lyrics.trim()).map(t => t.key);
    const selected = availableLanguages.filter((key) => !hiddenTranslations.includes(key));
    setLocalSelectedLanguages(selected);
    setSelectedTranslationLanguages(selected);
    // Unselecting every language on the previous song turned translations off
    if (selected.length > 0 && !useStore.getState().showTranslations) toggleTranslations();
    setUnblurredTranslations(new Set());
  }, [song?.id, filledTranslationsKey, hiddenTranslations, setSelectedTranslationLanguages]);

  // Helper function to normalize text for comparison (remove punctuation, compare words only)
  const normalizeText = (text: string): string => {
    return text
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .trim()
      .toLowerCase();
  };

  // Helper: find the best-matching WordContext for a word on a given line
  const findWordContext = useCallback((wordEntry: { contexts?: WordContext[]; emoji?: string; definitions?: { text: string }[] }, line: string, occurrence?: number): {
    emoji: string | undefined;
    ipa: string | undefined;
    definition: string | undefined;
    partOfSpeech?: PartOfSpeech;
    /** Where the definition was picked in the line's translation; only for this line's own context */
    definitionAt?: number;
    highlight?: HighlightPart[];
    hideAbove?: boolean;
  } | null => {
    return pickWordContext(wordEntry.contexts, song?.id, line, occurrence);
  }, [song?.id]);

  // The language this song's is learned from, when picked in Settings (LYR-499): its translation is shown first
  const [learnFrom] = useLearnFrom();
  const songFrom = pickedLearnFrom(song?.originalLanguages?.[0], learnFrom);

  // Compute lines asynchronously to avoid blocking initial render
  useEffect(() => {
    if (!song) {
      setComputed({ lines: NO_LINES });
      return;
    }

    // Use setTimeout to defer computation to next tick, allowing UI to render first
    const timer = setTimeout(() => {
      // Another original's lines may not match the translations', which stay with the main one
      const shownOriginal = learnOriginal(song);
      const originalLines = shownOriginal.lyrics.split('\n');
      const translationLines = song.translations.map((t) => (shownOriginal.aligned ? t.lyrics.split('\n') : []));
      const names = translationNames(song.translations);
      // A song in Cyrillic, Greek, Korean, Hindi or Arabic without a Romanized version gets one made here
      const romanizeLanguage = song.translations.some((t) => isRomanized(t.language))
        ? null
        : song.originalLanguages?.[0] ?? '';
      const newLines = originalLines.map((line, i) => {
        const originalNormalized = normalizeText(line);
        const translations = translationLines.map((tl, ti) => {
          const translationText = tl[i] || '';
          if (!shownOriginal.aligned) return { language: song.translations[ti].language, key: names[ti].key, label: names[ti].duplicated ? names[ti].name : undefined, icon: names[ti].icon, text: '', show: false };
          const translationNormalized = normalizeText(translationText);
          // Only include translation if it's different from original (word-wise comparison)
          const isDifferent = originalNormalized !== translationNormalized;
          return {
            language: song.translations[ti].language,
            key: names[ti].key,
            label: names[ti].duplicated ? names[ti].name : undefined,
            icon: names[ti].icon,
            text: translationText,
            show: isDifferent,
            first: !!songFrom && isSameLanguage(song.translations[ti].language, songFrom),
          };
        });
        return {
          original: line,
          translations,
          romanized: romanizeLanguage !== null ? romanizeLine(line, romanizeLanguage) ?? undefined : undefined,
        };
      });
      // Opening a song notes when, which makes a new song of the same lyrics: its lines stay the ones drawn, or the
      // whole song was drawn twice each time it's opened (LYR-515)
      setComputed((before) => {
        const kept = before.songId === song.id ? keepSameLines(before.lines, newLines) : newLines;
        return kept === before.lines ? before : { songId: song.id, lines: kept };
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [song, songFrom]);

  // Fill in the lyrics hides the romanized lines, which would give the gaps away
  const lines = useMemo(
    () => lyricQuiz
      ? computedLines.map((line) => ({
          ...line,
          translations: line.translations.map((tl) => (isRomanized(tl.language) ? { ...tl, show: false } : tl)),
          romanized: undefined,
        }))
      : computedLines,
    [computedLines, lyricQuiz]
  );

  // Blank lines between verses aren't lyrics
  const lineCount = lines.filter((line) => line.original.trim()).length;
  const contentLines = useMemo(
    () => lines.flatMap((line, i) => (line.original.trim() ? [i] : [])),
    [lines]
  );
  // Starts at the tapped or found line, or the first
  // On while a word's card is open, unless 1 by 1 was on already
  const autoLineByLine = useRef(false);
  const autoLineByLineSetting = useStore((s) => s.autoLineByLine);
  const toggleLineByLine = () => {
    autoLineByLine.current = false;
    if (lineByLine !== null) {
      const at = lineByLine;
      setLineByLine(null);
      setScrollToLine({ index: at, key: Date.now() });
      return;
    }
    const start = [selectedLineIndex, foundLine].find((i) => i !== null && contentLines.includes(i));
    setLineByLine(start ?? contentLines[0]);
  };
  useEffect(() => {
    autoLineByLine.current = false;
    setLineByLine(null);
  }, [song?.id]);
  // A selected word shows only its line, so the lyrics can't be scrolled away from it by accident
  useEffect(() => {
    if (!autoLineByLineSetting || selectedWord === null || selectedLineIndex === null || !contentLines.includes(selectedLineIndex)) return;
    if (lineByLine === null) autoLineByLine.current = true;
    else if (!autoLineByLine.current) return;
    setLineByLine(selectedLineIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWord, selectedLineIndex]);
  // Back to every line once the word card closes
  useEffect(() => {
    if (selectedWord !== null || !autoLineByLine.current) return;
    autoLineByLine.current = false;
    if (lineByLine !== null) setScrollToLine({ index: lineByLine, key: Date.now() });
    setLineByLine(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWord]);
  // Updates as words are saved or ignored, like the song's progress in Songs
  const progressSongs = useMemo(() => (song ? [song] : []), [song]);
  const wordProgress = useWordProgress(progressSongs).get(song?.id ?? '');

  // Fill in the lyrics: the gap card rebuilds its whole line from shuffled words instead
  const [drillingLine, setDrillingLine] = useState(false);
  useEffect(() => setDrillingLine(false), [gapTarget]);
  // Now and then the gap is on the word's line from another song it was saved from, to recall it out of this song too
  const [gapElsewhere, setGapElsewhere] = useState(false);
  useEffect(() => setGapElsewhere(Math.random() < 1 / 3), [gapTarget]);

  // Opened at a word, e.g. from another song's word card: select it on its line and scroll there
  const [scrollToLine, setScrollToLine] = useState<{ index: number; key: number; center?: boolean } | null>(null);

  // Every line in this song: where the selected word comes up, stepped through from its card
  const wordSpots = useMemo(
    () => (selectedWord ? findWordSpots(lines.map((line) => line.original), selectedWord, (candidate) => !!findSavedEntry(candidate), elidedStartsOf) : []),
    [selectedWord, lines, findSavedEntry, elidedStartsOf]
  );
  const wordSpotIndex = wordSpots.findIndex((s) => s.lineIndex === selectedLineIndex && s.occurrence === selectedOccurrence);
  const goToWordSpot = (step: 1 | -1) => {
    const spot = stepWordSpot(wordSpots, wordSpotIndex === -1 ? null : wordSpots[wordSpotIndex], step);
    if (!spot) return;
    setSelectedLine(lines[spot.lineIndex].original);
    setSelectedLineIndex(spot.lineIndex);
    setSelectedOccurrence(spot.occurrence);
    setScrollToLine({ index: spot.lineIndex, key: Date.now() });
  };

  // What plays songs (Spotify, the phone's player or YouTube): follows the song while it plays, highlighting and scrolling to its line, and seeks by line
  const musicOn = useStore(musicReady);
  const musicSource = useStore((s) => s.musicSource);
  const [songModeSet] = usePersistedState(SPOTIFY_SONG_MODE_KEY, false, (v): v is boolean => typeof v === 'boolean');
  const wideWordSpacing = useStore((s) => s.wideWordSpacing);
  const annotationGap = useStore((s) => s.annotationGap);
  const framePadding = useStore((s) => s.framePadding);
  const setFramePadding = useStore((s) => s.setFramePadding);
  const cycleAnnotationGap = useStore((s) => s.cycleAnnotationGap);
  const highlightNewWords = useStore((s) => s.highlightNewWords);
  const titleAsLyrics = useStore((s) => s.titleAsLyrics);
  const toggleTitleAsLyrics = useStore((s) => s.toggleTitleAsLyrics);
  const toggleHighlightNewWords = useStore((s) => s.toggleHighlightNewWords);
  const quietKnownWords = useStore((s) => s.quietKnownWords);
  const toggleQuietKnownWords = useStore((s) => s.toggleQuietKnownWords);
  const toggleAutoLineByLine = useStore((s) => s.toggleAutoLineByLine);
  const autoPlayAudio = useStore((s) => s.autoPlayAudio);
  const setPortugueseVariant = useStore((s) => s.setPortugueseVariant);
  const toggleAutoPlayAudio = useStore((s) => s.toggleAutoPlayAudio);
  const toggleAutoSave = useStore((s) => s.toggleAutoSave);
  const toggleWideWordSpacing = useStore((s) => s.toggleWideWordSpacing);
  const originalLines = useMemo(() => lines.map((line) => line.original), [lines]);
  // Follow Spotify (LYR-612): Learn opens each song as the player moves to it
  const [followSet, setFollowSet] = usePersistedState(FOLLOW_PLAYER_KEY, false, (v): v is boolean => typeof v === 'boolean');
  const following = followSet && musicOn && canFollowPlayer(musicSource);
  const spotify = useSpotifyLyricsSync(song, originalLines, musicOn, following);
  const [followSpotify, setFollowSpotify] = usePersistedState('@lyricsionary_follow_spotify', true, (v): v is boolean => typeof v === 'boolean');
  // A long press on a line's word copies the line with its translations, to share it
  const [copiedLine, setCopiedLine] = useState(false);
  // The trial of syncing a song by listening to it (LYR-663): the song it's open for
  const [listenTestFor, setListenTestFor] = useState<string | null>(null);
  useEffect(() => {
    if (!copiedLine) return;
    const timer = setTimeout(() => setCopiedLine(false), 2000);
    return () => clearTimeout(timer);
  }, [copiedLine]);
  const copyLine = (lineIndex: number) => {
    const line = lines[lineIndex];
    if (!line?.original.trim()) return;
    const translations = line.translations
      .filter((t) => localSelectedLanguages.includes(t.key) && t.text.trim())
      .map((t) => t.text.trim());
    void Clipboard.setStringAsync([line.original.trim(), ...translations].join('\n'));
    setCopiedLine(true);
  };

  // Filling in the lyrics: only the lines with saved words answered wrong lately, to drill the hard parts
  const [trickyLinesOnly, setTrickyLinesOnly] = useState(false);
  useEffect(() => setTrickyLinesOnly(false), [song?.id, lyricQuiz]);
  const trickyLines = useMemo(() => {
    if (!lyricQuiz) return new Set<number>();
    const now = Date.now();
    const found = new Set<number>();
    lines.forEach((line, lineIndex) => {
      for (const token of splitLyricTokens(line.original)) {
        const entry = wordEntryIndex.get(cleanLyricWord(token).toLowerCase());
        if (entry && quizKindFor(entry.masteryLevel) === 'lyric' && isTricky(entry.quiz, now)) {
          found.add(lineIndex);
          return;
        }
      }
    });
    return found;
  }, [lyricQuiz, lines, wordEntryIndex]);

  // Dictation: a line hidden until it's written down from listening
  const [dictation, setDictation] = useState<{ lineIndex: number; checked: boolean } | null>(null);
  useEffect(() => setDictation(null), [song?.id]);
  // Say the line (LYR-211): the line said into the mic for Speaking points, in the same panel spot as Dictation
  const [sayLineIndex, setSayLineIndex] = useState<number | null>(null);
  useEffect(() => setSayLineIndex(null), [song?.id]);
  // The press that opens the panel also starts its mic; the panel coming back by itself doesn't
  const sayLinePressed = useRef(false);
  const openSayLine = (lineIndex: number) => {
    setSelectedWord(null);
    // Word Details would cover the panel in the wide layout's right side
    useEmbeddedLookup.getState().close();
    setDictation(null);
    // Already open for this line: nothing new mounts to take the press
    sayLinePressed.current = lineIndex !== sayLineIndex;
    setSayLineIndex(lineIndex);
  };
  // Quiz mode: one quiz on each line in turn, or on the line Spotify plays, in place of the lyrics
  // Learn shows the song (Song mode) or quizzes (Quiz mode). Quiz mode runs the review open in Learn
  // (the song's due words, or one started from launch, Words or Songs), then a quiz on each line in turn
  const hostedReview = useHostedReview();
  // The song of the question being asked can't be read until it's answered: its Song button stays off
  const quizLockedSong = useQuizLockedSong();
  const songLocked = songButtonLocked(quizLockedSong, song?.id, !!hostedReview);
  // A song opened only to hold Learn's layout while a review starts with no song selected: it shows no names
  const [placeholderSong, setPlaceholderSong] = useState<string | null>(null);
  const [mode, setMode] = useState<'song' | 'quiz'>(() => (getHostedReview() && !getHostedReview()?.behind ? 'quiz' : 'song'));
  const inQuiz = mode === 'quiz';
  const [quizMode, setQuizMode] = useState<{ startLine: number } | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus | null>(null);
  holdWords.current = inQuiz && !!hostedReview && !!reviewStatus?.item;
  // The "go back to the review" strip closed with its X; the review itself keeps going
  const [stripDismissed, setStripDismissed] = useState(false);
  useEffect(() => setStripDismissed(false), [hostedReview?.key, hostedReview?.shown, mode]);
  // The song the review itself last put on screen, so a song opened from Songs mid-review shows as a song
  const reviewDrivenSong = useRef<string | undefined>(undefined);
  const songSeen = useRef<string | undefined>(song?.id);
  useEffect(() => {
    // A review going from song to song keeps Quiz mode; a song opened from elsewhere shows in Song mode
    const opened = songOpenedMidReview(songSeen.current, song?.id, reviewDrivenSong.current);
    songSeen.current = song?.id;
    if (getHostedReview()) {
      if (opened) setMode('song');
      return;
    }
    setQuizMode(null);
    setMode('song');
  }, [song?.id, lyricQuiz]);
  // A review started (or come back to) shows in Quiz mode
  useEffect(() => {
    // Learn shows the review (or it ended): Words' strip back to it isn't needed
    dismissBackToReview();
    if (!hostedReview) {
      setReviewStatus(null);
      setReviewPlace(null);
      return;
    }
    // Carried on behind the song a reload came back to (LYR-367): Quiz brings it up
    if (hostedReview.behind) return;
    // Come back to after waiting behind a song: its quizzed word's song shows with it
    const asked = reviewStatus?.item ? reviewItemSongId(reviewStatus.item) : undefined;
    if (activeSongId && asked && asked !== activeSongId && useStore.getState().songs.some((s) => s.id === asked)) {
      reviewDrivenSong.current = asked;
      navigation.setParams({ songId: asked, focus: undefined, fillIn: false, byReview: true } as any);
    }
    setMode('quiz');
    setSelectedWord(null);
    // With no song selected, the song playing opens. Otherwise one opens only to hold the
    // screen (so the review isn't started over when Learn shows a song), and shows no names until a
    // quiz is asked (placeholderSong)
    if (!activeSongId) {
      const { songs: all } = useStore.getState();
      const first = hostedReview.dueItems[0] ? reviewItemSongId(hostedReview.dueItems[0]) : undefined;
      const holder = (first && all.some((s) => s.id === first) ? first : undefined)
        ?? [...all].sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0]?.id;
      if (holder) {
        setPlaceholderSong(holder);
        reviewDrivenSong.current = holder;
        navigation.setParams({ songId: holder, byReview: true } as any);
      }
      if (musicReady(useStore.getState())) {
        void getPlayback()
          .then((playing) => {
            if (!playing?.isPlaying || getHostedReview()?.key !== hostedReview.key) return;
            const match = useStore.getState().songs.find((x) => isSameTrack(x.songName, x.artistName ?? '', playing.trackName, playing.artists));
            if (!match) return;
            setPlaceholderSong(null);
            reviewDrivenSong.current = match.id;
            navigation.setParams({ songId: match.id, byReview: true } as any);
          })
          .catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostedReview?.key, hostedReview?.shown]);
  // The song the quizzed word is from shows in Learn while it's asked
  const lastShown = useRef<string | null>(null);
  const activeSongRef = useRef(activeSongId);
  activeSongRef.current = activeSongId;
  const onReviewStatus = useCallback((status: ReviewStatus) => {
    // The review has its first screen up: the launch loading screen goes (LYR-158)
    launchReviewShown();
    setReviewStatus(status);
    setReviewPlace(status.item && !status.finished ? reviewPlaceOf(status) : null);
    if (status.item) setPlaceholderSong(null);
    const songId = status.item ? reviewItemSongId(status.item) : undefined;
    setQuizLockedSong(lockedSongFor({ hasItem: !!status.item, finished: status.finished, answered: status.answered }, songId));
    // A review waiting behind a song doesn't take Learn to its own (LYR-367)
    const switchSong = !!songId && songId !== activeSongRef.current && !getHostedReview()?.behind;
    if (switchSong) reviewDrivenSong.current = songId;
    // Only when another quiz shows (or none), not when the same one reports again
    const shownKey = status.item ? `${status.index}:${status.item.entry.id}` : null;
    if (shownKey === lastShown.current && !switchSong) return;
    lastShown.current = shownKey;
    // After the next quiz has painted: catching up on the saved answers and switching songs recount
    // the whole song, which held Next back
    requestAnimationFrame(() =>
      setTimeout(() => {
        freshWords.current = true;
        refreshWords();
        if (!switchSong || reviewDrivenSong.current !== songId || songId === activeSongRef.current) return;
        if (!useStore.getState().songs.some((s) => s.id === songId)) return;
        navigation.setParams({ songId, focus: undefined, fillIn: false, byReview: true } as any);
      }, 0)
    );
  }, [navigation]);
  useEffect(() => {
    if (followSpotify && spotify.currentLine !== null) setScrollToLine({ index: spotify.currentLine, key: Date.now() });
  }, [followSpotify, spotify.currentLine]);
  // The web address (and a restart) comes back to what's on screen: the song being read, or the quiz (LYR-367)
  const quizShown = inQuiz && !!hostedReview;
  useEffect(() => {
    const next = learnAddressParams(route.params, { quizShown, songId: song?.id, placeholder: placeholderSong });
    if (next) navigation.setParams(next as any);
  }, [quizShown, song?.id, placeholderSong, route.params?.songId, route.params?.byReview]);
  const focus = route.params?.focus;
  // A line opened from a quiz shows in Song mode, with Quiz to go back
  useEffect(() => {
    if (focus) setMode('song');
  }, [focus]);
  // A song opened from Songs (or the Spotify card) shows as a song, even with a review still running
  const openKey = route.params?.openKey;
  useEffect(() => {
    if (!openKey) return;
    // A review left running from earlier would take Quiz mode back to its own song: the Quiz switch asks this song's words instead
    if (getHostedReview()) endReview();
    setQuizMode(null);
    setMode('song');
    // The same song opened again has nothing new to compute, so Songs' loading state ends here
    setTimeout(() => setIsLoadingSong(false), 400);
  }, [openKey]);
  // Write mode (writing your own sentences) sits over the song; a song opened, a line found or a review started shows instead
  const [writing, setWriting] = useState(false);
  const writeOpened = useRef(false);
  if (writing) writeOpened.current = true;
  // A kept pane keeps its focused box too: back on the song, iPhone's keyboard goes (LYR-569)
  useEffect(() => {
    if (Platform.OS === 'ios' && !writing && !inQuiz) Keyboard.dismiss();
  }, [writing, inQuiz]);
  // Whatever takes the Display Settings' place closes them: a word, Word Details, Quiz or Write
  useEffect(() => {
    if (!isWide && selectedWord !== null) closeSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWord]);
  useEffect(() => closeSettings(), [mode, writing]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back closes them
  useEffect(() => {
    if (Platform.OS === 'web' || !learnFocused || !settingsOpen) return;
    const sub = appBack.addEventListener('hardwareBackPress', () => {
      closeSettings();
      return true;
    });
    return () => sub.remove();
  }, [learnFocused, settingsOpen, closeSettings]);
  useEffect(() => setWriting(false), [openKey, focus, hostedReview?.key, song?.id]);
  // The reader's Write brings Learn up writing (LYR-494); after the line above, which would end it
  const writeAsked = route.params?.write;
  useEffect(() => {
    if (!writeAsked) return;
    setWriting(true);
    navigation.setParams({ write: undefined } as any);
  }, [writeAsked]);
  // A song the person opened is the text opened last (LYR-494), never one a review put here
  useEffect(() => {
    if (openKey) reviewDrivenSong.current = undefined;
    // Learn brought up for a review or for Write shows no song the person opened
    const review = getHostedReview();
    if ((review && !review.behind) || route.params?.write) return;
    if (!navigation.isFocused() || !song || song.id === placeholderSong || route.params?.byReview || song.id === reviewDrivenSong.current) return;
    useLastTexts.getState().record('song', song.id);
  }, [song?.id, openKey, focus]);
  // Time with the song's lyrics up counts as Lyrics, in the song's language (LYR-221)
  const lyricsUp = !!song && !writing && !(inQuiz && hostedReview);
  const lyricsLanguage = song?.originalLanguages?.[0];
  useEffect(() => {
    setLyricsShown(lyricsUp);
    if (lyricsUp && learnFocused) setStudyLanguage(lyricsLanguage);
  }, [lyricsUp, learnFocused, lyricsLanguage]);
  // A line found by searching the lyrics stays marked until a word is tapped
  const [foundLine, setFoundLine] = useState<number | null>(null);
  useEffect(() => {
    if (selectedWord) setFoundLine(null);
  }, [selectedWord]);
  useEffect(() => setFoundLine(null), [song?.id]);
  // Search the lyrics: lines whose original or translation has the text, stepped through with next/previous
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchPos, setSearchPos] = useState(0);
  const searchMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!searchOpen || !q) return [] as number[];
    const found: number[] = [];
    lines.forEach((line, i) => {
      if (line.original.toLowerCase().includes(q) || line.translations.some((tl) => tl.text?.toLowerCase().includes(q))) found.push(i);
    });
    return found;
  }, [searchOpen, searchText, lines]);
  useEffect(() => setSearchPos(0), [searchText]);
  useEffect(() => {
    if (!searchOpen) return;
    const index = searchMatches[searchPos];
    if (index === undefined) {
      setFoundLine(null);
      return;
    }
    setFoundLine(index);
    setScrollToLine({ index, key: Date.now() });
  }, [searchOpen, searchMatches, searchPos]);
  const stepSearch = (by: number) => {
    if (searchMatches.length) setSearchPos((searchPos + by + searchMatches.length) % searchMatches.length);
  };
  // Quiz mode has no lyrics to search
  useEffect(() => {
    if (inQuiz && searchOpen) closeSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inQuiz]);
  const searchInputRef = useRef<TextInput>(null);
  const closeSearch = () => {
    setSearchOpen(false);
    setSearchText('');
    setFoundLine(null);
  };
  useFindShortcut({
    isFocused: () => learnFocused && !inQuiz,
    onFind: () => (searchOpen ? searchInputRef.current?.focus() : setSearchOpen(true)),
    searchOpen,
    onClose: closeSearch,
    canFind: lines.length > 0,
  });
  useEffect(() => {
    if (!focus || isRendering) return;
    const lineIndex = lines.findIndex((line) => line.original === focus.line);
    if (lineIndex === -1) return;
    setSelectedWord(focus.word ?? null);
    setFoundLine(focus.word ? null : lineIndex);
    setSelectedLine(focus.line);
    setSelectedLineIndex(lineIndex);
    setSelectedOccurrence(focus.occurrence ?? 1);
    setScrollToLine({ index: lineIndex, key: Date.now() });
    navigation.setParams({ focus: undefined });
  }, [focus, isRendering, lines, navigation]);

  // Turn off loading state once lines are computed
  useEffect(() => {
    if (song && computedLines.length > 0) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          setIsLoadingSong(false);
          setIsRendering(false);
        }, 50);
      });
    }
  }, [song, computedLines]);

  // Reset rendering state when song changes
  useEffect(() => {
    if (activeSongId) {
      setIsRendering(true);
    }
  }, [activeSongId]);

  // Gaps come back each time fill in the lyrics starts
  useEffect(() => {
    setAnsweredGaps(new Set());
    setGapTarget(null);
  }, [lyricQuiz]);

  // Reset unblurred translations when blur toggle changes or song changes
  useEffect(() => {
    setUnblurredTranslations(new Set());
  }, [blurTranslations, activeSongId]);

  useEffect(() => {
    setRevealedOriginals(new Set());
  }, [reverseLyrics, activeSongId]);

  useEffect(() => {
    setSeenTranslationLines(new Set());
    setSeenAllTranslations(false);
    setAnsweredGaps(new Set());
    setAnsweredMeanings(new Set());
    setGapTarget(null);
  }, [activeSongId]);

  useEffect(() => {
    if (!blurTranslations && showTranslations) setSeenAllTranslations(true);
  }, [blurTranslations, showTranslations]);

  // Close word panel when switching songs
  useEffect(() => {
    setSelectedWord(null);
    setSelectedLine(null);
    setSelectedLineIndex(null);
    setSelectedOccurrence(1);
  }, [activeSongId]);

  const handleLanguageChange = (languages: string[]) => {
    setLocalSelectedLanguages(languages);
    // Remember what was turned off or on among this song's translations
    const available = song ? translationNames(song.translations).map((t) => t.key) : [];
    const hidden = [
      ...hiddenTranslations.filter((key) => !languages.includes(key)),
      ...available.filter((key) => !languages.includes(key) && !hiddenTranslations.includes(key)),
    ];
    if (hidden.length !== hiddenTranslations.length || hidden.some((key) => !hiddenTranslations.includes(key))) {
      setHiddenTranslations(hidden);
    }
    if (languages.length === 0) {
      // If no languages selected, turn off translations
      if (showTranslations) {
        toggleTranslations();
      }
    } else {
      // If languages selected, turn on translations
      if (!showTranslations) {
        toggleTranslations();
      }
    }
  };

  // Mark mode: tapping or dragging across words picks them, to mark them all Known at once. Picked by
  // the word in lower case, so each of its occurrences shows picked
  const [markMode, setMarkMode] = useState(false);
  // Following waits while something on this song is in use, then opens what plays
  const followBusy =
    inQuiz || writing || lyricQuiz || (!!hostedReview && !hostedReview.behind) || selectedWord !== null || heldLine !== null ||
    !!dictation || sayLineIndex !== null || settingsOpen || searchOpen || markMode || !!lookupParams;
  const unsavedTrack = useFollowPlayer({
    on: following,
    busy: followBusy,
    track: spotify.track,
    song,
    openKey,
    focus,
    focusedRef: learnFocusedRef,
    focusCount: learnFocusCount,
    onOpen: (next) => {
      reviewDrivenSong.current = undefined;
      void useStore.getState().trackSongOpen(next.id);
      navigation.setParams({ songId: next.id, focus: undefined, fillIn: false, byReview: undefined } as any);
    },
  });
  // A followed track with no saved song takes the open song's place in Song mode, with its lyrics to get (LYR-667)
  const offer = following && !inQuiz && !writing && !lyricQuiz && !(hostedReview && placeholderSong === song?.id) ? unsavedTrack : null;
  // The search needs one artist; the player lists them all
  const getOfferedLyrics = () => {
    if (!offer) return;
    autoGotTracks.add(trackKeyOf(offer));
    navigation.navigate('Editor', { autoFetchSong: { songName: offer.trackName, artistName: offer.artists.split(', ')[0] ?? '' } });
  };
  const [autoGet] = usePersistedState(AUTO_GET_LYRICS_KEY, false, (v): v is boolean => typeof v === 'boolean');
  const autoFetchStep = useStore((s) => s.autoFetch?.step);
  useEffect(() => {
    if (!learnFocusedRef.current) return;
    if (shouldAutoGet({ on: autoGet && HAS_WEB_TAB, offer, playing: spotify.track, tried: autoGotTracks, step: autoFetchStep, busy: followBusy })) getOfferedLyrics();
    // getOfferedLyrics is new each draw
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGet, offer?.trackName, offer?.artists, spotify.track?.trackName, spotify.track?.artists, autoFetchStep, followBusy, learnFocusCount]);
  // Kept out of the screen's state, so a tap draws only the word it picks (LYR-330)
  const [picks] = useState(() => createWordPicks<{ word: string; line: string; lineIndex: number; occurrence: number }>());
  const [markedToast, setMarkedToast] = useState<string | null>(null);
  // The Undo of the toast saying what the picked words were set to
  const [markedUndo, setMarkedUndo] = useState<{ toast: string; run: () => unknown } | null>(null);
  const undoMarked = markedUndo && markedUndo.toast === markedToast ? markedUndo.run : undefined;
  useEffect(() => {
    if (!markedToast) return;
    const timer = setTimeout(() => setMarkedToast(null), undoMarked ? UNDO_MS : 3000);
    return () => clearTimeout(timer);
  }, [markedToast, undoMarked]);
  const pickWord = (word: string, line: string, lineIndex: number, occurrence: number, toggle: boolean) => {
    const cleaned = isSplitPhrase(word) ? word : cleanLyricWord(word);
    if (!cleaned || !isTappableLyric(cleaned)) return;
    if (toggle) picks.toggle(cleaned, { word: cleaned, line, lineIndex, occurrence });
    else picks.add(cleaned, { word: cleaned, line, lineIndex, occurrence });
  };
  const exitMarkMode = () => {
    picks.stop();
    setMarkMode(false);
  };
  const startMarkMode = () => {
    setSelectedWord(null);
    picks.start();
    setMarkMode(true);
  };
  // Made further down, from what the lines look up
  const changePickedRef = useRef<(save: () => void) => void>((save) => save());
  // Saves the words not saved yet at the level and moves the saved ones to it. The menu closes and the toast shows
  // first, and the words change right after (usePickedChange)
  const setPicked = (change: PickedChange) => {
    if (!song || picks.size() === 0) return;
    // Picks on a line set to another language are saved in it
    const byLanguage = new Map<string, Parameters<typeof setPickedWordsSkills>[0]>();
    for (const item of picks.values()) {
      const languages = wordLanguagesOf(item.line, item.word);
      const language = languages?.[0];
      if (!language) continue;
      const saved = ctxFor(languages).findSavedEntry(item.word);
      const cached = saved ? undefined : getPreloadedWord(language, item.word);
      // Meanings read by an older version of the parser aren't saved, e.g. halt's "often untranslatable"
      const definition = saved ? undefined : getFreshPreloadedWord(language, item.word)?.definitions?.[0];
      const picked = saved
        ? { word: item.word, savedId: saved.id, context: { context: item.line } }
        : {
            word: item.word,
            pronunciation: cached?.ipa || undefined,
            context: {
              context: item.line,
              definition: definition?.text,
              partOfSpeech: definition ? normalizePartOfSpeech(definition.partOfSpeech) : undefined,
              songId: song.id,
              songName: song.songName,
              fromSong: true,
              occurrence: item.occurrence,
            },
          };
      byLanguage.set(language, [...(byLanguage.get(language) ?? []), picked]);
    }
    const count = [...byLanguage.values()].reduce((sum, list) => sum + list.length, 0);
    if (!count) return;
    // Pick mode stays on with nothing picked, so more words can be picked; only its button ends it
    const done = pickedChangeText(count, change);
    setMarkedToast(done);
    setMarkedUndo(null);
    changePickedRef.current(() => {
      const saves = [...byLanguage].map(([language, picked]) => setPickedWordsSkills(picked, language, change));
      // The last one saved is put back first
      void Promise.all(saves).then((undos) =>
        setMarkedUndo({ toast: done, run: () => [...undos].reverse().forEach((undo) => void undo?.()) })
      );
    });
  };

  // The picked words as they are now, for the "Set to" menu's bars; unsaved ones start empty
  const pickedWords = (): SkillWord[] =>
    picks.values().map((item) => {
      const languages = wordLanguagesOf(item.line, item.word);
      return ctxFor(languages).findSavedEntry(item.word) ?? { word: item.word, language: languages?.[0] ?? 'unknown', contexts: [] };
    });

  // Ignores the picked words that aren't saved; saved ones are left as they are
  const ignorePicked = () => {
    if (picks.size() === 0) return;
    const all = picks.values();
    const byLanguage = new Map<string, string[]>();
    let skipped = 0;
    for (const item of all) {
      const languages = wordLanguagesOf(item.line, item.word);
      const language = languages?.[0] || 'unknown';
      if (ctxFor(languages).findSavedEntry(item.word)) skipped++;
      else if (!isIgnoredWord(item.word, language, { languages, line: item.line })) byLanguage.set(language, [...(byLanguage.get(language) ?? []), item.word]);
    }
    const count = [...byLanguage.values()].reduce((sum, list) => sum + list.length, 0);
    const done = `Ignored ${count} ${count === 1 ? 'word' : 'words'}`;
    setMarkedToast(skipped ? `${done}, ${skipped} saved left as is` : done);
    changePickedRef.current(() => {
      for (const [language, picked] of byLanguage) void ignoreWords(picked, language);
    });
  };

  // The word the last tap saved as new, which a longer Chinese or Japanese word grown from it replaces
  const autoSavedWordRef = useRef<string | null>(null);

  // `single` is the word itself when it's tapped as part of a phrase whose words sit apart, e.g. hört in
  // hört … auf: tapping it again once the phrase is selected selects just the word
  const handleWordPress = (word: string, line: string, lineIndex: number, occurrence: number, single?: { word: string; occurrence: number }) => {
    if (single && word.toLowerCase() === selectedWord?.toLowerCase() && lineIndex === selectedLineIndex && occurrence === selectedOccurrence) {
      handleWordPress(single.word, line, lineIndex, single.occurrence);
      return;
    }
    if (picks.isActive()) {
      pickWord(single?.word ?? word, line, lineIndex, single?.occurrence ?? occurrence, true);
      return;
    }
    const cleaned = isSplitPhrase(word) ? word : cleanLyricWord(word);
    autoSavedWordRef.current = null;
    clearAutoSaved();
    if (isTappableLyric(cleaned)) {
      setSelectedWord(cleaned);
      setSelectedLine(line);
      setSelectedLineIndex(lineIndex);
      setSelectedOccurrence(occurrence);
      // The word card opening above the lyrics pushes the line down, so it's brought back to the middle
      if (lineIndex !== TITLE_LINE) setScrollToLine({ index: lineIndex, key: Date.now(), center: true });
    }
  };

  // Selects a word or phrase dragged across, e.g. 二人 or "give up", ending at `end` in the line. The word
  // a tap just saved inside it, e.g. 二, is replaced by it. A phrase of words written apart keeps it, since
  // the phrase is saved only when Wiktionary has it
  const selectPhrase = (word: string, line: string, lineIndex: number, end: number, dragged?: TrimPhrase) => {
    // Three or more words dragged across can leave the ones between out, e.g. hört all dieser Schmerz auf -> hört … auf
    setDragSelection(dragged && dragged.words.length >= TRIM_WORDS ? { ...dragged, line, lineIndex } : null);
    // A word grown from the one just tapped, e.g. 二人 from 二, is saved instead of it
    const fetching = wordFetchRef.current;
    if (fetching && fetching.word === selectedWord && lineIndex === selectedLineIndex && !/\s/.test(word.trim()) && word.includes(fetching.word)) {
      fetching.cancelled = true;
    }
    const autoSaved = autoSavedWordRef.current;
    autoSavedWordRef.current = null;
    if (autoSaved && !/\s/.test(word.trim()) && autoSaved === selectedWord && lineIndex === selectedLineIndex && word.includes(autoSaved)) {
      const entry = findSavedEntry(autoSaved);
      if (entry && entry.contexts.length <= 1) void deleteWord(entry.id);
    }
    setSelectedWord(word);
    setSelectedLine(line);
    setSelectedLineIndex(lineIndex);
    setSelectedOccurrence(Math.max(1, line.slice(0, end).split(word).length - 1));
    setScrollToLine({ index: lineIndex, key: Date.now(), center: true });
  };

  // The words of a phrase dragged across, to leave some of them out, and which are left out
  const [dragSelection, setDragSelection] = useState<(TrimPhrase & { line: string; lineIndex: number }) | null>(null);

  // Selects some words of a line as one: next to each other as a phrase, apart as hört … auf, one as itself
  const selectLineWords = (words: { word: string; index: number }[], line: string, lineIndex: number, start: number) => {
    if (words.length === 0) return;
    const phrase = joinLineWords(words);
    setSelectedWord(phrase);
    setSelectedLine(line);
    setSelectedLineIndex(lineIndex);
    setSelectedOccurrence(phraseOccurrenceAt(line, phrase, start));
  };

  // Where each word of each line is laid out, to find the words a drag goes across
  const wordRectsRef = useRef<Record<number, (MeasuredRect | undefined)[]>>({});
  // The words being dragged across show selected until the finger lifts (picks.drag)
  const dragStartRef = useRef(-1);
  const fromEmptyRef = useRef(false);
  const swipeBack = useSwipeBack();
  // Characters of the word a drag started on that it leaves out, e.g. 2 for a drag starting on aurai of j'aurai
  const dragCutRef = useRef(0);

  const handleTranslationPress = (lineIndex: number, translationIndex: number) => {
    const key = `${lineIndex}-${translationIndex}`;
    if (blurTranslations) {
      if (!unblurredTranslations.has(key)) {
        setUnblurredTranslations((prev) => new Set(prev).add(key));
        setSeenTranslationLines((prev) => new Set(prev).add(lineIndex));
      } else {
        setUnblurredTranslations((prev) => {
          const newSet = new Set(prev);
          newSet.delete(key);
          return newSet;
        });
      }
    }
  };

  // IPA of unsaved words preloaded from Wiktionary as their lines scroll into view is cached (utils/preloadedIpa),
  // also across restarts. Read from there, so a lookup only redraws the lines it belongs to
  // Words waiting for or being looked up, which show the loading spinner a tapped word does
  const preloadPendingRef = useRef(new Set<string>());
  const [preloadedLines, setPreloadedLines] = useState<Record<number, number>>({});
  const [visibleRange, setVisibleRange] = useState<VisibleLines | null>(null);
  // Lookups are only for lyrics someone sees (LYR-129): not behind Quiz or Write, another tab, or with the app in
  // the background, so a review isn't slowed down or rate-limited
  const appActive = useAppActive();
  const songShown = learnFocused && !inQuiz && !writing && appActive;
  // Another Learn from language has its own meanings: the words are looked up again, and the lines drawn with them
  const learnFromReadRef = useRef(learnFrom);
  useEffect(() => {
    if (learnFromReadRef.current === learnFrom) return;
    learnFromReadRef.current = learnFrom;
    preloadRequestedRef.current.clear();
    fittingRequestedRef.current.clear();
    meaningsRequestedRef.current.clear();
    setPreloadedLines((prev) => Object.fromEntries(lines.map((_, i) => [i, (prev[i] ?? 0) + 1])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnFrom]);
  // A mixed line's words that common words and spellings don't tell apart have their meanings read in each of the
  // song's languages, so the line's translation tells which one they're in: ma "but" is Italian (LYR-13)
  const meaningsRequestedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!song || !songShown || !visibleRange || (song.originalLanguages?.length ?? 0) < 2) return;
    for (let i = visibleRange.from; i <= visibleRange.to; i++) {
      const text = lines[i]?.original;
      if (!text?.trim()) continue;
      for (const { word, languages } of wordsNeedingMeanings(song, text)) {
        // A known word off screen waits until its line is on it
        if (!isShownLine(visibleRange, i) && isKnownWord(word, languages[0])) continue;
        for (const language of languages) {
          const key = `${language}\u0000${word.toLowerCase()}`;
          if (meaningsRequestedRef.current.has(key)) continue;
          meaningsRequestedRef.current.add(key);
          getWiktionaryDefinitions(word, language)
            .then((defs) => noteMeanings(word, language, (defs ?? []).map((d) => d.text).filter(Boolean)))
            .catch(() => meaningsRequestedRef.current.delete(key));
        }
      }
    }
  }, [song, songShown, visibleRange, lines, learnFrom]);

  // The meaning above a saved word that fits the line's translation, when the saved one isn't in it,
  // e.g. auch saved as "even" in "I think you are, too" shows "too", like Look Up fills it in.
  // Uses the saved meanings and Wiktionary's, once read; null keeps the saved one
  // The title's place among the lines has the translations' titles
  const titleTranslations = (song?.translations ?? []).flatMap((t, i) => (
    t.title?.trim() && !isRomanized(t.language) ? [{ index: i, key: translationNames(song!.translations)[i].key, language: t.language, text: t.title.trim() }] : []
  ));
  const lineTranslationOf = (lineIndex: number): string | undefined => lineIndex === TITLE_LINE
    ? titleTranslations.map((t) => t.text).join(' / ') || undefined
    : lines[lineIndex]?.translations
      .filter((tl) => !isRomanized(tl.language) && tl.text)
      .map((tl) => tl.text)
      .join(' / ');
  const fittingMeaning = (entry: WordEntry, ctx: { definition?: string } | null, lineIndex: number): string | null =>
    fittingMeaningFor(entry, ctx, lineTranslationOf(lineIndex), peekWiktionaryDefinitions(entry.word, entry.language) ?? []);

  // Saved words on screen have their Wiktionary meanings read, so the line's translation can pick the one it's about.
  // Only those whose saved meaning isn't in the translation, or has no word type yet (LYR-467)
  const [preloadCacheLoaded, setPreloadCacheLoaded] = useState(false);
  const fittingRequestedRef = useRef(new Set<string>());
  const fittingFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (fittingFlushRef.current) clearTimeout(fittingFlushRef.current);
  }, []);
  useEffect(() => {
    // What earlier sessions and other devices read comes first
    if (!songShown || !preloadCacheLoaded || !showMeaning || !visibleRange) return;
    for (let li = visibleRange.shownFrom; li <= visibleRange.shownTo; li++) {
      const line = lines[li];
      if (!line || !line.translations.some((tl) => tl.text)) continue;
      const translation = lineTranslationOf(li);
      const seen = new Map<string, number>();
      for (const token of splitLyricTokens(line.original)) {
        const word = cleanLyricWord(token);
        const occurrence = (seen.get(word) ?? 0) + 1;
        seen.set(word, occurrence);
        const entry = word ? ctxFor(wordLanguagesOf(line.original, word)).findSavedEntry(word) : undefined;
        if (!entry) continue;
        if (peekWiktionaryDefinitions(entry.word, entry.language)) {
          if (!hasKnownDefinitions(entry.language, entry.word)) keepReadMeanings(entry);
          continue;
        }
        const key = `${entry.language}\u0000${entry.word}`;
        if (fittingRequestedRef.current.has(key)) continue;
        if (!hasUntypedMeaning(entry) && !wantsFittingMeaning(entry, findWordContext(entry, line.original, occurrence), translation)) continue;
        fittingRequestedRef.current.add(key);
        getWiktionaryDefinitions(entry.word, entry.language).then((defs) => {
          if (!defs?.length || !preloadAliveRef.current) return;
          // Only the lines with the word are drawn again, and the meanings that come in together are drawn in
          // one go: each one drew every line of the song again before
          lines.forEach((l, i) => {
            if (textHasWord(l.original, entry.word)) preloadDirtyRef.current.add(i);
          });
          if (fittingFlushRef.current) return;
          fittingFlushRef.current = setTimeout(() => {
            fittingFlushRef.current = null;
            if (!preloadAliveRef.current || preloadDirtyRef.current.size === 0) return;
            const dirty = [...preloadDirtyRef.current];
            preloadDirtyRef.current.clear();
            setPreloadedLines((prev) => {
              const next = { ...prev };
              for (const index of dirty) next[index] = (next[index] ?? 0) + 1;
              return next;
            });
          }, PRELOAD_FLUSH_MIN_MS);
        }).catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songShown, preloadCacheLoaded, showMeaning, visibleRange, lines, learnFrom]);

  // What each drawn line looked up about its words, by line and its text
  const lineLookupsRef = useRef(new Map<number, Map<string, LineLookupNotes>>());
  // Leaves a word of the dragged phrase out, or puts it back: tapped above its card, or held in the line
  const toggleDragged = (index: number) => {
    const next = dragSelection && toggleWord(dragSelection, index);
    if (!dragSelection || !next) return;
    setDragSelection({ ...dragSelection, dropped: next.dropped });
    selectLineWords(next.kept, dragSelection.line, dragSelection.lineIndex, dragSelection.spans[0][0]);
  };
  const holdWord = (lineIndex: number, at: number) => {
    if (picks.isActive() || !dragSelection || dragSelection.lineIndex !== lineIndex || selectedLineIndex !== lineIndex || !isSelectedPhrase(dragSelection, selectedWord)) return false;
    const index = phraseWordAt(dragSelection, at);
    if (index < 0) return false;
    toggleDragged(index);
    return true;
  };

  const pressHandlersRef = useRef({ handleWordPress, selectPhrase, holdWord });
  pressHandlersRef.current = { handleWordPress, selectPhrase, holdWord };
  // The saved and ignored words of a language set (a song's, or a line set to another language): a
  // change to them redraws only the lines it changes
  const lookupsFor = useMemo(() => {
    const cache = new Map<string, WordLookups>();
    return (languages?: string[], line?: string): WordLookups => {
      // An English line in German lyrics has all of its words ignored (LYR-641)
      const knownLine = isKnownLanguageLine(line, languages) ? line : undefined;
      const key = `${(languages ?? []).join('\u0000')}${knownLine ? '\u0000known line' : ''}`;
      const cached = cache.get(key);
      if (cached) return cached;
      const ctx = ctxFor(languages);
      const language = languages?.[0] || 'unknown';
      const made = keptLookups({
        saved: ctx.findSavedEntry,
        entry: ctx.findWordEntry,
        ignored: (word) => isIgnoredWord(word, language, { languages, line: knownLine }),
        listed: (word) => isListedWord(word, language),
        gap: gapEntry,
        compound: (word) => getCompoundParts(word, compoundSplits, knownGermanWords),
        splits: () => ctx.savedSplitPhrases,
      });
      cache.set(key, made);
      return made;
    };
  }, [ctxFor, isIgnoredWord, isListedWord, gapEntry, compoundSplits, knownGermanWords]);
  // Line shown in the settings preview: the selected line, otherwise the
  // shortest-enough line with the most saved words that have an emoji or IPA
  const previewLineIndex = useMemo(() => {
    if (selectedLineIndex !== null && lines[selectedLineIndex]?.original.trim()) {
      return selectedLineIndex;
    }
    let best: { index: number; score: number; fits: boolean } | null = null;
    lines.forEach((line, index) => {
      const lineWords = line.original.split(/\s+/).filter((w) => removeSpecialChars(w));
      if (lineWords.length === 0) return;
      const score = lineWords.filter((w) => {
        const entry = findWordEntry(removeSpecialChars(w));
        return !!entry && !!(
          entry.emoji || entry.pronunciation || entry.contexts?.some((c) => c.emoji || c.ipa)
        );
      }).length;
      const fits = lineWords.length <= PREVIEW_MAX_WORDS;
      if (score === 0) return;
      if (!best || (fits && !best.fits) || (fits === best.fits && score > best.score)) {
        best = { index, score, fits };
      }
    });
    return (best as { index: number } | null)?.index ?? null;
  }, [lines, selectedLineIndex, findWordEntry]);

  // Get translation line for the selected line, from the languages shown
  const shownTitleTranslations = showTranslations ? titleTranslations.filter((t) => localSelectedLanguages.includes(t.key)) : [];
  const translationLineOf = (languages?: string[]) =>
    selectedLineIndex === TITLE_LINE
      ? titleTranslations.filter((t) => !languages || languages.includes(t.key)).map((t) => t.text).join(' / ') || undefined
      : selectedLineIndex !== null && lines[selectedLineIndex]
      ? lines[selectedLineIndex].translations
          .filter((tl) => tl.show && !isRomanized(tl.language) && (!languages || languages.includes(tl.key)))
          .sort((a, b) => Number(!!b.first) - Number(!!a.first))
          .map((tl) => tl.text)
          .join(' / ')
      : undefined;
  const shownTranslationLine = translationLineOf(localSelectedLanguages);
  // A looked-up word's context keeps the line's translation even with translations turned off
  const selectedTranslationLine = localSelectedLanguages.length ? shownTranslationLine : translationLineOf();

  // A tapped new word is saved as Seen, as Look up and Save would: with Wiktionary's first IPA, its
  // recordings, and the meaning found in the line's translation (or else the first) for this line.
  // The saved word's card then quizzes that meaning. A word tapped away from before Wiktionary
  // answers keeps loading and is saved once it does; a phrase Wiktionary doesn't have isn't saved.
  const activeLanguages = activeCtx.languages;
  const songLanguage = activeLanguages?.[0];
  // Words are ignored per song language, like on the new word card
  const ignoreLanguage = songLanguage || 'unknown';
  // A German noun tapped inside a line is its own word, even when a lowercase word spelled like it is saved,
  // e.g. Leben apart from leben; at the start of a line it may only be capitalized by the line
  const selectedOpensLine = !!selectedWord && !!selectedLine && selectedOccurrence === 1 &&
    selectedLine.replace(/^[^\p{L}\p{N}]+/u, '').startsWith(selectedWord);
  const findSelectedEntry = (word: string) => {
    const entry = findSavedEntry(word);
    return entry && isGermanSong && isCapitalizedWord(word) && !selectedOpensLine && !hasExactSpelling(entry, word) ? undefined : entry;
  };
  const selectedWordSaved = !!selectedWord && !!findSelectedEntry(selectedWord);
  // A tapped word whose translation has none of its meanings is marked at a synonym of one (LYR-561)
  useTappedSynonyms(selectedWord ? findSelectedEntry(selectedWord) : null, selectedTranslationLine);
  const selectedWordIgnored = !!selectedWord && !!songLanguage && isIgnoredWord(selectedWord, songLanguage, { languages: activeLanguages, line: selectedLine });
  // A tapped word is looked up and saved at Seen with its line, once per tap, as in the reader (useTapAutoSave),
  // unless Auto save is off
  const autoSave = useStore((s) => s.autoSave);
  const tapSource = useMemo(() => (song ? { songId: song.id, songName: song.songName } : null), [song?.id, song?.songName]);
  const { fetchingWord, justSavedWord } = useTapAutoSave({
    word: selectedWord,
    line: selectedLine,
    lineIndex: selectedLineIndex,
    occurrence: selectedOccurrence,
    translationLine: selectedTranslationLine,
    languages: activeLanguages,
    saved: selectedWordSaved,
    ignored: selectedWordIgnored,
    autoSave,
    source: tapSource,
    isKorean: isKoreanSong,
    elidedStartsOf,
    selectedWordRef,
    autoSavedWordRef,
    wordFetchRef,
    onLowercased: setSelectedWord,
    onLoading: (key, loading) => setLoadingWords((keys) => {
      if (keys.has(key) === loading) return keys;
      const next = new Set(keys);
      if (loading) next.add(key);
      else next.delete(key);
      return next;
    }),
  });

  // A new word's card asks for its meaning before showing it (LYR-335)
  const guessEntry = selectedWord && selectedWordSaved ? findSelectedEntry(selectedWord) : undefined;
  const guessMeaningOf = guessEntry ? guessSense(guessEntry, selectedLine, selectedOccurrence, song?.id) : null;
  // A word saved within the hour isn't quizzed (LYR-348)
  const quizCooling = useQuizCooldown(selectedTap, guessEntry, navigation);
  // The selected line's translations, as LearnLyricsView keys them
  const selectedLineTranslationCount =
    selectedLineIndex === TITLE_LINE
      ? shownTitleTranslations.length
      : selectedLineIndex !== null && lines[selectedLineIndex]
      ? lines[selectedLineIndex].translations.filter((tl) => tl.show && !isRomanized(tl.language) && localSelectedLanguages.includes(tl.key)).length
      : 0;
  // The quiz would give itself away when the line's translation is, or was, readable
  const selectedTranslationSeen =
    selectedLineIndex !== null &&
    showTranslations &&
    selectedLineTranslationCount > 0 &&
    (!blurTranslations || reverseLyrics || seenAllTranslations || seenTranslationLines.has(selectedLineIndex));

  // No meaning quiz while the answer is in sight: the meanings above the words or the line's translation
  const quizGivenAway = meaningQuizHidden(showMeaning, selectedTranslationSeen, lookedUpTap === selectedTap);
  // Wide: the quiz comes before the Word Editor, in the right panel (LYR-444)
  const guess = useLookupQuiz({
    entry: guessEntry,
    sense: guessMeaningOf,
    tap: selectedTap,
    isWide,
    enabled: !isWide || !(inQuiz || writing),
    coolingDown: quizCooling || quizGivenAway,
    givenAway: quizGivenAway,
    unsavable: selectedWordIgnored || (!autoSave && !guessEntry) || (!!selectedWord && isListedWord(selectedWord, song?.originalLanguages?.[0] ?? '')),
    loading: !!selectedWord && fetchingWord === selectedWord,
  });
  // Its meaning and emoji stay off the lines until then, and while it's first looked up
  const guessHidden = selectedWord && ((isWide ? guess.step === 'loading' : autoSave && !selectedWordSaved && !quizGivenAway) || guess.pending) ? selectedWord : null;

  const lyricLevels = useLyricLevels();
  const { drawn: drawnLookupsFor, changePicked } = usePickedChange(picks, lookupsFor);
  changePickedRef.current = changePicked;
  // Anything else the lines show from: a change to it redraws every line. The tapped word and the words being
  // looked up redraw only the lines they show on (lineSelection, under lineVersions), a pick or a drag only its words
  const drawAllLines = useMemo(() => ({}), [lyricLevels, song?.originalLanguages, song?.lineLanguages, song?.id, showIpa, showIpaBrackets, showEmoji, showLineFlags, showMeaning, fontSize, showMasteryLevelColors, findWordContext, wideWordSpacing, annotationGap, framePadding, highlightNewWords, quietKnownWords, lines, ignoredLineSet]);
  const lineSelection = useMemo((): LineSelection => ({
    word: selectedWord,
    lineIndex: selectedLineIndex,
    occurrence: selectedOccurrence,
    loading: loadingWords,
    hidden: guessHidden,
  }), [selectedWord, selectedLineIndex, selectedOccurrence, loadingWords, guessHidden]);
  const renderPressableText = useCallback((text: string, lineIndex: number) => {
    // Each lookup about the line's words is noted down, so a change to the saved or ignored words
    // redraws only the lines whose answers change (lineVersions)
    const notes: LineLookupNotes = new Map();
    const byText = lineLookupsRef.current.get(lineIndex) ?? new Map<string, LineLookupNotes>();
    byText.set(text, notes);
    lineLookupsRef.current.set(lineIndex, byText);
    // A line set to another language is drawn with that language's lookups
    const lineLanguages = lineLanguagesOf(text);
    const lineCtx = ctxFor(lineLanguages);
    // The line's translation, which picks the meaning shown above a word not saved yet
    const lineTranslation = lineTranslationOf(lineIndex);
    const looked = noteLookups(drawnLookupsFor(lineLanguages, text), notes);
    // A line not drawn again keeps its handlers, so they call the latest ones
    const handleWordPress = (...args: Parameters<typeof pressHandlersRef.current.handleWordPress>) =>
      pressHandlersRef.current.handleWordPress(...args);
    const selectPhrase = (...args: Parameters<typeof pressHandlersRef.current.selectPhrase>) =>
      pressHandlersRef.current.selectPhrase(...args);
    const rects = (wordRectsRef.current[lineIndex] ??= []);
    return renderLyricLine({
      text,
      lineIndex,
      lineLanguages,
      wordLanguagesOf: (line, word) => wordLanguagesOf(line, word),
      ctx: lineCtx,
      lookups: looked,
      lineTranslation,
      findWordContext,
      fittingMeaning: (entry, ctx) => fittingMeaning(entry, ctx, lineIndex),
      settings: { fontSize, showIpa, showIpaBrackets, showEmoji, showMeaning, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing, annotationGap, framePadding },
      flagsOn: !!showLineFlags && isMultilingualSong(song),
      selectedWord,
      selectedLineIndex,
      selectedOccurrence,
      hideMeaningOf: guessHidden,
      under: lyricLevels,
      ignoredLine: ignoredLineSet.has(lineIgnoreKey(text)),
      picks,
      onWordPress: (word, occurrence, single) => handleWordPress(word, text, lineIndex, occurrence, single),
      onWordHold: (at) => pressHandlersRef.current.holdWord(lineIndex, at),
      onLongPress: () => setHeldLine(lineIndex),
      onGapPress: (gap, word, occurrence) => {
        setGapTarget({ entryId: gap.id, lineIndex, occurrence });
        handleWordPress(word, text, lineIndex, occurrence);
      },
      isLoadingWord: (word, occurrence) => loadingWords.has(loadingWordKey(word, lineIndex, occurrence)),
      isPreloadPending: (language, word) => preloadPendingRef.current.has(preloadKey(language, word)),
      onWordLayout: (i) => (event: LayoutChangeEvent) => {
        rects[i] = measuredRect(event);
      },
      // Dragging across words selects them as one, Chinese, Japanese or Thai characters as a word, e.g. 二人,
      // others as a phrase, e.g. "give up". Vertical drags fall through to scrolling
      wrap: (drawn, { textWords, occurrenceMap, tokenEnds }) => {
        // `at` is the gesture event, which places the view its x and y are in (utils/liveRects)
        const wordAt = (x: number, y: number, at: Parameters<typeof liveRects>[1]) => {
          const now = liveRects(rects, at);
          return findWordIndex(textWords.map((w, i) => (w.trim() && cleanLyricWord(w) ? now[i] : undefined)), x, y);
        };
        const dragTo = (at: Parameters<typeof liveRects>[1]) => {
          const end = wordAt(at.x, at.y, at);
          return end < 0 ? null : draggedPhrase(textWords, dragStartRef.current, end);
        };
        const drag = sidebarFirst(Gesture.Pan())
          .runOnJS(true)
          .activeOffsetX([-8, 8])
          .failOffsetY([-12, 12])
          .onStart((event) => {
            const x = event.x - event.translationX;
            const y = event.y - event.translationY;
            fromEmptyRef.current = Platform.OS === 'ios' && !isOnWords(liveRects(rects, event), x, y);
            dragStartRef.current = fromEmptyRef.current ? -1 : wordAt(x, y, event);
            if (dragStartRef.current < 0) return;
            // A drag starting on the rest of an elided word, e.g. aurai of j'aurai, leaves the start out
            dragCutRef.current = 0;
            const startToken = textWords[dragStartRef.current];
            const startRect = liveRects(rects, event)[dragStartRef.current];
            const startCut = startToken.search(/['’]/) + 1;
            if (startRect && startCut > 0 && startCut < startToken.length && hasContractedPrefix(cleanLyricWord(startToken).replace(/’/g, "'"))) {
              const x = event.x - event.translationX;
              if (x > startRect.x + startRect.width * (startCut / startToken.length)) dragCutRef.current = startCut;
            }
            const range = dragTo(event);
            if (range) picks.drag({ line: lineIndex, from: range.from, to: range.to });
          })
          .onUpdate((event) => {
            if (dragStartRef.current < 0) return;
            const range = dragTo(event);
            if (range) picks.drag({ line: lineIndex, from: range.from, to: range.to });
          })
          .onEnd((event) => {
            if (fromEmptyRef.current && isSwipeBack(event.translationX, event.velocityX)) swipeBack();
            if (dragStartRef.current < 0) return;
            const range = dragTo(event) ?? draggedPhrase(textWords, dragStartRef.current, dragStartRef.current);
            if (range.from === range.to) handleWordPress(picks.isActive() ? lineCtx.pickTargetOf(textWords[range.from]) : textWords[range.from], text, lineIndex, occurrenceMap[range.from] || 1);
            else if (picks.isActive()) {
              for (let j = range.from; j <= range.to; j++) pickWord(lineCtx.pickTargetOf(textWords[j]), text, lineIndex, occurrenceMap[j] || 1, false);
            } else if (isTappableLyric(range.word)) {
              const cut = dragStartRef.current === range.from ? dragCutRef.current : 0;
              const tokens = textWords.slice(range.from, range.to + 1);
              tokens[0] = tokens[0].slice(cut);
              // A drag ending on the start of an elided word, e.g. j' of j'aurai, leaves the rest out
              const endToken = tokens[tokens.length - 1];
              const endRect = liveRects(rects, event)[range.to];
              const endCut = endToken.search(/['’]/) + 1;
              let endTrim = 0;
              if (tokens.length > 1 && dragStartRef.current === range.from && endRect && endCut > 0 && endCut < endToken.length &&
                  hasContractedPrefix(cleanLyricWord(endToken).replace(/’/g, "'")) &&
                  event.x < endRect.x + endRect.width * (endCut / endToken.length)) {
                endTrim = endToken.length - endCut;
                tokens[tokens.length - 1] = endToken.slice(0, endCut);
              }
              // Where each token ends, the first and last without what an elided start or rest left out
              const ends = tokens.map((_, k) => tokenEnds[range.from + k] - (k === tokens.length - 1 ? endTrim : 0));
              selectPhrase(cut || endTrim ? cleanLyricWord(tokens.join('')) : range.word, text, lineIndex, tokenEnds[range.to] - endTrim, trimPhrase(tokens, ends));
            }
          })
          .onFinalize(() => {
            dragStartRef.current = -1;
            picks.drag(null);
          });
        return <GestureDetector gesture={drag}>{drawn}</GestureDetector>;
      },
    });
  }, [ctxFor, lineLanguagesOf, wordLanguagesOf, drawnLookupsFor, drawAllLines, showLineFlags, lineSelection]);

  // A number per line that changes when the line has to be drawn again: all of them when anything but the
  // words changes, else only for the lines whose lookups now get other answers
  const lineVersionsRef = useRef<{ drawAll: object; selection: LineSelection; versions: number[] }>({ drawAll: drawAllLines, selection: lineSelection, versions: [] });
  const lineVersions = useMemo(() => {
    const prev = lineVersionsRef.current;
    const drawAll = prev.drawAll !== drawAllLines;
    if (drawAll) lineLookupsRef.current.clear();
    const selected = drawAll || prev.selection === lineSelection
      ? new Set<number>()
      : selectionChangedLines(prev.selection, lineSelection, lines.length, (i) => [lines[i].original, ...(lineLookupsRef.current.get(i)?.keys() ?? [])]);
    const versions = lines.map((_, i) => {
      const version = prev.versions[i] ?? 0;
      if (drawAll || selected.has(i)) return version + 1;
      const byText = lineLookupsRef.current.get(i);
      if (!byText) return version;
      for (const [text, notes] of byText) if (!sameLookups(drawnLookupsFor(lineLanguagesOf(text), text), notes)) return version + 1;
      return version;
    });
    lineVersionsRef.current = { drawAll: drawAllLines, selection: lineSelection, versions };
    return versions;
  }, [drawnLookupsFor, lineLanguagesOf, drawAllLines, lineSelection, lines]);


  // Unsaved words in the lines on screen (and a screen's worth around them) have their IPA preloaded, so it shows
  // above them like a saved word's. Only the lookup is kept for the session: nothing is saved. Words are asked
  // five at a time in reading order, each once; saved, ignored and number words are left out
  const preloadQueueRef = useRef<{ key: string; word: string; lines: number[]; translation?: string; atStart: boolean; languages: string[] }[]>([]);
  const preloadActiveRef = useRef(0);
  const preloadPumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preloadRequestedRef = useRef(new Set<string>());
  const preloadDirtyRef = useRef(new Set<number>());
  const preloadFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preloadAliveRef = useRef(true);
  const preloadAllowedRef = useRef(songShown);
  preloadAllowedRef.current = songShown;
  useEffect(() => {
    preloadAliveRef.current = true;
    return () => {
      preloadAliveRef.current = false;
      if (preloadFlushRef.current) clearTimeout(preloadFlushRef.current);
      if (preloadPumpTimerRef.current) clearTimeout(preloadPumpTimerRef.current);
    };
  }, []);
  const preloadSongLanguage = song?.originalLanguages?.[0];
  const [nativeLanguages] = useNativeLanguages();
  // Words looked up in earlier sessions show at once, and aren't asked again
  useEffect(() => {
    void loadPreloadedIpa().then(() => {
      if (!preloadAliveRef.current) return;
      setPreloadCacheLoaded(true);
      // Lines drawn before the cache was read
      setPreloadedLines((prev) => Object.fromEntries(Object.keys(prev).concat(lines.map((_, i) => String(i))).map((i) => [i, (prev[+i] ?? 0) + 1])));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Read for the IPA and the meaning above a word not saved yet, so either one turned on needs it
    if (!songShown || !preloadCacheLoaded || (!showIpa && !showMeaning) || !visibleRange || !preloadSongLanguage || !song) return;
    const language = preloadSongLanguage;
    const candidates = new Map<string, { key: string; word: string; lines: number[]; translation?: string; atStart: boolean; languages: string[] }>();
    // Top to bottom, and left to right within a line
    const order = lines.map((_, i) => i).filter((i) => i >= visibleRange.from && i <= visibleRange.to);
    if (titleAsLyrics) order.unshift(TITLE_LINE);
    for (const lineIndex of order) {
      const text = lineIndex === TITLE_LINE ? song.songName : lines[lineIndex].original;
      if (isLineIgnored(song, text)) continue;
      // A line set to another language looks its words up in that one
      const lineLangs = lineLanguagesOf(text);
      const lineCtx = ctxFor(lineLangs);
      for (const token of splitLyricTokens(text)) {
        if (!token.trim()) continue;
        const word = cleanLyricWord(token);
        // A word in another of the song's languages than the rest of its line, e.g. spaghetti in a French line
        const wordLangs = wordLanguagesOf(text, word) ?? lineLangs;
        const lineLanguage = wordLangs?.[0] ?? language;
        if (!word || !isLyricWord(word) || /\p{N}/u.test(word) || word.includes(' ') || isCjkWord(word)) continue;
        // Native-language words aren't looked up on their own (Settings), only when tapped
        if (isNativeLanguage(lineLanguage, nativeLanguages)) continue;
        // Nor are English words in German lyrics, which German Wiktionary entries aren't about (LYR-641)
        if (isKnownLanguageWord(word, lineLanguage) || isKnownLanguageLine(text, lineLangs)) continue;
        // Elided words, e.g. l'essence, show their parts' IPA instead
        if ((lineCtx.hasFrenchLanguage || lineCtx.hasItalianLanguage) && hasContractedPrefix(word)) continue;
        if (lineCtx.findSavedEntry(word)) continue;
        // A known-list word shows no IPA while known words go quiet, so it needn't be looked up
        // and while its line is off screen it waits (LYR-467)
        if ((quietKnownWords || (lineIndex !== TITLE_LINE && !isShownLine(visibleRange, lineIndex))) && isListedWord(word, lineLanguage)) continue;
        const key = preloadKey(lineLanguage, word);
        if (hasPreloadedIpa(key) || preloadRequestedRef.current.has(key)) continue;
        const known = candidates.get(key);
        if (known) {
          if (!known.lines.includes(lineIndex)) known.lines.push(lineIndex);
        } else {
          // The line's translation, to pick the meaning it's about
          const translation = lineTranslationOf(lineIndex);
          candidates.set(key, { key, word, lines: [lineIndex], translation: translation || undefined, atStart: opensLine(text, word), languages: wordLangs?.length ? wordLangs : [lineLanguage] });
        }
      }
    }
    // What's on screen now goes first, ahead of words queued for lines scrolled away from
    preloadQueueRef.current = [...candidates.values()];
    const flush = () => {
      preloadFlushRef.current = null;
      if (!preloadAliveRef.current || preloadDirtyRef.current.size === 0) return;
      const dirty = [...preloadDirtyRef.current];
      preloadDirtyRef.current.clear();
      setPreloadedLines((prev) => {
        const next = { ...prev };
        for (const index of dirty) next[index] = (next[index] ?? 0) + 1;
        return next;
      });
    };
    if (preloadDirtyRef.current.size && !preloadFlushRef.current) preloadFlushRef.current = setTimeout(flush, 50);
    // A song in several languages, e.g. German then French, has each word looked up in the first language that has it
    const lookUpIn = async (word: string, wordLanguage: string, translation: string | undefined, atStart: boolean, fallbacks: boolean): Promise<PreloadedWord> => {
      const readAs = meaningsKey(wordLanguage);
      const first = async (candidate: string) => (await getWiktionaryPronunciation(candidate, wordLanguage))?.ipa.find(Boolean);
      const [direct, written] = await Promise.all([
        first(word),
        getWiktionaryDefinitions(word, wordLanguage).catch(() => null),
      ]);
      let ipa = direct;
      let definitions = written;
      // A capitalized word whose line means the lowercase one, e.g. Lange as "long": that one's meanings and IPA,
      // with the capitalized ones after them for a line that means those
      let spelling: string | undefined;
      const inLine = await lineSpelling(word, wordLanguage, written ?? [], translation, atStart);
      if (inLine.spelling === 'lower') {
        spelling = word.toLowerCase();
        definitions = [...inLine.lower, ...(written ?? []).filter((w) => !inLine.lower.some((d) => d.text === w.text))];
        ipa = (await first(spelling)) ?? ipa;
      }
      // The slower guesses only when no language had the word as written
      if (fallbacks && !ipa) {
        for (const full of await fullFormsFor(word, wordLanguage)) {
          const fullIpa = await first(full);
          const elided = fullIpa ? (isGermanLanguage([wordLanguage]) ? clippedFormIpa(word, fullIpa) : fullIpa) : undefined;
          if (elided) { ipa = elided; break; }
        }
      }
      if (fallbacks && !ipa) {
        // A Korean word without its particles or a Spanish or Portuguese verb without its pronouns, as a tapped one
        const base = (isKoreanLanguage([wordLanguage]) ? getKoreanStem(word, { loose: true }) : null) ??
          getRomanceBaseWord(word, [wordLanguage], { loose: true });
        if (base && base !== word) ipa = await first(base);
      }
      // The meaning that appears in the line's translation, else the first
      const synonyms = definitions?.length ? peekSynonyms(definitions, wordLanguage) : [];
      const definition = definitions?.length ? pickDefinition(definitions, translation, synonyms) ?? definitions[0].text : undefined;
      const partOfSpeech = definition ? normalizePartOfSpeech([...definitions!, ...synonyms].find((d) => d.text === definition)?.partOfSpeech) : undefined;
      return { ipa: ipa ?? '', definition, partOfSpeech, language: wordLanguage, readAs, definitions: definitions?.length ? definitions : undefined, spelling };
    };
    const lookUp = async (word: string, languages: string[], translation: string | undefined, atStart: boolean): Promise<PreloadedWord> => {
      let firstFound: PreloadedWord | undefined;
      for (const fallbacks of [false, true]) {
        for (const wordLanguage of languages) {
          const found = await lookUpIn(word, wordLanguage, translation, atStart, fallbacks);
          firstFound ??= found;
          if (found.ipa || found.definition) return found;
        }
      }
      return firstFound ?? { ipa: '' };
    };
    // At most one draw of Learn every PRELOAD_FLUSH_MIN_MS while words come in: each draw is of the whole screen
    const flushSoon = (delay: number) => {
      if (!preloadFlushRef.current) preloadFlushRef.current = setTimeout(flush, Math.max(delay, PRELOAD_FLUSH_MIN_MS));
    };
    // Up to five words are looked up at once, in reading order, each starting a moment after the one before: a word's
    // spinner pops up as its lookup starts, and turns into its IPA when it's done
    const pump = () => {
      if (!preloadAliveRef.current || !preloadAllowedRef.current || !learnFocusedRef.current || preloadPumpTimerRef.current) return;
      if (preloadActiveRef.current >= PRELOAD_BATCH) return;
      // Lookups the user asked for (a tapped word, the quiz) go first: the next word waits while any are queued
      if (wiktionaryRequestsWaiting() > 0) {
        preloadPumpTimerRef.current = setTimeout(() => {
          preloadPumpTimerRef.current = null;
          pump();
        }, PRELOAD_STAGGER_MS * 2);
        return;
      }
      let job: { key: string; word: string; lines: number[]; translation?: string; atStart: boolean; languages: string[] } | undefined;
      while (!job && preloadQueueRef.current.length) {
        const next = preloadQueueRef.current.shift()!;
        if (!preloadRequestedRef.current.has(next.key)) job = next;
      }
      if (!job) return;
      const started = job;
      preloadRequestedRef.current.add(started.key);
      preloadActiveRef.current++;
      preloadPendingRef.current.add(started.key);
      started.lines.forEach((i) => preloadDirtyRef.current.add(i));
      flushSoon(20);
      lookUp(started.word, started.languages, started.translation, started.atStart).catch((): PreloadedWord => ({ ipa: '' })).then(({ ipa, definition, partOfSpeech, language, readAs, definitions, spelling }) => {
        // A failed or empty lookup is left empty, and not asked again this session
        setPreloadedWord(started.key, { ipa, definition, partOfSpeech, language, readAs, definitions, spelling });
        preloadPendingRef.current.delete(started.key);
        preloadActiveRef.current--;
        // The spinner goes even when there's no IPA
        started.lines.forEach((i) => preloadDirtyRef.current.add(i));
        if (ipa || definitions?.length) lines.forEach((l, i) => { if (!started.lines.includes(i) && l.original.includes(started.word)) preloadDirtyRef.current.add(i); });
        flushSoon(60);
        pump();
      });
      preloadPumpTimerRef.current = setTimeout(() => {
        preloadPumpTimerRef.current = null;
        pump();
      }, PRELOAD_STAGGER_MS);
    };
    pump();
    // Unsaved words, ignored words and settings are read when the lines come into view or any of them changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songShown, learnFocusCount, preloadCacheLoaded, visibleRange, lines, showIpa, showMeaning, preloadSongLanguage, ignoredWords, words, quietKnownWords, isListedWord, song?.lineLanguages, wordLanguagesOf, nativeLanguages, learnFrom, titleAsLyrics]);

  // A saved word tapped without any IPA, e.g. saved before IPA was fetched, gets it from Wiktionary
  // (including IPA put together from its etymology or inflected form). Only an empty IPA is filled
  const selectedWordEntry0 = selectedWord ? findSelectedEntry(selectedWord) ?? null : null;
  useAutoBaseForm(selectedWordEntry0);
  const savedNeedsIpa = !!selectedWordEntry0 && !selectedWordEntry0.pronunciation?.trim() &&
    !selectedWordEntry0.contexts?.some((c) => c.ipa?.trim());
  const savedNeedsIpaId = savedNeedsIpa ? selectedWordEntry0!.id : null;
  useEffect(() => {
    if (!savedNeedsIpaId || !selectedWord || !songLanguage) return;
    let cancelled = false;
    const entry = useStore.getState().words.find((w) => w.id === savedNeedsIpaId);
    if (!entry) return;
    const lookupLanguage = entry.language || songLanguage;
    // The tapped word shows the loading indicator above it while its IPA is fetched, like a new word
    const loadingKey = loadingWordKey(selectedWord, selectedLineIndex, selectedOccurrence);
    setLoadingWords((keys) => new Set(keys).add(loadingKey));
    const doneLoading = () => setLoadingWords((keys) => {
      if (!keys.has(loadingKey)) return keys;
      const next = new Set(keys);
      next.delete(loadingKey);
      return next;
    });
    (async () => {
      const first = async (word: string) => (await getWiktionaryPronunciation(word, lookupLanguage))?.ipa.find(Boolean);
      let ipa = await first(entry.word);
      // A German word with its ending dropped, e.g. kauf' for kaufe or kaufen, or find for finde
      if (!ipa) {
        for (const candidate of await fullFormsFor(entry.word, lookupLanguage)) {
          const full = await first(candidate);
          const elided = full ? (isGermanLanguage([lookupLanguage]) ? clippedFormIpa(entry.word, full) : full) : undefined;
          if (elided) { ipa = elided; break; }
        }
      }
      if (!ipa && entry.word !== entry.word.toLowerCase()) ipa = await first(entry.word.toLowerCase());
      // A word with no meaning either that the song's other language has, e.g. a French word saved as German in
      // a German and French song, is moved to that language with its IPA
      let movedTo: string | undefined;
      const hasMeaning = !!entry.definitions?.length || !!entry.contexts?.some((c) => c.definition?.trim());
      if (!ipa && !hasMeaning) {
        for (const other of activeLanguages ?? []) {
          if (cancelled) return;
          if (isSameLanguage(other, lookupLanguage)) continue;
          const found = (await getWiktionaryPronunciation(entry.word, other))?.ipa.find(Boolean);
          if (found) { ipa = found; movedTo = other; break; }
        }
      }
      if (cancelled || !ipa) return;
      // Re-read the word: it may have gained an IPA or changed while Wiktionary answered
      const latest = useStore.getState().words.find((w) => w.id === savedNeedsIpaId);
      if (!latest || latest.pronunciation?.trim() || latest.contexts?.some((c) => c.ipa?.trim())) return;
      await useStore.getState().updateWordEntry(latest.id, movedTo ? { pronunciation: ipa, language: movedTo } : { pronunciation: ipa });
    })().catch(() => {}).finally(doneLoading);
    return () => {
      cancelled = true;
      doneLoading();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedNeedsIpaId, selectedWord, selectedLineIndex, selectedOccurrence, songLanguage]);

  // A phrase whose words sit apart, saved from Look Up with them together, e.g. "hört auf" for hört … auf,
  // takes it as a form, so the line shows it saved, also when it was saved apart before (komm … vor, LYR-79)
  useEffect(() => {
    if (!selectedWord || !isSplitPhrase(selectedWord) || !songLanguage) return;
    const together = findSavedWord(words, splitPhraseParts(selectedWord).join(' '), songLanguage);
    if (together && !hasSpelling(together, selectedWord)) void useStore.getState().updateWordEntry(together.id, { forms: [...(together.forms ?? []), selectedWord] });
  }, [words, selectedWord, songLanguage]);

  // Quiz mode is offered once every word in the song is saved (or ignored)
  // Lines whose words are all ignored have nothing to quiz
  const quizLines = useMemo(() => {
    return contentLines.filter((i) => {
      const text = lines[i]?.original ?? '';
      const found = lineWordsAt(text, () => false);
      // Each word of a mixed line is ignored in its own language (LYR-13)
      return !ignoredLineSet.has(lineIgnoreKey(text)) && (!found.length || !found.every((w) => {
        const languages = wordLanguagesOf(text, w.text);
        return isIgnoredWord(w.text, languages?.[0] || 'unknown', { languages, line: text });
      }));
    });
  }, [contentLines, lines, isIgnoredWord, ignoredLineSet, wordLanguagesOf]);

  // Hooks below stay above the no-song return, so deleting the open song doesn't change their count
  // The song's saved words by level (the ones in its lyrics and the ones saved from it), for the level bar
  const songLevelCounts = useMemo(() => {
    const counts: Partial<Record<MasteryLevel, number>> = {};
    if (!song) return counts;
    const findSaved = ctxFor(song.originalLanguages).findSavedEntry;
    const found = new Map<string, WordEntry>();
    // Words on the known list count as Known
    const listed = new Set<string>();
    const language = song.originalLanguages?.[0] || 'unknown';
    countKnownWords(lyricsToLearn(song), (word) => {
      const entry = findSaved(word);
      if (entry) found.set(entry.id, entry);
      else if (isListedWord(word, language)) listed.add(word.toLowerCase());
      return !!entry;
    }, song.originalLanguages);
    for (const entry of words) if (entry.contexts?.some((c) => c.songId === song.id)) found.set(entry.id, entry);
    for (const entry of found.values()) {
      const level = entry.masteryLevel ?? 'Seen';
      counts[level] = (counts[level] ?? 0) + 1;
    }
    if (listed.size) counts.Known = (counts.Known ?? 0) + listed.size;
    return counts;
  }, [song, ctxFor, words, isListedWord]);
  // A song just opened offers its due words first (LYR-370), while only its lyrics show
  const warmUp = useWarmUp(
    song && `song:${song.id}`,
    learnFocused && !inQuiz && !writing && !hostedReview && !lyricQuiz && !isLoadingSong && selectedWord === null && !dictation && sayLineIndex === null && !settingsOpen && !searchOpen && !markMode && foundLine === null && !focus,
    () => {
      const { words: all, excludedLanguages: excluded } = useStore.getState();
      return song ? songDueWords(song.id, all).filter((w) => !isLanguageExcluded(excluded, w.language)) : [];
    }
  );
  const startWarmUp = () => {
    warmUp.dismiss();
    if (!song) return;
    const songId = song.id;
    const { words: all, songs: allSongs } = useStore.getState();
    const items = buildSongReview(songId, all, allSongs, WARM_UP_SIZE);
    // Its quizzes can bring other songs up, so this one is opened again after
    if (items.length) startReview({ dueItems: items, startSize: items.length, source: 'songs', onDone: () => openSong(songId) });
  };
  const [actionBarCollapsed, setActionBarCollapsed] = usePersistedState('@lyricsionary_learn_actionbar_collapsed', false, (v): v is boolean => typeof v === 'boolean');
  const [spotifyBarHidden, setSpotifyBarHidden] = usePersistedState('@lyricsionary_spotify_bar_hidden', false, (v): v is boolean => typeof v === 'boolean');
  const [wideHeaderHeight, setWideHeaderHeight] = useState(0);
  // One level past the folded flags and word count: the header puts its buttons beside the names
  const [headerCompact, setHeaderCompact] = usePersistedState('@lyricsionary_learn_header_compact', false, (v): v is boolean => typeof v === 'boolean');
  const revealMore = () => {
    if (headerCompact) setHeaderCompact(false);
    else if (actionBarCollapsed) setActionBarCollapsed(false);
    else if (spotifyBarHidden) setSpotifyBarHidden(false);
  };
  const [headerButtonsSize, setHeaderButtonsSize] = useState<{ width: number; height: number } | null>(null);
  // The switch's row and the switch, to tell whether the buttons fit beside it (LYR-383)
  const [switchRowWidth, setSwitchRowWidth] = useState(0);
  const [modeSwitchWidth, setModeSwitchWidth] = useState(0);
  const collapseMore = () => {
    if (!actionBarCollapsed) setActionBarCollapsed(true);
    else setHeaderCompact(true);
  };
  const headerSwipe = useSwipe(collapseMore, revealMore);

  const excludedLanguages = useStore((s) => s.excludedLanguages);
  // Counted only where the "Review all due words" strip can show: a song's own review, or the line-by-line quiz
  const lineQuizShown = inQuiz && !hostedReview && !!quizMode;
  const countAllDue = hostedReview?.scope === 'song' || lineQuizShown;
  const allDueCount = useMemo(
    () => (countAllDue ? dueWords(words, Date.now(), words).filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language)).length : 0),
    [countAllDue, words, excludedLanguages]
  );
  // Every due word, not just the opened song's (what the Words screen's review does). Only each language's
  // due count is worked out, after a frame that says the review is being prepared; the picker builds the
  // quizzes of the words picked. It used to build 60 on the tap, with nothing on screen, then every other
  // due word's behind them (1,308 for a review of 20) (LYR-290)
  const [preparingReview, setPreparingReview] = useState(false);
  const reviewAllDue = (source?: TextSource) => {
    if (preparingReview) return;
    setPreparingReview(true);
    void afterPaint(() => startDueReview(source)).finally(() => setPreparingReview(false));
  };
  const allDueStrip = (
    <TouchableOpacity style={styles.reviewStrip} onPress={() => reviewAllDue('all')} accessibilityRole="button" accessibilityLabel={`Review all ${allDueCount} due words`}>
      <Ionicons name="flash-outline" size={16} color={Colors.primaryLight} />
      <Text style={styles.reviewStripText} numberOfLines={1}>
        <Text style={[styles.reviewStripText, styles.reviewStripStrong]}>Review all {allDueCount} due words</Text>
        {' · not just this song'}
      </Text>
      {preparingReview ? <ActivityIndicator size="small" color={Colors.textSecondary} /> : <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />}
    </TouchableOpacity>
  );

  // No song open: the Song | Quiz | Write switch still shows, Song off, with every due word for Quiz
  // Counted while Learn shows, after it has drawn (null until then), and kept for Quiz's tap (LYR-290)
  const [noSongDue, setNoSongDue] = useState<number | null>(null);
  // The alphabet course's due letters are Review's too (LYR-611)
  const letters = useLetters();
  const [showsRussian] = useShowsLetters(RUSSIAN, letters);
  const [showsKorean] = useShowsLetters(KOREAN, letters);
  const showsLetters = showsRussian || showsKorean;
  useEffect(() => {
    if (song || !learnFocused) return;
    let live = true;
    void afterPaint(() => {
      if (!live) return;
      const state = useStore.getState();
      const fresh = typedInWords(state.words);
      const lettersDue = [...(showsRussian ? [RUSSIAN] : []), ...(showsKorean ? [KOREAN] : [])].reduce(
        (sum, alphabet) => sum + dueLetters(letters, Date.now(), { alphabet, ear: hasAlphabetVoice(alphabet), fresh }).length,
        0
      );
      setNoSongDue(dueTotal(dueReviewSetup(state, (l) => isLanguageExcluded(state.excludedLanguages, l))) + lettersDue);
    });
    return () => {
      live = false;
    };
  }, [!!song, learnFocused, words, excludedLanguages, letters, showsRussian, showsKorean]);
  const [noSongIdle, setNoSongIdle] = useState(false);
  useEffect(() => {
    setNoSongIdle(false);
    if (song) return;
    // A song or review about to open shows instead of a flash of this
    const timer = setTimeout(() => setNoSongIdle(true), 600);
    return () => clearTimeout(timer);
  }, [!!song]);

  // Covers Learn while the app starts (LYR-158), on every layout below
  const launchCover = launchCoverShown ? (
    <View style={styles.launchOverlay} pointerEvents={launchPhase.kind === 'ready' ? 'none' : 'auto'}>
      <LaunchLoading phase={launchPhase} />
    </View>
  ) : null;

  const closeReview = () => {
    endReview();
    setMode('song');
    // With a book or snippet opened last, the review's song doesn't stay on screen (LYR-494)
    const last = currentLastText();
    if (!last || last.kind === 'song') return;
    reviewDrivenSong.current = song?.id;
    navigation.navigate('Read', { bookId: readerId(last) });
  };

  const showSwitch = !lyricQuiz && (contentLines.length > 0 || !!hostedReview);
  // iPhone and Android: the lyrics run behind the header's glass or solid bar (LYR-566). The rows under the glass stay while something in
  // the header is in use and with a single line shown. A video is one of the rows, so it scrolls up with them (LYR-670)
  const glass = useGlassHeader('learn', {
    on: !!song && !isWide && showSwitch && !offer && !inQuiz && !writing && !(hostedReview && placeholderSong === song.id && !reviewStatus?.item),
    pinned: searchOpen || markMode || settingsOpen || (lineByLine !== null && heldLine === null),
    resetKey: song?.id,
  });
  const glassOn = !!glass?.on;

  if (!song) {
    // A review needs no song open; the Song | Quiz | Write switch stays on top, Song off
    if (hostedReview) {
      const reviewSwitch = (
        <ReviewSwitches source={writing ? undefined : reviewSourceOf(hostedReview)} started={isReviewStarted(reviewStatus, !!(hostedReview.resume || hostedReview.startSize))}>
          <LearnModeSwitch
            mode={writing ? 'write' : 'quiz'}
            disabledModes={['song']}
            quizBadge={reviewBadgePosition(reviewStatus)}
            quizTotal={reviewStatus && !reviewStatus.finished && reviewStatus.total > 0 ? reviewStatus.total : undefined}
            onModeChange={(next) => setWriting(next === 'write')}
          />
        </ReviewSwitches>
      );
      if (writing) {
        return (
          <ScreenWrapper noPadding>
            <WriteMode modeSwitch={reviewSwitch} lookupPanel={<WordLookupScreen embedded />} />
            {launchCover}
        </ScreenWrapper>
        );
      }
      return (
        <ScreenWrapper noPadding>
          <HostedReviewPane review={hostedReview} modeSwitch={reviewSwitch} onStatus={onReviewStatus} onClose={closeReview} isWide={isWide} lookupPanel={lookupParams ? <WordLookupScreen embedded /> : undefined} />
          {launchCover}
        </ScreenWrapper>
      );
    }
    const noSongSwitch = (
      <LearnModeSwitch
        mode={writing ? 'write' : preparingReview ? 'quiz' : 'song'}
        // The alphabet's lessons start from Review, with nothing due too
        disabledModes={noSongDue === 0 && !showsLetters ? ['song', 'quiz'] : ['song']}
        noSongOpen
        
        onModeChange={(next) => {
          if (next === 'write') setWriting(true);
          else if (next === 'quiz') {
            setWriting(false);
            reviewAllDue();
          }
        }}
      />
    );
    if (writing) {
      return (
        <ScreenWrapper noPadding>
          <WriteMode modeSwitch={noSongSwitch} lookupPanel={<WordLookupScreen embedded />} />
          {launchCover}
        </ScreenWrapper>
      );
    }
    // Followed to a track that isn't saved, with no song open yet
    if (offer && !preparingReview) {
      return (
        <ScreenWrapper noPadding>
          <FollowOfferHeader offer={offer} modeSwitch={noSongSwitch} followLabel={followLabel(musicSource)} onStopFollowing={() => setFollowSet(false)} />
          <GetLyricsButton onPress={getOfferedLyrics} />
          {launchCover}
        </ScreenWrapper>
      );
    }
    // Quiz tapped: shows at once while the due words are counted (LYR-290)
    if (preparingReview) {
      return (
        <ScreenWrapper noPadding>
          <ReviewHeader>{noSongSwitch}</ReviewHeader>
          <ReviewPreparing />
          {launchCover}
        </ScreenWrapper>
      );
    }
    return (
      <ScreenWrapper noPadding>
        <ReviewHeader>{noSongSwitch}</ReviewHeader>
        {/* With songs saved, a song or a review may be about to open: the message waits a moment rather than flash */}
        {!noSongIdle ? null : songs.length ? (
          <EmptyState
            icon="musical-notes-outline"
            title="No song open"
            message={noSongDue ? `Open a song from Songs, review ${noSongDue} due in Quiz, or practice writing in Write.` : 'Open a song from Songs, or practice writing in Write.'}
            actionLabel="Go to Songs"
            onAction={() => navigation.navigate('Songs')}
          />
        ) : (
          <EmptyState
            icon="musical-notes-outline"
            title="No lyrics to display"
            message="Add a song in Editor to start practicing and looking up words, or practice writing in Write."
            actionLabel="Go to Editor"
            onAction={() => navigation.navigate('Editor')}
          />
        )}
        {launchCover}
        </ScreenWrapper>
    );
  }

  /* ─── Word panel ──────────────────────────────────────── */
  const selectedWordEntry = selectedWord
    ? findSelectedEntry(selectedWord) ?? null
    : null;

  // Definitions of the selected word to look for in its line's translation
  const definitionsOf = (entry: WordEntry, line: string, occurrence?: number): string[] =>
    withWordForms(withSynonymsOf(
      meaningsToMark(
        [
          // The meaning shown above the word, e.g. "too" when auch is saved as "even"
          selectedLineIndex !== null ? fittingMeaning(entry, findWordContext(entry, line, occurrence) ?? null, selectedLineIndex) : null,
          findWordContext(entry, line, occurrence)?.definition,
        ],
        (entry.definitions ?? []).map((d) => d.text),
      ),
      entry.language,
    ));

  // A split compound highlights its parts' definitions together, e.g. Liebesbrief -> "love letter"
  const selectedCompoundEntries = !selectedWordEntry && selectedWord && isGermanSong &&
    !isIgnoredWord(selectedWord, activeLanguages?.[0] || 'unknown', { languages: activeLanguages, line: selectedLine })
    ? getCompoundParts(selectedWord, compoundSplits, knownGermanWords)
        ?.map((part) => findWordEntry(part.lemma))
        .filter((entry): entry is WordEntry => !!entry)
    : undefined;

  const selectedDefinitions = selectedLine === null || guess.pending
    ? []
    : selectedWordEntry
      ? [definitionsOf(selectedWordEntry, selectedLine, selectedOccurrence)]
      : (selectedCompoundEntries ?? []).map((entry) => definitionsOf(entry, selectedLine));

  // Where the selected word's meaning was picked in the translation (not saved before: highlights the first match)
  const pickedContext = selectedLine !== null && selectedWordEntry ? findWordContext(selectedWordEntry, selectedLine, selectedOccurrence) : null;
  const selectedPick = !guess.pending && pickedContext?.definition && (pickedContext.definitionAt !== undefined || pickedContext.highlight)
    ? { definition: pickedContext.definition, definitionAt: pickedContext.definitionAt, highlight: pickedContext.highlight }
    : undefined;

  // The meaning asked about: the definition saved for this line, otherwise any saved definition
  const quizSense = (entry: WordEntry): { answer: string; partOfSpeech?: PartOfSpeech } | null => {
    const context = selectedLine !== null ? findWordContext(entry, selectedLine, selectedOccurrence) : null;
    if (context?.definition?.trim()) return { answer: context.definition.trim(), partOfSpeech: context.partOfSpeech };
    const other = entry.contexts?.find((c) => c.definition?.trim());
    if (other) return { answer: other.definition!.trim(), partOfSpeech: other.partOfSpeech };
    const legacy = entry.definitions?.find((d) => d.text.trim());
    return legacy ? { answer: legacy.text.trim() } : null;
  };

  const meaningQuiz = (entry: WordEntry) => {
    const sense = quizSense(entry);
    if (!sense) return null;
    // A German compound's parts aren't wrong meanings, e.g. Liebe in Liebesbrief
    const parts = isGermanSong ? getCompoundParts(entry.word, compoundSplits, knownGermanWords)?.map((p) => p.lemma) : undefined;
    return (
      <WordQuiz
        key={`meaning-${entry.id}-${selectedLineIndex}-${selectedOccurrence}`}
        entry={entry}
        kind="meaning"
        meaning={sense.answer}
        audio={false}
        prompt={<>What does <Text style={styles.quizWord}>{entry.word}</Text> mean here?</>}
        build={() => buildMeaningQuiz({ entry, ...sense, songId: song.id, excludeWords: parts }, useStore.getState().words)}
        hidden={quizCooling || quizGivenAway}
        alreadyAnswered={answeredMeanings.has(entry.word.toLowerCase())}
        onAnswered={() => {
          setAnsweredMeanings((prev) => new Set(prev).add(entry.word.toLowerCase()));
        }}
        onPendingChange={setMeaningQuizPending}
        onAnsweredChange={setMeaningQuizAnswered}
        showDue
        isWide={isWide}
      />
    );
  };

  const gapWordEntry = gapTarget && selectedWord && gapTarget.lineIndex === selectedLineIndex && gapTarget.occurrence === selectedOccurrence
    ? words.find((w) => w.id === gapTarget.entryId && w.word.toLowerCase() === selectedWord.toLowerCase())
    : undefined;

  const gapPanel = gapWordEntry && selectedLine !== null ? (() => {
    const sense = quizSense(gapWordEntry);
    // The word's line in another song it was saved from, if any
    const otherContext = gapWordEntry.contexts.find(
      (c) => c.songId && c.songId !== song.id && c.context && findWordSpots([c.context], selectedWord!, () => false).length > 0
    );
    const elsewhere = gapElsewhere && !!otherContext;
    const quizLine = elsewhere ? otherContext!.context : selectedLine;
    const quizOccurrence = elsewhere ? 1 : selectedOccurrence;
    // The line with this occurrence of the word blanked out, filled in with the word once answered
    const answered = answeredGaps.has(gapWordEntry.id);
    let seen = 0;
    const gapLine = quizLine.split(/(\s+)/).flatMap(splitHyphenSentence).map((token, i) => {
      if (removeSpecialChars(token).toLowerCase() !== selectedWord!.toLowerCase()) return token;
      seen++;
      if (seen !== quizOccurrence) return token;
      const { leading, core, trailing } = splitEdgePunctuation(token);
      return (
        <React.Fragment key={i}>
          {leading}
          {answered ? <Text style={styles.gapCardAnswer}>{core}</Text> : GAP}
          {trailing}
        </React.Fragment>
      );
    });
    const hint = (elsewhere ? contextTranslation(useStore.getState().songs.find((s) => s.id === otherContext!.songId), otherContext!.context, otherContext!.translation) : shownTranslationLine) || sense?.answer;
    return (
      <View style={[styles.wordCardContainer]}>
        <View style={[styles.gapCard, isWide && styles.gapCardWide]}>
          <View style={styles.gapCardHeader}>
            <Text style={styles.gapCardTitle}>{drillingLine ? 'Rebuild the line' : 'Fill in the gap'}</Text>
            <View style={styles.gapCardTools}>
              {otherContext && (
                <TouchableOpacity
                  onPress={() => setGapElsewhere(!elsewhere)}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={elsewhere ? 'Back to this song' : 'Try it in another song'}
                >
                  <Ionicons name={elsewhere ? 'musical-note' : 'musical-notes-outline'} size={20} color={elsewhere ? Colors.primaryLight : Colors.textSecondary} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => setDrillingLine(!drillingLine)}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={drillingLine ? 'Back to the gap' : 'Rebuild the whole line'}
              >
                <Ionicons name={drillingLine ? 'arrow-undo-outline' : 'shuffle-outline'} size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setGapTarget(null);
                  setSelectedWord(null);
                }}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Close gap"
              >
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
          {drillingLine ? (
            <LineDrill
              key={`drill-${selectedLineIndex}-${elsewhere}`}
              line={quizLine}
              hint={(elsewhere ? contextTranslation(useStore.getState().songs.find((s) => s.id === otherContext!.songId), otherContext!.context, otherContext!.translation) : shownTranslationLine) || undefined}
            />
          ) : (
            <>
              {elsewhere && <Text style={styles.gapCardSong}>From {otherContext!.songName ?? 'another song'}</Text>}
              <Text style={styles.gapCardLine}>{gapLine}</Text>
              {hint ? <Text style={styles.gapCardHint}>{hint}</Text> : null}
              <WordQuiz
                key={`lyric-${gapWordEntry.id}-${selectedLineIndex}-${selectedOccurrence}-${elsewhere}`}
                entry={gapWordEntry}
                kind="lyric"
                boostLine={quizLine}
                prompt="Which word goes in the gap?"
                build={() => buildLyricQuiz({
                  entry: gapWordEntry,
                  answer: gapWordEntry.word,
                  partOfSpeech: sense?.partOfSpeech,
                  songId: song.id,
                  afterElision: followsElision(quizLine, gapWordEntry.word),
                  // Words the line shows can't be what's missing from it
                  excludeWords: [...quizLine.split(/\s+/).map(removeSpecialChars), ...lineWords(quizLine)].filter(Boolean),
                }, useStore.getState().words)}
                onAnswered={() => setAnsweredGaps((prev) => new Set(prev).add(gapWordEntry.id))}
                showDue
                isWide={isWide}
              />
            </>
          )}
        </View>
      </View>
    );
  })() : null;

  const meaningGuess = guess.active && guessMeaningOf && selectedWordEntry ? (
    <MeaningGuess
      key={`${selectedWordEntry.id}-${selectedTap}`}
      entry={selectedWordEntry}
      sense={guessMeaningOf}
      songId={song.id}
      excludeWords={isGermanSong ? getCompoundParts(selectedWordEntry.word, compoundSplits, knownGermanWords)?.map((p) => p.lemma) : undefined}
      result={guess.result}
      onOpenEditor={isWide ? guess.openEditor : undefined}
      onSkip={isWide ? undefined : () => {
        // Nor does the card's own meaning quiz ask in its place
        setAnsweredMeanings((prev) => new Set(prev).add(selectedWordEntry.word.toLowerCase()));
        guess.skip();
        // Like the card's Look up (and Skip on wide screens)
        openWordDetails({
          word: selectedWordEntry.word,
          wordId: selectedWordEntry.id,
          songId: song.id,
          songName: song.songName,
          artistName: song.artistName,
          lyricsLine: selectedLine ?? undefined,
          translationLine: selectedTranslationLine,
          originalLanguages: activeLanguages,
          source: 'Learn',
          occurrence: selectedOccurrence,
        });
      }}
      ignoreLanguage={ignoreLanguage}
      // Nor asked by the card's own meaning quiz once its skills are set here
      onSetSkills={() => setAnsweredMeanings((prev) => new Set(prev).add(selectedWordEntry.word.toLowerCase()))}
      onAnswer={(points, given, other) => {
        // Not asked again by the meaning quiz on this word's next tap
        setAnsweredMeanings((prev) => new Set(prev).add(selectedWordEntry.word.toLowerCase()));
        guess.answer(points, given, other);
      }}
    />
  ) : undefined;

  // Wide layouts (web) have no word card: tapping a word opens Word Details on the right
  const wordCardPanel = isWide ? null : (
    selectedWord ? (
      <TappedWordCard
        word={selectedWord}
        entry={selectedWordEntry}
        song={song}
        lyricsLine={selectedLine ?? undefined}
        translationLine={selectedTranslationLine}
        originalLanguages={activeLanguages}
        occurrence={selectedOccurrence}
        ignoreLanguage={ignoreLanguage}
        onClose={closeWordCard}
        onRemoved={(item) => {
          setSelectedWord(null);
          setRemovedWord({ entry: item });
        }}
        onLowercased={(kept) => setSelectedWord(kept.word)}
        stepper={!isWide && wordSpots.length > 1 && selectedLineIndex !== TITLE_LINE ? (
          <WordSpotStepper count={wordSpots.length} index={wordSpotIndex} onStep={goToWordSpot} compact />
        ) : undefined}
        quiz={meaningGuess ?? (selectedWordEntry ? meaningQuiz(selectedWordEntry) : undefined)}
        quizPending={guess.active ? guess.pending : meaningQuizPending}
        quizAnswered={guess.active ? !guess.pending : meaningQuizAnswered}
        justSaved={!!selectedWordEntry && justSavedWord?.toLowerCase() === selectedWordEntry.word.toLowerCase()}
        loading={fetchingWord === selectedWord}
      />
    ) : null);
  const dictationPanel = dictation && lines[dictation.lineIndex] ? (
    <Dictation
      key={dictation.lineIndex}
      line={lines[dictation.lineIndex].original}
      language={song.originalLanguages?.[0] ?? ''}
      onPlay={() => void spotify.playLine(dictation.lineIndex)}
      onChecked={(checked) => setDictation({ lineIndex: dictation.lineIndex, checked })}
      onClose={() => setDictation(null)}
    />
  ) : null;

  const findEntryIn = (text: string) => (word: string) => ctxFor(wordLanguagesOf(text, word)).findSavedEntry(word);
  const sayLineText = sayLineIndex !== null ? lines[sayLineIndex]?.original : undefined;
  const sayLinePanel = sayLineIndex !== null && sayLineText?.trim() ? (
    <SayLine
      key={sayLineIndex}
      line={sayLineText}
      language={lineLanguagesOf(sayLineText)?.[0] ?? song?.originalLanguages?.[0] ?? ''}
      findEntry={findEntryIn(sayLineText)}
      onPlay={musicOn && spotify.timings === 'ready' ? () => void spotify.playLine(sayLineIndex) : undefined}
      onSaid={(ids) => void recordLineAnswer(SAY_LINE_TYPE, ids.map((id) => ({ id, correct: true })), sayLineText)}
      onClose={() => setSayLineIndex(null)}
      takeStart={() => {
        const start = sayLinePressed.current;
        sayLinePressed.current = false;
        return start;
      }}
    />
  ) : null;

  const lookupDirectly = opensLookupDirectly(isWide, inQuiz, !!(dictationPanel || sayLinePanel || gapPanel));
  // Learn returns early with no song, so this effect lives in a component of its own (OpenLookupDirectly):
  // a hook here would change the hook count when a song opens (React error #310)
  const openLookupDirectly = () => {
    if (!selectedWord) return;
    useEmbeddedLookup.getState().open({
      // A phrase whose words sit apart is looked up with them together, e.g. "hört auf" for hört … auf
      word: isSplitPhrase(selectedWord) ? splitPhraseParts(selectedWord).join(' ') : selectedWord,
      wordId: selectedWordEntry?.id,
      songId: song.id,
      songName: song.songName,
      artistName: song.artistName,
      lyricsLine: selectedLine ?? undefined,
      translationLine: selectedTranslationLine,
      originalLanguages: activeLanguages,
      source: 'Learn',
      occurrence: selectedOccurrence,
    });
  };

  // A German verb's particle at the end of its clause, to select the two as one, e.g. auf for hört in
  // "Wann hört all dieser Schmerz auf?" -> hört … auf (aufhören)
  const separableVerb = (() => {
    if (!isGermanSong || !selectedWord || /\s/.test(selectedWord) || selectedLine === null || selectedLineIndex === null) return null;
    const tokens = splitLyricTokens(selectedLine);
    const lower = selectedWord.toLowerCase();
    let seen = 0;
    const at = tokens.findIndex((token) => cleanLyricWord(token).toLowerCase() === lower && ++seen === selectedOccurrence);
    const verb = at < 0 ? null : germanSeparableVerb(tokens, at);
    if (!verb) return null;
    const line = selectedLine;
    const lineIndex = selectedLineIndex;
    const start = tokens.slice(0, at).join('').length;
    return {
      phrase: verb.phrase,
      onSelect: () => {
        // The word this tap just saved goes, as it means something else here, e.g. hört (hears)
        const autoSaved = autoSavedWordRef.current;
        autoSavedWordRef.current = null;
        if (autoSaved && autoSaved.toLowerCase() === lower) {
          const entry = findSavedEntry(autoSaved);
          if (entry && entry.contexts.length <= 1) void deleteWord(entry.id);
        }
        setDragSelection(null);
        setSelectedWord(verb.phrase);
        setSelectedLine(line);
        setSelectedLineIndex(lineIndex);
        setSelectedOccurrence(phraseOccurrenceAt(line, verb.phrase, start));
      },
    };
  })();

  // The words of a phrase dragged across, while it's selected, to leave some out
  const phraseTrim = dragSelection && dragSelection.lineIndex === selectedLineIndex && isSelectedPhrase(dragSelection, selectedWord) ? {
    words: dragSelection.words,
    dropped: dragSelection.dropped,
    onToggle: toggleDragged,
  } : undefined;
  const splitPhraseHint = separableVerb || phraseTrim
    ? <SplitPhraseHint suggestion={separableVerb ?? undefined} trim={phraseTrim} />
    : null;

  const wordPanel = inQuiz ? null : dictationPanel ?? sayLinePanel ?? gapPanel ?? (wordCardPanel && (wordSpots.length > 1 || selectedWordEntry || selectedLine?.trim()) ? (
    <View>
      {isWide ? (
        <>
          {wordSpots.length > 1 && (
            <WordSpotStepper
              count={wordSpots.length}
              index={wordSpotIndex}
              onStep={goToWordSpot}
            />
          )}
        </>
      ) : wordSpots.length > 1 && !selectedWordEntry && (
        // In the sheet, the song's other lines with a word not saved yet
        <View style={styles.sheetTopRow}>
          <WordSpotStepper
            count={wordSpots.length}
            index={wordSpotIndex}
            onStep={goToWordSpot}
            compact
          />
        </View>
      )}
      {splitPhraseHint}
      {wordCardPanel}
    </View>
  ) : wordCardPanel);

  // A quiz on each line in turn, starting where Learn was: the tapped word's line, the line shown 1 by 1, or the found line
  const startLineQuiz = () => {
    const start = [selectedLineIndex, lineByLine, foundLine].find((i) => i !== null && quizLines.includes(i));
    setQuizMode({ startLine: start ?? quizLines[0] ?? contentLines[0] });
  };
  const showQuiz = () => {
    if (inQuiz) return;
    setSelectedWord(null);
    setDictation(null);
    setSayLineIndex(null);
    autoLineByLine.current = false;
    setLineByLine(null);
    setMode('quiz');
    if (hostedReview) {
      if (hostedReview.behind) updateReview(hostedReview.key, () => ({ behind: false }));
      // Back to the quizzed word's song, if another was opened meanwhile
      const songId = reviewStatus?.item ? reviewItemSongId(reviewStatus.item) : undefined;
      if (songId && songId !== song.id && songs.some((s) => s.id === songId)) {
        reviewDrivenSong.current = songId;
        navigation.setParams({ songId, focus: undefined, fillIn: false, byReview: true } as any);
      }
      return;
    }
    if (quizMode) return;
    // The song's due words first, then line by line
    const items = buildSongReview(song.id, words, songs);
    if (items.length) startReview({ dueItems: items, scope: 'song' });
    else startLineQuiz();
  };
  const showSong = () => {
    if (!inQuiz || songLocked) return;
    setMode('song');
    // Mid-review, the song opens at the quizzed line
    const line = reviewStatus?.item?.line?.trim();
    const at = line ? lines.findIndex((l) => l.original.trim() === line) : -1;
    if (at >= 0) {
      setFoundLine(at);
      setScrollToLine({ index: at, key: Date.now() });
    }
  };
  const reviewToLineQuiz = () => {
    endReview();
    setQuizLockedSong(null);
    startLineQuiz();
  };
  // The review's language and count picker (or, with no song selected, the wait for its first quiz) shows no header
  // The language and count picker also shows no names, whichever song is open behind it
  const reviewPicking = !reviewStatus || (reviewStatus.label === 'Review' && !reviewStatus.counting);
  const namesHidden = !!hostedReview && (placeholderSong === song?.id ? !reviewStatus?.item : inQuiz && reviewPicking);
  // Lyrics Display Settings' Title as lyrics: the header's title in level colors with meanings and IPA, its
  // words tappable like a lyric line's. Not in Quiz or Write, where a tap has no word card
  const titleLine = titleAsLyrics && !inQuiz && !writing && !namesHidden ? (() => {
    const text = song.songName;
    const lineLanguages = lineLanguagesOf(text);
    return renderLyricLine({
      text,
      lineIndex: TITLE_LINE,
      lineLanguages,
      wordLanguagesOf: (line, word) => wordLanguagesOf(line, word),
      ctx: ctxFor(lineLanguages),
      lookups: drawnLookupsFor(lineLanguages, text),
      findWordContext,
      fittingMeaning: (entry, ctx) => fittingMeaning(entry, ctx, TITLE_LINE),
      // The words sit as close as in a plain title, with no gap beside their meanings or wide spacing
      settings: { fontSize: TITLE_FONT_SIZE, showIpa, showIpaBrackets, showEmoji, showMeaning, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing: false, annotationGap: 0, framePadding },
      bold: true,
      flagsOn: false,
      selectedWord,
      selectedLineIndex,
      selectedOccurrence,
      hideMeaningOf: guessHidden,
      under: lyricLevels,
      picks,
      onWordPress: (word, occurrence, single) => handleWordPress(word, text, TITLE_LINE, occurrence, single),
      isLoadingWord: (word, occurrence) => loadingWords.has(loadingWordKey(word, TITLE_LINE, occurrence)),
      isPreloadPending: (language, word) => preloadPendingRef.current.has(preloadKey(language, word)),
    });
  })() : undefined;
  // The title in the languages whose translations show, blurred like a line's until tapped
  const titleSubtitle = !inQuiz && !writing && !namesHidden && shownTitleTranslations.length ? shownTitleTranslations.map((t) => {
    const blurred = !reverseLyrics && blurTranslations && !unblurredTranslations.has(`${TITLE_LINE}-${t.index}`);
    return (
      <Pressable key={t.key} onPress={() => handleTranslationPress(TITLE_LINE, t.index)} disabled={!blurTranslations || reverseLyrics}>
        <Text style={[styles.headerTitleTranslation, blurred && styles.headerTitleBlurred]}>{t.text}</Text>
      </Pressable>
    );
  }) : undefined;
  // A line-by-line quiz is a review under way too
  const reviewStarted = hostedReview ? isReviewStarted(reviewStatus, !!(hostedReview.resume || hostedReview.startSize)) : !!quizMode;
  const reviewPosition = reviewBadgePosition(reviewStatus);
  const quizBadge = hostedReview ? reviewPosition : 0; // no due count outside a review (it was capped at 8, so it looked the same for every song)
  const quizTotal = hostedReview && reviewPosition > 0 ? reviewStatus?.total : undefined;

  // The song's due words, to review from the Spotify bar while it plays
  const lineStep = lineByLine !== null ? contentLines.indexOf(lineByLine) : -1;
  const stepLine = (delta: number) => {
    const next = contentLines[lineStep + delta];
    if (next === undefined) return;
    // Stepping keeps 1 by 1 on after the card closes
    autoLineByLine.current = false;
    setSelectedWord(null);
    setLineByLine(next);
  };
  // Swipe the chip row up to fold it away under the title, swipe the title down to bring it back
  // Swiping down brings back the nearest hidden bar: the chip row, then the music bar
  const markBar = <PickWordsBar picks={picks} getWords={pickedWords} onClose={exitMarkMode} onSet={setPicked} onIgnore={ignorePicked} />;
  // Song mode: the flags and word count sit under the singer, and the stepper shares their row, so there's no bar under the header
  const headerShowsInfo = !namesHidden && !inQuiz && !lyricQuiz && contentLines.length > 0;
  const lineStepper = lineByLine !== null && lineStep >= 0 ? { index: lineStep, count: contentLines.length, onStep: stepLine } : undefined;
  const editLine = lineByLine !== null && !lyricQuiz ? () => navigation.navigate('Editor', { songId: song.id, lineIndex: lineByLine, lineKey: Date.now() }) : undefined;
  // With the stepper the row is taller than the text: its margins give that back, so the text stays where it was
  const stepping = !!lineStepper && !actionBarCollapsed;
  const headerInfo = headerShowsInfo ? (
    <View style={stepping && styles.headerInfoStepping}>
      <FoldAway collapsed={actionBarCollapsed}>
        <View style={[styles.headerInfoRow, lineStepper ? styles.headerInfoRowStepping : styles.headerInfoRowPlain]}>
          <View style={styles.headerInfo}>
            {(song.originalLanguages ?? []).map((lang) => (
              <Text key={lang} style={styles.headerFlag}>
                {getFlagForLanguage(lang)}
              </Text>
            ))}
            {wordProgress && (
              <Text style={styles.headerWords}>
                {`${wordProgress.known}/${wordProgress.total} words`}
              </Text>
            )}
          </View>
          {lineStepper && <LineStepper lineStep={lineStepper} onEditLine={editLine} />}
        </View>
      </FoldAway>
    </View>
  ) : null;
  const actionBar = headerShowsInfo ? null : (
    <FoldAway collapsed={actionBarCollapsed} onSwipeUp={() => setActionBarCollapsed(true)} onSwipeDown={revealMore}>
    <LearnActionBar
      lineCount={lineCount}
      lineStep={lineStepper}
      onEditLine={editLine}
      onShowAllLyrics={lyricQuiz ? () => navigation.setParams({ fillIn: false }) : undefined}
      trickyLinesOnly={trickyLinesOnly}
      onToggleTrickyLines={lyricQuiz && (trickyLines.size > 0 || trickyLinesOnly) ? () => setTrickyLinesOnly(!trickyLinesOnly) : undefined}
    />
    </FoldAway>
  );
  // Stays at every collapse level: the song's words by level, with the words not saved yet left empty
  const levelBar = wordProgress && !namesHidden ? (
    <>
      <SongLevelBar counts={songLevelCounts} rest={wordProgress.newWords} full style={styles.levelBar} barStyle={styles.levelBarTrack} />
      <SongRating song={song} style={styles.songRating} />
    </>
  ) : null;

  // The song's video, kept out of a quiz unless Song mode plays it there
  const videoShown = musicSource === 'youtube' && !!song.youtube && !namesHidden && !writing && (!inQuiz || songModeSet);
  const videoNote = spotify.timings === 'none' ? 'No synced lyrics found for this song, so the lines can\'t follow the video.' : undefined;

  // The listening test (LYR-663), offered where there's something to listen to: the phone app, with lyrics
  const openListenTest = Platform.OS !== 'web' && originalLines.length > 0 ? () => setListenTestFor(song.id) : undefined;

  // iPhone: the lyrics run behind the glass tab bar, unless something sits at the screen's bottom (LYR-527)
  const underBar = barSpace > 0 && !inQuiz && !writing && !wordPanel && !settingsOpen && warmUp.due === null;

  const lyricsView = (
    <>
      {/* All in the rows over the text: under a glass header the lyrics reach up and would cover what's left out (LYR-633) */}
      <GlassRows glass={glass}>
      {Platform.OS !== 'web' && namesHidden && musicOn && (
        // No song selected: what's playing that isn't saved, as in Songs, with its lyrics to get
        <View style={styles.nowPlayingWrap}>
          <SpotifyNowPlaying
            onOpen={(opened) => {
              setPlaceholderSong(null);
              // Opens like a song from Songs: in Song mode, the review left running ended
              navigation.setParams({ songId: opened.id, focus: undefined, fillIn: false, openKey: Date.now() } as any);
            }}
            onFetch={(songName, artistName) => navigation.navigate('Editor', { autoFetchSong: { songName, artistName } })}
          />
        </View>
      )}
      {videoShown && !isWide && !offer && (
        <View style={styles.videoWrap}>
          <YouTubeVideo song={song} note={videoNote} onListenTest={openListenTest} />
        </View>
      )}
      {musicOn && !offer && !namesHidden && !inQuiz && showsSpotifyBar(spotify) && (
        <SpotifyBar
          hidden={spotifyBarHidden}
          onHiddenChange={setSpotifyBarHidden}
          sync={spotify}
          folded={videoShown && !isWide && selectedWord !== null}
          selectedLineIndex={selectedLineIndex}
          follow={followSpotify}
          onToggleFollow={() => setFollowSpotify(!followSpotify)}
          onDictation={inQuiz ? undefined : (lineIndex) => {
            setSelectedWord(null);
            useEmbeddedLookup.getState().close();
            setSayLineIndex(null);
            setDictation({ lineIndex, checked: false });
            void spotify.playLine(lineIndex);
          }}
          onSayLine={inQuiz ? undefined : openSayLine}
        >
          {videoShown && !isWide && (
            <View style={styles.timingRow}>
              <LyricsTiming song={song} />
            </View>
          )}
        </SpotifyBar>
      )}
      {hostedReview && !inQuiz && !stripDismissed && !!reviewStatus?.item && (
        <Animated.View exiting={SlideOutUp.duration(220)} style={styles.reviewStripWrap}>
        <ReviewCard
          place={reviewPlaceOf(reviewStatus)}
          goal={reviewStatus.goal}
          onBack={showQuiz}
          onHide={() => setStripDismissed(true)}
          style={styles.reviewCard}
        />
        </Animated.View>
      )}
      </GlassRows>
      {hostedReview && (
        // Kept while the song shows, so Quiz comes back to the quiz as it was
        <View style={inQuiz ? styles.quizPane : styles.hiddenPane} pointerEvents={inQuiz ? 'auto' : 'none'}>
        <QuizAwayContext.Provider value={!inQuiz}>
          {allDueStripShown({ reviewScope: hostedReview.scope, reviewRunning: true, lineQuiz: false, allDueCount }) && allDueStrip}
          <HostedReviewSession
            key={hostedReview.key}
            review={hostedReview}
            onClose={closeReview}
            onStatus={onReviewStatus}
            onLineByLine={quizLines.length ? reviewToLineQuiz : undefined}
            isWide={isWide}
          />
        </QuizAwayContext.Provider>
        </View>
      )}
      {offer ? <GetLyricsButton onPress={getOfferedLyrics} /> : inQuiz && hostedReview ? null : inQuiz && !quizMode ? (
        <View style={styles.quizEmpty}>
          <Ionicons name="school-outline" size={36} color={Colors.textMuted} />
          <Text style={styles.quizEmptyText}>Nothing to quiz in this song yet. Save some of its words first.</Text>
        </View>
      ) : inQuiz && quizMode ? (
        <>
        {/* The way out of the line-by-line quiz to the review of every due word (its language picker) */}
        {allDueStripShown({ reviewRunning: false, lineQuiz: true, allDueCount }) && allDueStrip}
        <LineQuizMode
          key={song.id}
          song={song}
          lines={lines}
          contentLines={quizLines.length ? quizLines : contentLines}
          startLine={quizMode.startLine}
          translationLanguages={localSelectedLanguages}
          finderFor={lineWordFinderOf}
          spotify={spotify}
          isWide={isWide}
        />
        </>
      ) : (
      <>
      <GlassPlace glass={glass} />
      <LearnLyricsView
        glass={glass}
        lines={lines}
        fontSize={fontSize}
        showTranslations={showTranslations}
        selectedLanguages={localSelectedLanguages}
        blurTranslations={blurTranslations}
        showLineFlags={showLineFlags}
        multilingualSong={isMultilingualSong(song)}
        unblurredTranslations={unblurredTranslations}
        renderPressableText={renderPressableText}
        lineVersions={lineVersions}
        onTranslationPress={handleTranslationPress}
        highlightLineIndex={selectedLineIndex}
        highlightDefinitions={selectedDefinitions}
        highlightOccurrence={selectedWordEntry ? selectedOccurrence : undefined}
        highlightPick={selectedPick}
        showSections={showSections}
        onVisibleRange={setVisibleRange}
        preloadedLines={preloadedLines}
        reverse={reverseLyrics && showTranslations && !lyricQuiz}
        revealedOriginals={revealedOriginals}
        onRevealOriginal={(lineIndex) => setRevealedOriginals((prev) => new Set(prev).add(lineIndex))}
        scrollToLine={scrollToLine}
        onHoldLine={setHeldLine}
        onCopyLine={copyLine}
        onSayLine={inQuiz ? undefined : openSayLine}
        onEditLine={(lineIndex) => navigation.navigate('Editor', { songId: song.id, lineIndex, lineKey: Date.now() })}
        onToggleIgnoreLine={(lineIndex) => toggleLineIgnored(lines[lineIndex].original)}
        isLineIgnored={(original) => isLineIgnored(song, original)}
        // The language list lives in the long-press sheet, which this opens
        onChangeLineLanguage={setHeldLine}
        onEditLineTranslation={(lineIndex) => {
          const languages = lines[lineIndex].translations.filter((t) => localSelectedLanguages.includes(t.language) && t.text.trim()).map((t) => t.language);
          // One translation opens in the Editor right away, several ask which in the sheet
          if (languages.length === 1) navigation.navigate('Editor', { songId: song.id, lineIndex, lineKey: Date.now(), translationLanguage: languages[0] });
          else setHeldLine(lineIndex);
        }}
        onPlayLine={musicOn && spotify.timings === 'ready' ? (lineIndex) => void spotify.playLine(lineIndex) : undefined}
        playingLineIndex={spotify.currentLine}
        // Held while a word or a line is in use, so it doesn't move away
        timeScroll={followSpotify && !inQuiz && !writing && selectedWord === null && !dictation && sayLineIndex === null && !searchOpen && !markMode ? spotify.songFractionAt : undefined}
        dictationLineIndex={dictation && !dictation.checked ? dictation.lineIndex : null}
        foundLineIndex={foundLine}
        onlyLines={shownLine !== null ? new Set([shownLine]) : trickyLinesOnly ? trickyLines : null}
        scrollKey={song.id}
        footer={shownLine === null && !trickyLinesOnly ? <SongSnippets song={song} /> : undefined}
        lineNotes={song.lineNotes}
        lineMenu={heldLine !== null ? { lineIndex: heldLine, ...lineMenuSize, onMaxHeight: setLineMenuMax } : null}
        bottomInset={heldLine !== null ? lineMenuSize.height : isWide ? 0 : underBar ? barSpace : sheetHeight}
      />
      </>
      )}
      {listenTestFor === song.id && (
        <ListenSyncTest song={song} lines={originalLines} language={songLanguage || 'en'} sync={spotify} onClose={() => setListenTestFor(null)} />
      )}
      {heldLine !== null && lines[heldLine] && (
        <LineActionSheet
          visible
          translationLanguages={lines[heldLine].translations
            .filter((t) => localSelectedLanguages.includes(t.language) && t.text.trim())
            .map((t) => t.language)}
          onClose={closeLineMenu}
          maxHeight={lineMenuMax}
          onSize={(height, screen) => setLineMenuSize({ height, screen })}
          onSay={inQuiz || isLineIgnored(song, lines[heldLine].original) ? undefined : () => openSayLine(heldLine)}
          sayPoints={linePoints(sayLineWords(lines[heldLine].original, findEntryIn(lines[heldLine].original), Date.now()))}
          onCopy={() => copyLine(heldLine)}
          onEditLine={() => navigation.navigate('Editor', { songId: song.id, lineIndex: heldLine, lineKey: Date.now() })}
          ignored={isLineIgnored(song, lines[heldLine].original)}
          onToggleIgnored={() => toggleLineIgnored(lines[heldLine].original)}
          onEditTranslation={(language) => navigation.navigate('Editor', { songId: song.id, lineIndex: heldLine, lineKey: Date.now(), translationLanguage: language })}
          language={lineLanguagesOf(lines[heldLine].original)?.[0] ?? ''}
          languageOverridden={!!song.lineLanguages?.[lineIgnoreKey(lines[heldLine].original)]}
          songLanguage={song.originalLanguages?.[0] ?? ''}
          songLanguages={song.originalLanguages}
          onPickLanguage={(language) => setLineLanguage(lines[heldLine].original, language)}
        />
      )}
      {copiedLine && (
        <View style={[styles.toastStack, underBar && { bottom: 50 + barSpace }]} pointerEvents="box-none">
          <Toast message="Copied the line" />
        </View>
      )}
    </>
  );

  const headerMove = LinearTransition.duration(250);
  // Song tab with no full controls bar: the icon of what plays songs opens Play / Queue, or brings back a bar swiped away. On YouTube, the button to
  // pick the song's video (the right panel has it once there's one, on wide screens)
  const musicMenu =
    !musicOn || namesHidden || inQuiz ? null
    : musicSource === 'youtube' ? (videoShown && isWide ? null : <PickVideoButton song={song} />)
    : showsSpotifyMenu(spotify, spotifyBarHidden) ? <SpotifyMenu sync={spotify} follow={followSpotify} onToggleFollow={() => setFollowSpotify(!followSpotify)} onShowControls={showsSpotifyBar(spotify) ? () => setSpotifyBarHidden(false) : undefined} onListenTest={openListenTest} /> : null;
  // With the compact header the names flow around the buttons, so the icon joins them
  const menuInButtons = headerCompact && !showSwitch;
  const toggleSettings = () => {
    if (settingsShown) {
      closeSettings();
      return;
    }
    // The phone's sheet takes the word card's place
    if (!isWide) {
      if (selectedWord !== null) closeWordCard();
      setDictation(null);
      setSayLineIndex(null);
    }
    setSettingsClosing(false);
    setSettingsOpen(true);
  };
  // Liquid Glass (LYR-566): these and the switch stay at the top, over the lyrics
  const glassActions: GlassAction[] = [
    { key: 'search', icon: 'search-outline', label: searchOpen ? 'Close search' : 'Search the lyrics', on: searchOpen, onPress: searchOpen ? closeSearch : () => setSearchOpen(true) },
    { key: 'pick', icon: 'checkmark-done-outline', label: markMode ? 'Stop picking words' : 'Pick words to set their score', on: markMode, onPress: markMode ? exitMarkMode : startMarkMode },
    { key: 'settings', icon: 'settings-outline', label: 'Lyrics display settings', on: settingsShown, onPress: toggleSettings },
  ];
  const headerButtons = (
    <View style={styles.headerRight}>
      {menuInButtons && musicMenu}
      {!inQuiz && (
      <TouchableOpacity
        {...shortcut(searchOpen ? 'Esc' : 'Find')}
        style={[styles.headerBtn, searchOpen && styles.headerBtnOn]}
        hitSlop={6}
        onPress={searchOpen ? closeSearch : () => setSearchOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={searchOpen ? 'Close search' : 'Search the lyrics'}
      >
        <Ionicons name="search-outline" size={16} color={searchOpen ? '#fff' : Colors.textSecondary} />
      </TouchableOpacity>
      )}
      {!inQuiz && !lyricQuiz && (
        <TouchableOpacity
          {...shortcut('P')}
          style={[styles.headerBtn, markMode && styles.headerBtnOn]}
          hitSlop={6}
          onPress={markMode ? exitMarkMode : startMarkMode}
          accessibilityRole="button"
          accessibilityLabel={markMode ? 'Stop picking words' : 'Pick words to set their score'}
        >
          <Ionicons name="checkmark-done-outline" size={16} color={markMode ? '#fff' : Colors.textSecondary} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        {...shortcut('O')}
        style={[styles.headerBtn, settingsShown && styles.headerBtnOn]}
        hitSlop={6}
        onPress={toggleSettings}
        accessibilityRole="button"
        accessibilityLabel="Lyrics display settings"
      >
        <Ionicons name="settings-outline" size={16} color={settingsShown ? '#fff' : Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
  const besideSwitch = headerButtonsBesideSwitch(isWide, showSwitch, inQuiz);
  // A narrow pane on a wide layout: the buttons would stack, so they become a ⋮ menu (LYR-383)
  const buttonsCollapsed = besideSwitch && headerButtonsCollapse(switchRowWidth, modeSwitchWidth, 3);
  const searchBesideSwitch = besideSwitch && !buttonsCollapsed;
  // Wide layouts: the search input sits in the toolbar row between the switch and the buttons; phones keep it above the lyrics
  const searchBar = (
    <FindBar
      inputRef={searchInputRef}
      style={searchBesideSwitch ? undefined : buttonsCollapsed ? styles.searchBarRow : styles.searchBar}
      value={searchText}
      onChangeText={setSearchText}
      placeholder="Search lyrics"
      position={searchPos}
      total={searchMatches.length}
      onStep={stepSearch}
      onClose={closeSearch}
    />
  );
  const changeMode = (next: LearnMode) => {
    if (next === 'write') {
      setSelectedWord(null);
      setWriting(true);
      return;
    }
    setWriting(false);
    if (next === 'quiz') showQuiz();
    else showSong();
  };

  // On wide layouts the header sits in the left pane, so the split line runs up to the top of the screen
  const learnHeader = (
    <>
      {/* No song selected when a review starts: only the switch until a quiz is asked (Song off when no song was picked) */}
      {namesHidden ? (
        <ReviewHeader>
          <ReviewSwitches source={hostedReview ? reviewSourceOf(hostedReview) : 'songs'} started={reviewStarted}>
            <LearnModeSwitch mode="quiz" disabledModes={placeholderSong === song.id || songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} />
          </ReviewSwitches>
        </ReviewHeader>
      ) : offer ? (
        <FollowOfferHeader
          offer={offer}
          modeSwitch={<LearnModeSwitch mode="song" disabledModes={songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} short={!isWide} />}
          followLabel={followLabel(musicSource)}
          onStopFollowing={() => setFollowSet(false)}
        />
      ) : (
      <View style={[styles.header, (headerCompact || inQuiz || showSwitch) && styles.headerCompactPad, headerShowsInfo && styles.headerInfoPad, glassOn && styles.headerGlass]} pointerEvents={glassOn ? 'box-none' : 'auto'} {...(glassOn ? {} : headerSwipe.panHandlers)}>
        <GlassRows glass={glass} first>
        <View style={glassOn && [styles.headerGlassRows, headerShowsInfo && styles.headerInfoPad]} {...(glassOn ? headerSwipe.panHandlers : {})}>
        {glassOn && <GlassGap />}
        {/* One tree for both levels, so the buttons slide between them: under the names beside the
            flags and word count, or (swiped up once more) at the top right with the names flowing around them */}
        <Animated.View style={styles.headerFlow} layout={headerMove}>
          {showSwitch && !glassOn && (
            <Animated.View
              style={[styles.headerSwitch, besideSwitch && styles.headerSwitchRow]}
              layout={headerMove}
              onLayout={(e) => setSwitchRowWidth(e.nativeEvent.layout.width)}
            >
              {/* Short on narrow screens while the search, check and settings buttons sit beside it (hidden in Quiz); wide layouts (web) have the room, so it stays expanded */}
              <View onLayout={(e) => setModeSwitchWidth(e.nativeEvent.layout.width)}>
                <LearnModeSwitch mode={inQuiz ? 'quiz' : 'song'} disabledModes={songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} short={!inQuiz && !isWide} />
              </View>
              {searchBesideSwitch && searchOpen && (
                <Animated.View style={styles.searchBarInline} entering={FadeInRight.duration(220)} exiting={FadeOutRight.duration(160)}>
                  {searchBar}
                </Animated.View>
              )}
              {/* Wide layouts: the buttons sit right next to the switch */}
              {searchBesideSwitch && headerButtons}
              {buttonsCollapsed && (
                <HeaderMenu
                  items={[
                    { label: 'Search lyrics', shortcut: 'Find', icon: 'search-outline', on: searchOpen, onPress: searchOpen ? closeSearch : () => {
                      setSearchOpen(true);
                      // The closing menu hands focus back to the ⋮ button, after the field has taken it
                      setTimeout(() => searchInputRef.current?.focus(), 400);
                    } },
                    { label: 'Pick multiple words', shortcut: 'P', icon: 'checkmark-done-outline', on: markMode, onPress: markMode ? exitMarkMode : startMarkMode },
                    { label: 'Display settings', shortcut: 'O', icon: 'settings-outline', on: settingsShown, onPress: toggleSettings },
                  ]}
                />
              )}
            </Animated.View>
          )}
          {/* With the ⋮ menu the search gets its own row, so it isn't squeezed */}
          <Collapse open={buttonsCollapsed && searchOpen} style={styles.searchRow}>{searchBar}</Collapse>
          {showSwitch && inQuiz && (
            <Collapse open={!reviewStarted} style={styles.headerSource}>
              <View style={styles.headerSourceInner}>
                <ReviewSourceSwitch current={hostedReview ? reviewSourceOf(hostedReview) : 'songs'} />
              </View>
            </Collapse>
          )}
          <Animated.View style={styles.headerNamesFull} layout={headerMove}>
            {headerCompact && !inQuiz && !showSwitch && headerButtonsSize && !titleLine && !titleSubtitle ? (
              // The names flow around the buttons: beside them first, then under them at the whole width
              <WrapAroundNames
                songName={song.songName}
                artistName={song.artistName}
                clear={{ width: headerButtonsSize.width + 12, height: headerButtonsSize.height }}
                titleStyle={styles.headerTitle}
                artistStyle={styles.headerArtist}
              />
            ) : (
              <View style={[
                styles.headerNamesRow,
                quizHeaderRowWidth(isWide && inQuiz, leftWidth) != null && { maxWidth: quizHeaderRowWidth(isWide && inQuiz, leftWidth) },
                // The lyric title doesn't flow around the compact header's buttons, so it keeps left of them
                (!!titleLine || !!titleSubtitle) && headerCompact && !showSwitch && !!headerButtonsSize && { paddingRight: headerButtonsSize.width + 12 },
              ]}>
                <View style={styles.headerNamesFlex}>
                  <SongMetadataHeader
                    title={titleLine}
                    subtitle={titleSubtitle}
                    songName={namesHidden ? '' : song.songName}
                    artistName={namesHidden ? '' : song.artistName}
                    originalLanguages={song.originalLanguages ?? []}
                    fullNames
                  />
                </View>
                {/* Song mode: why the quiz's song isn't playing, with a way to start it */}
                {inQuiz && <QuizSongPill songName={song.songName} artistName={song.artistName} />}
                {!menuInButtons && musicMenu}
              </View>
            )}
            {headerInfo}
          </Animated.View>
          {!inQuiz && !besideSwitch && !glassOn && (
          <Animated.View
            style={headerCompact || showSwitch ? styles.headerButtonsAside : styles.headerButtonsBelow}
            layout={headerMove}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              if (width !== headerButtonsSize?.width || height !== headerButtonsSize?.height) setHeaderButtonsSize({ width, height });
            }}
          >
            {headerButtons}
          </Animated.View>
          )}
        </Animated.View>
        </View>
        </GlassRows>
        {glass && glassOn && (
          <GlassBar glass={glass} side={16}>
            <GlassPill>
              <LearnModeSwitch mode="song" disabledModes={songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} short glass />
            </GlassPill>
            <GlassActions actions={glassActions} />
          </GlassBar>
        )}
      </View>
      )}
    </>
  );

  const settingsPanel = settingsOpen && song ? (
    <LearnSettingsPanel
      onClose={closeSettings}
      fontSize={storedFontSize}
      onFontSizeChange={setFontSize}
      lineByLine={lineByLine !== null}
      onToggleLineByLine={contentLines.length > 0 && !inQuiz ? () => {
        // Turning it on closes the settings, which would cover the one line shown
        if (lineByLine === null) closeSettings();
        toggleLineByLine();
      } : undefined}
      preview={isWide ? (
        <SettingsPreview
          previewLine={previewLineIndex !== null ? lines[previewLineIndex] : null}
          previewLineIndex={previewLineIndex ?? 0}
          fontSize={storedFontSize}
          selectedLanguages={localSelectedLanguages}
          reverseLyrics={reverseLyrics}
          renderPressableText={renderPressableText}
          showIpa={showIpa}
          showIpaBrackets={showIpaBrackets}
          showEmoji={showEmoji}
          showMeaning={showMeaning}
          showMasteryLevelColors={showMasteryLevelColors}
          blurTranslations={blurTranslations}
          showTranslations={showTranslations}
        />
      ) : undefined}
      onEdit={() => navigation.navigate('Editor', { songId: song.id })}
      selectedLanguages={localSelectedLanguages}
      onLanguagesChange={handleLanguageChange}
      availableTranslations={translationNames(song.translations)}
      originals={(song.extraOriginals ?? []).filter((e) => e.lyrics.trim()).length > 0
        ? [{ id: '', name: 'Main', icon: null }, ...(song.extraOriginals ?? []).flatMap((e, i) => (e.lyrics.trim()
            ? [{ id: e.id, name: originalVersionName(e, i), icon: getFaviconUrl(e.sourceUrl ?? '') }]
            : []))]
        : []}
      originalId={learnOriginal(song).extraIndex < 0 ? '' : song.learnOriginalId ?? ''}
      originalsMisaligned={!learnOriginal(song).aligned}
      onOriginalChange={(id) => { void updateSong(song.id, { learnOriginalId: id || undefined }); }}
      showIpa={showIpa}
      onShowIpaChange={setShowIpa}
      showIpaBrackets={showIpaBrackets}
      onToggleShowIpaBrackets={toggleShowIpaBrackets}
      showEmoji={showEmoji}
      onShowEmojiChange={setShowEmoji}
      showLineFlags={showLineFlags}
      onToggleLineFlags={() => setShowLineFlags(!showLineFlags)}
      showMeaning={showMeaning}
      onShowMeaningChange={setShowMeaning}
      showSections={showSections}
      onToggleShowSections={toggleShowSections}
      onCopySections={() => Clipboard.setStringAsync(formatSongSections(learnOriginal(song).lyrics.split('\n')))}
      blurTranslations={blurTranslations}
      onToggleBlur={toggleBlurTranslations}
      reverseLyrics={reverseLyrics}
      onToggleReverseLyrics={toggleReverseLyrics}
      wideWordSpacing={wideWordSpacing}
      annotationGap={annotationGap}
      framePadding={framePadding}
      onFramePaddingChange={setFramePadding}
      onCycleAnnotationGap={cycleAnnotationGap}
      onToggleWideWordSpacing={toggleWideWordSpacing}
      highlightNewWords={highlightNewWords}
      onToggleHighlightNewWords={toggleHighlightNewWords}
      titleAsLyrics={titleAsLyrics}
      onToggleTitleAsLyrics={toggleTitleAsLyrics}
      quietKnownWords={quietKnownWords}
      onToggleQuietKnownWords={toggleQuietKnownWords}
      autoLineByLine={autoLineByLineSetting}
      onToggleAutoLineByLine={toggleAutoLineByLine}
      autoPlayAudio={autoPlayAudio}
      onToggleAutoPlayAudio={toggleAutoPlayAudio}
      autoSave={autoSave}
      onToggleAutoSave={toggleAutoSave}
      portugueseVariant={portugueseVariant}
      onTogglePortugueseVariant={() => setPortugueseVariant(portugueseVariant === 'br' ? 'pt' : 'br')}
      showMasteryLevelColors={showMasteryLevelColors}
      onToggleShowMasteryLevelColors={toggleShowMasteryLevelColors}
    />
  ) : null;

  return (
    <ScreenWrapper noPadding>
      {underBar && <RunsUnderBar name="Learn" />}
      {!isWide && learnHeader}

      {isWide && (
        <AppModal visible={!!settingsPanel} transparent animationType="fade" onRequestClose={closeSettings}>
          <View style={styles.settingsOverlay}>
            <View style={styles.settingsDialog}>
              <ScrollView showsVerticalScrollIndicator={false}>{settingsPanel}</ScrollView>
            </View>
          </View>
        </AppModal>
      )}

      <GlassRows glass={glass}>
        <Collapse open={searchOpen && !besideSwitch}>{searchBar}</Collapse>
      </GlassRows>

      {launchCover}

      {/* One tree for both layouts, only styles change: the lyrics (and the review or line quiz held in them)
          stay mounted when a browser window is resized across the breakpoint */}
      <View
        style={isWide ? styles.wideMain : [styles.narrowMain, glassOn && styles.narrowMainGlass]}
        onLayout={isWide ? (e) => setMainWidth(e.nativeEvent.layout.width) : glass ? (e) => glass.place('main', e.nativeEvent.layout.y) : undefined}
      >
        <View style={isWide ? learnSplitStyles.left : styles.narrowLeft} onLayout={isWide ? (e) => setLeftWidth(Math.round(e.nativeEvent.layout.width)) : undefined}>
          {isWide && <View onLayout={(e) => setWideHeaderHeight(e.nativeEvent.layout.height)}>{learnHeader}</View>}
          <GlassRows glass={glass}>
            {inQuiz || offer ? null : markMode ? markBar : actionBar}
            {offer ? null : levelBar}
          </GlassRows>
          {lyricsView}
          {warmUp.due !== null && !offer && <WarmUpCard due={warmUp.due} where="song" onSkip={warmUp.dismiss} onStart={startWarmUp} />}
        </View>
        {isWide && (
          /* ── Wide: right word/controls panel beside the lyrics ── */
          <View {...splitResizer} style={learnSplitStyles.handle}>
            <View style={learnSplitStyles.divider} />
          </View>
        )}
        {isWide && (
          <View style={[learnSplitStyles.right, rightWidth > 0 && fixedSplitWidth(rightWidth), learnSplitStyles.rightLookup]}>
            {videoShown && <YouTubePanel song={song} timed={spotify.timings === 'ready'} note={videoNote} onListenTest={openListenTest} />}
            <View style={[styles.wideRightStack, !lookupParams && styles.wideRightPad]}>
            {/* While writing, Write mode (over this) shows Word Details in its own panel */}
            {lookupParams && !writing ? null : wordPanel ?? <LearnWordPlaceholder />}
            <SidePanel open={!!lookupParams && !writing} clipped style={StyleSheet.absoluteFill}>
              <View style={styles.wideRightStack}>
                {/* "Part of hört … auf?" and a dragged phrase's words to leave out stay above Word Details */}
                {lookupDirectly && splitPhraseHint}
                <View style={styles.wideRightStackLookup}>
                  {guess.step === 'editor' || !lookupDirectly || !selectedWord ? (
                    <WordLookupScreen embedded />
                  ) : (
                    <LookupQuizPanel
                      word={isSplitPhrase(selectedWord) ? splitPhraseParts(selectedWord).join(' ') : selectedWord}
                      entry={selectedWordEntry}
                      language={ignoreLanguage}
                      quiz={meaningGuess}
                      onSkip={guess.openEditor}
                      onRemoved={(entry) => setRemovedWord({ entry })}
                    />
                  )}
                </View>
              </View>
            </SidePanel>
            </View>
          </View>
        )}
        {/* ── Narrow: the word opens in a sheet sliding over the bottom of the lyrics, so nothing above them moves */}
        {!isWide && wordPanel && (
          <WordSheet
            resetKey={selectedWord}
            pulledUp={guess.pending && !dictationPanel && !sayLinePanel && !gapPanel}
            closing={closingWordCard}
            onClosed={() => setSelectedWord(null)}
            onHeight={setSheetHeight}
            hidden={heldLine !== null}
            onClose={dictationPanel ? () => setDictation(null) : sayLinePanel ? () => setSayLineIndex(null) : selectedWord && !gapPanel ? closeWordCard : undefined}
          >
            {wordPanel}
          </WordSheet>
        )}
        {!isWide && settingsPanel && (
          <WordSheet
            name="Lyrics display settings"
            resting={SETTINGS_SHEET.resting}
            expandedTo={SETTINGS_SHEET.expandedTo}
            closing={settingsClosing}
            onClose={closeSettings}
            onClosed={() => {
              setSettingsOpen(false);
              setSettingsClosing(false);
            }}
          >
            {settingsPanel}
          </WordSheet>
        )}
        {/* Loading overlay: starts under the header, whose height grows with the switch and long names.
            Phones have the header above this view; wide layouts have it inside, so it is measured */}
        {(isLoadingSong || isRendering) && !(inQuiz && hostedReview) && (
          <View style={[styles.loadingOverlay, isWide && { top: wideHeaderHeight }]}>
            <TimedSpinner label="Opening a song" size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading song...</Text>
          </View>
        )}
      </View>
      <YouTubePicker />
      {markedToast && (
        <View style={[styles.toastStack, underBar && { bottom: 50 + barSpace }]} pointerEvents="box-none">
          <Toast message={markedToast} onUndo={undoMarked && (() => { setMarkedToast(null); setMarkedUndo(null); undoMarked(); })} />
        </View>
      )}
      {removedWord && (
        <View style={[styles.toastStack, underBar && { bottom: 50 + barSpace }]} pointerEvents="box-none">
          <Toast
            message={<>Removed<Text style={{ fontWeight: 'bold' }}> {removedWord.entry.word}</Text></>}
            onUndo={() => {
              void restoreWord(removedWord.entry);
              setRemovedWord(null);
            }}
          />
        </View>
      )}
      <OpenLookupDirectly
        when={lookupDirectly && !!selectedWord && learnFocused}
        closeOnWord={!!selectedWord}
        deps={[selectedWord, selectedLine, selectedOccurrence]}
        open={openLookupDirectly}
      />
      {/* Write mode over the song, kept once opened so a sentence isn't lost on a look at the song */}
      {writeOpened.current && (
        <View style={writing ? styles.writePane : styles.hiddenPane} pointerEvents={writing ? 'auto' : 'none'}>
          <WriteMode
            songLanguage={song.originalLanguages?.[0]}
            modeSwitch={<LearnModeSwitch mode="write" disabledModes={(namesHidden && placeholderSong === song.id) || songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} />}
            lookupPanel={writing ? <WordLookupScreen embedded /> : undefined}
          />
        </View>
      )}
    </ScreenWrapper>
  );
}

/** Opens the selected word in Look Up when Learn opens it directly; a component so its hook comes and goes with it */
function OpenLookupDirectly({ when, closeOnWord, deps, open }: { when: boolean; closeOnWord: boolean; deps: unknown[]; open: () => void }) {
  // One effect for both, in order: a child's effect runs before its parent's, so a separate close in Learn would undo the open
  useEffect(() => {
    const action = lookupEffectAction(when, closeOnWord);
    if (action === 'open') open();
    else if (action === 'close') useEmbeddedLookup.getState().close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [when, ...deps]);
  return null;
}

// A gap in the lyrics, the same length whatever the missing word, so it doesn't give it away
const GAP = '_____';

const styles = StyleSheet.create({
  sheetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
  },
  gapCard: {
    alignSelf: 'stretch',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  gapCardWide: {
    flex: 1,
  },
  gapCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gapCardTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  gapCardTitle: ui.sectionLabel,
  gapCardLine: {
    fontSize: 18,
    color: Colors.text,
  },
  gapCardAnswer: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.success,
  },
  gapCardSong: {
    fontSize: 12,
    color: Colors.primaryLight,
  },
  gapCardHint: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  quizWord: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  /* Layout */
  // No background of its own: the loading screen draws it, and fades it away at the end (LYR-177)
  launchOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 1000, elevation: 30 },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,  // Lower than header but above content
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  wideMain: {
    flex: 1,
    flexDirection: 'row',
  },
  wideRightStack: { flex: 1, minHeight: 0 },
  wideRightPad: { padding: 16 },
  wideRightStackLookup: { flex: 1 },
  reviewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(108,92,231,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(108,92,231,0.35)',
  },
  reviewStripText: { flex: 1, fontSize: 13, color: Colors.primaryLight },
  reviewStripStrong: { flex: 0, fontWeight: '700', color: Colors.text },
  quizPane: { flex: 1 },
  videoWrap: { marginHorizontal: 16, marginTop: 4, marginBottom: 8 },
  timingRow: { flexDirection: 'row', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  nowPlayingWrap: { marginHorizontal: 12, marginTop: 8 },
  // iPhone keeps a hidden pane's views, see-through: display: none hands them to Fabric to reuse with their drag
  // recognizers still on, which then take drags on other text (LYR-569)
  hiddenPane: Platform.OS === 'ios' ? { ...StyleSheet.absoluteFillObject, opacity: 0, zIndex: -1 } : { display: 'none' },
  // Review's source switch, pulled up under the mode switch's row
  headerSource: { width: '100%', marginTop: -6 },
  headerSourceInner: { paddingBottom: 14, alignItems: 'flex-start' },
  writePane: { ...StyleSheet.absoluteFillObject, zIndex: 40, elevation: 20, backgroundColor: Colors.background },
  quizEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  quizEmptyText: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center' },
  narrowMain: {
    flex: 1,
    // The word sheet starts below, out of sight, and slides up
    overflow: 'hidden',
  },
  // The lyrics reach up out of it, behind the header; the word sheet cuts itself off at the bottom
  narrowMainGlass: { overflow: 'visible' },
  // Holds the bars and lyrics on phones as the wide layout's left panel does, so they keep their place in the tree
  narrowLeft: {
    flex: 1,
  },
  settingsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingsDialog: {
    width: '90%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: Colors.surface,
    borderRadius: 16,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 4,
    // Above the review strip, which slides up under it when dismissed
    zIndex: 1,
    backgroundColor: Colors.background,
  },
  // The rows bring their own background, up to the screen's top, so the lyrics can be seen once they're gone
  headerGlass: { backgroundColor: 'transparent', paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, zIndex: 3 },
  headerGlassRows: { paddingHorizontal: 16, paddingBottom: 12 },
  reviewStripWrap: { zIndex: 0 },
  // Where the song's slim banner was: the card casts no shadow onto the lyrics here
  reviewCard: { marginHorizontal: 12, marginTop: 8, shadowOpacity: 0, elevation: 0 },
  // Names folded up beside the buttons: keep room above the colored bar
  headerCompactPad: { paddingBottom: 12 },
  songRating: { marginHorizontal: 16, marginTop: 6 },
  levelBar: {
    marginTop: 0,
  },
  // Edge to edge and thin, like the bar it took over from under the action bar
  levelBarTrack: {
    height: 3,
    borderRadius: 0,
  },
  headerFlow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    columnGap: 12,
  },
  headerNamesFull: {
    width: '100%',
  },
  headerNamesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerNamesFlex: {
    flex: 1,
    minWidth: 0,
  },
  headerSwitch: {
    width: '100%',
    marginBottom: 14,
    alignItems: 'flex-start',
  },
  headerSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: HEADER_SWITCH_GAP,
  },
  headerButtonsBelow: {
    marginTop: 8,
  },
  headerInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerInfoRowPlain: { paddingTop: 4 },
  // As tall as the stepper's buttons
  headerInfoRowStepping: { minHeight: 32 },
  headerInfoStepping: { marginTop: -3, marginBottom: -6 },
  // Under the flags and word count the colored bar needs less room
  headerInfoPad: { paddingBottom: 8 },
  headerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 4,
  },
  headerButtonsAside: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  // Like SongMetadataHeader's names
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  headerTitleTranslation: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  headerTitleBlurred: { filter: 'blur(5px)' },
  headerArtist: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  headerFlag: {
    fontSize: 14,
  },
  headerWords: {
    flexShrink: 1,
    marginLeft: 2,
    fontSize: 14,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  headerRight: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: HEADER_BUTTON_GAP,
  },
  ignoreButton: { backgroundColor: Colors.background },
  searchBar: { marginHorizontal: 12, marginBottom: 6 },
  searchBarInline: { flex: 1 },
  searchBarRow: { marginBottom: 14 },
  searchRow: { width: '100%' },
  // Pills like the Next / Quiz row below, so the two rows look alike
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 32,
    minWidth: 44,
    paddingHorizontal: 12,
    // The filter chip look (LYR-183)
    borderRadius: Radius.chip,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  headerBtnOn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  toastStack: {
    position: 'absolute',
    bottom: 50,
    left: 20,
    right: 20,
    zIndex: 1000,
  },
  wordCardContainer: {
    marginHorizontal: 16,
  },
  // The sheet is the card's box, so the card takes its full width
  wordCardInSheet: {
    marginHorizontal: 0,
  },
  savedAlsoLookUp: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
});
