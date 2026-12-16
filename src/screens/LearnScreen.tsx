import { usePerfRender } from '../utils/perfLog';
import { clearAutoSaved, markAutoSaved } from '../utils/autoSavedWord';
import { idleDueBadge, reviewBadgePosition } from '../utils/quizBadge';
import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { findShortcutAction } from '../utils/findShortcut';
import React, { useCallback, useEffect, useMemo, useReducer, useState, useRef } from 'react';
import { ActivityIndicator, I18nManager, LayoutChangeEvent, PanResponder, Platform, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Animated, { LinearTransition, SlideOutUp } from 'react-native-reanimated';
import Toast from '../components/Toast';
import SongLevelBar from '../components/SongLevelBar';
import WrapAroundNames from '../components/WrapAroundNames';
import QuizSongPill from '../components/QuizSongPill';
import { countKnownWords } from '../utils/wordFrequency';
import { lyricsToLearn } from '../utils/ignoredLines';
import LineActionSheet from '../components/LineActionSheet';
import LearnActionBar from '../components/LearnActionBar';
import { useNextLineToLearn, useWordProgress } from '../hooks/useWordProgress';
import LearnLyricsView, { type LearnLine } from '../components/LearnLyricsView';
import LearnSettingsMenu from '../components/LearnSettingsMenu';
import EmptyState from '../components/EmptyState';
import NewWordCard from '../components/NewWordCard';
import WordTransformButtons from '../components/WordTransformButtons';
import ScreenWrapper from '../components/ScreenWrapper';
import SongMetadataHeader from '../components/SongMetadataHeader';
import { Text } from '../components/Text';
import WordCard from '../components/WordCard';
import FoldAway, { useSwipe } from '../components/FoldAway';
import WordQuiz from '../components/WordQuiz';
import { getFlagForLanguage, isRomanized, isRtlLanguage, isSameLanguage } from '../constants/languages';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { findWordIndex, type WordRect } from '../components/SelectableTranslation';
import { useBackToQuit } from '../hooks/useBackToQuit';
import { useIsWide } from '../hooks/useLayout';
import { isLanguageExcluded, isWordIgnored, makeIgnoredWordChecker, useStore } from '../store/useStore';
import { makeKnownListChecker } from '../utils/knownList';
import { isLineIgnored, lineIgnoreKey } from '../utils/ignoredLines';
import { buildLangCtx, type LangCtx } from '../utils/langCtx';
import { lineWordsAt } from '../utils/lineQuiz';
import { contextTranslation } from '../utils/wordOfTheDay';
import { MASTERY_LEVELS, MasteryLevel, RootTabParamList, WordContext, WordEntry } from '../types';
import { isMultilingualSong, lineFlagRuns, runFlagBox } from '../utils/lineFlags';
import { lineLanguagesOf as lineLanguagesFor, lineWordFinder as lineWordFinderFor, wordLanguagesOf as wordLanguagesFor, wordsNeedingMeanings, type LineLanguageCache } from '../utils/lineLanguage';
import { noteMeanings, subscribeMeanings } from '../utils/translationLanguage';
import { cleanLyricWord, isLyricWord, isTappableLyric, removeSpecialChars, splitEdgePunctuation, splitLyricTokens } from '../utils/cleanLyrics';
import { findDefinitionHighlight, pickDefinition, withWordForms } from '../utils/definitionHighlight';
import { formatSongSections } from '../utils/songSections';
import { formatIpa } from '../utils/ipaDisplay';
import { meaningAbove, splitPhraseMeaning, unsavedMeaningAbove } from '../utils/meaningDisplay';
import { buildKnownGermanWords, getCompoundParts, joinCompoundIpa } from '../languages/german/compounds';
import { isGermanLanguage } from '../languages/german';
import { noteLookups, sameLookups, type LineLookupNotes, type WordLookups } from '../utils/lineLookups';
import { canFillGaps, gapWord, songWordIndex } from '../utils/lyricGaps';
import { draggedPhrase, groupCjkTokens, groupSpacedWords, isCjkWord } from '../utils/cjkWords';
import { getKoreanStem, isKoreanLanguage } from '../languages/korean';
import { getRomanceBaseWord } from '../languages/romance';
import { addStressMark, isStressLanguage, removeStressMarks } from '../languages/russian';
import { romanizeLine } from '../utils/romanize';
import { buildLyricQuiz, buildMeaningQuiz, followsElision, isTricky, quizKindFor } from '../utils/wordQuiz';
import { buildReviewItems, buildSongReview, canReview, dueWords, orderDueWords, lineWords, SONG_REVIEW_SIZE, songDueWords } from '../utils/reviewQuiz';
import { getSpotifyPlayback } from '../services/spotify';
import SpotifyNowPlaying from '../components/SpotifyNowPlaying';
import { isSameTrack } from '../utils/syncedLyrics';
import ReviewSession, { reviewItemSongId, type ReviewStatus } from '../components/ReviewSession';
import { LearnModeSwitch, type LearnMode } from '../components/LearnActionBar';
import WriteMode from '../components/WriteMode';
import { lockedSongFor, setQuizLockedSong, songButtonLocked, useQuizLockedSong } from '../utils/quizSongLock';
import { buildRestInBackground, endReview, getHostedReview, startReview, useHostedReview } from '../navigation/reviewHost';
import LineDrill from '../components/LineDrill';
import LineQuizMode from '../components/LineQuizMode';
import SpotifyBar from '../components/SpotifyBar';
import { usePersistedState } from '../hooks/usePersistedState';
import WordLookupScreen from './WordLookupScreen';
import { useEmbeddedLookup } from '../navigation/embeddedLookup';
import { clampSplitWidth, fixedSplitWidth, headerButtonsBesideSwitch, lookupEffectAction, opensLookupDirectly, quizHeaderRowWidth } from '../utils/splitWidth';
import { useResizeDrag } from '../hooks/useResizeDrag';
import { useSpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { normalizePartOfSpeech, type PartOfSpeech } from '../utils/partOfSpeech';
import { clippedFormIpa } from '../languages/german/ipa';
import { getWiktionaryDefinitions, getWiktionaryPronunciation, peekWiktionaryDefinitions } from '../utils/wiktionary';
import { onlyStartSaved, clippedFullForms, elisionDisplayParts, hasContractedPrefix, hasHyphenatedPrefix, splitElidedPhraseStarts, splitElisionParts } from '../utils/wordTransform';
import { getGermanExpandedForm } from '../languages/german/clipped';
import { findWordSpots, stepWordSpot } from '../utils/wordLines';
import WordSpotStepper from '../components/WordSpotStepper';
import LemmaMergeHint from '../components/LemmaMergeHint';
import WordSheet from '../components/WordSheet';
import Dictation from '../components/Dictation';
import SplitPhraseHint from '../components/SplitPhraseHint';
import { findSavedWord, formIpa, hasExactSpelling, isCapitalizedWord, spellingsOf } from '../utils/wordForms';
import { firstIpa } from '../utils/ipaList';
import { withPreferredVariant } from '../languages/portuguese';
import { getFaviconUrl } from '../utils/getFaviconUrl';
import { learnOriginal, originalVersionName, translationNames } from '../utils/translationNames';
import { getFreshPreloadedWord, hasPreloadedIpa, loadPreloadedIpa, preloadedIpaKey as preloadKey, getPreloadedIpa, getPreloadedWord, setPreloadedWord, type PreloadedWord } from '../utils/preloadedIpa';
import { findSplitPhrases, isSplitPhrase, joinLineWords, phraseLookupWords, phraseOccurrenceAt, splitPhraseParts } from '../utils/splitPhrases';
import { orderElisionMeanings } from '../languages/french';
import { germanSeparableVerb } from '../languages/german/separableVerbs';

const PREVIEW_MAX_WORDS = 8;
// Words looked up together while preloading, and the delay before the next one starts, so each one's spinner pops up in turn and Wiktionary isn't hammered
const PRELOAD_BATCH = 5;
const PRELOAD_STAGGER_MS = 150;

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
  const storedWords = useStore((s) => {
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
  const addOrUpdateWord = useStore((s) => s.addOrUpdateWord);
  const deleteWord = useStore((s) => s.deleteWord);
  const setPickedWordsLevel = useStore((s) => s.setPickedWordsLevel);
  const ignoreWords = useStore((s) => s.ignoreWords);
  const restoreWord = useStore((s) => s.restoreWord);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const knownLists = useStore((s) => s.knownLists);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const lowercaseWord = useStore((s) => s.lowercaseWord);
  const compoundSplits = useStore((s) => s.compoundSplits);
  const currentSongId = useStore((s) => s.currentSongId);
  const storedFontSize = useStore((s) => s.fontSize);
  // Line by line: one line at a time in bigger text, with the index of the line shown
  const [lineByLine, setLineByLine] = useState<number | null>(null);
  const fontSize = lineByLine !== null ? Math.min(storedFontSize + 8, 40) : storedFontSize;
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
  const loadingWordKey = (word: string, lineIndex: number | null, occurrence: number) =>
    `${lineIndex}:${occurrence}:${word.toLowerCase()}`;
  // The selected word's fetch, which growing a Chinese or Japanese word from it stops
  const wordFetchRef = useRef<{ word: string; cancelled: boolean } | null>(null);
  // The X on the word card folds it away first on narrow screens, then clears the word
  const [closingWordCard, setClosingWordCard] = useState(false);
  // How much of the lyrics the word sheet covers on a phone
  const [sheetHeight, setSheetHeight] = useState(0);
  // A new word (or none) stops the folding, so tapping another word mid-close opens the card back up
  useEffect(() => setClosingWordCard(false), [selectedWord]);
  // Wide: Look Up opens in the right panel; it closes when another word is tapped or the song changes
  const learnFocused = useIsFocused();
  const lookupParams = useEmbeddedLookup((s) => s.params);
  useEffect(() => {
    useEmbeddedLookup.getState().setHosted(isWide && learnFocused ? 'Learn' : null);
    return () => useEmbeddedLookup.getState().setHosted(null);
  }, [isWide, learnFocused]);
  // (A tapped word closing it, or opening it directly, is done by OpenLookupDirectly)
  useEffect(() => {
    useEmbeddedLookup.getState().close();
  }, [activeSongId]);
  // Dragging the line between the lyrics and the right panel resizes it (width kept)
  const [storedRightWidth, setStoredRightWidth] = usePersistedState('@lyricsionary_learn_split_width', 0, (v): v is number => typeof v === 'number');
  const [mainWidth, setMainWidth] = useState(0);
  // The left half's width: the song pill in the quiz header ends at its right edge, not the screen's
  const [leftWidth, setLeftWidth] = useState(0);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const rightWidth = clampSplitWidth(dragWidth ?? storedRightWidth, mainWidth);
  const dragStart = useRef(0);
  const rightWidthRef = useRef(0);
  rightWidthRef.current = rightWidth || Math.round(mainWidth * 0.4);
  const mainWidthRef = useRef(0);
  mainWidthRef.current = mainWidth;
  const splitResizer = useResizeDrag({
    onStart: () => {
      dragStart.current = rightWidthRef.current;
    },
    // The right panel grows as the line moves left
    onMove: (dx) => setDragWidth(clampSplitWidth(dragStart.current - dx, mainWidthRef.current)),
    onEnd: (dx) => {
      const w = clampSplitWidth(dragStart.current - dx, mainWidthRef.current);
      setDragWidth(null);
      setStoredRightWidth(w);
    },
  });
  const closeWordCard = useCallback(() => (isWide ? setSelectedWord(null) : setClosingWordCard(true)), [isWide]);
  const [selectedLine, setSelectedLine] = useState<string | null>(null);
  const [selectedLineIndex, setSelectedLineIndex] = useState<number | null>(null);
  // The words of the selected line are looked up, saved and ignored in the line's language, or in the tapped
  // word's own where the line mixes the song's languages
  const activeCtx = ctxFor(wordLanguagesOf(selectedLine, selectedWord));
  const { savedSplitPhrases, findWordEntry, findSavedEntry, elidedStartsOf, hasFrenchLanguage, hasItalianLanguage, isGermanSong, isKoreanSong, isStressSong, isRtlSong } = activeCtx;
  const [selectedOccurrence, setSelectedOccurrence] = useState<number>(1);
  const [showDropdown, setShowDropdown] = useState(false);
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
  const [computedLines, setComputedLines] = useState<LearnLine[]>([]);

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
    hideAbove?: boolean;
  } | null => {
    if (!wordEntry.contexts || wordEntry.contexts.length === 0) return null;
    const occ = occurrence || 1;
    // Try matching by songId + context line + occurrence first
    const bySongLineOcc = wordEntry.contexts.find(c =>
      c.songId === song?.id && c.context === line && (c.occurrence || 1) === occ
    );
    if (bySongLineOcc) {
      return { emoji: bySongLineOcc.emoji, ipa: bySongLineOcc.ipa, definition: bySongLineOcc.definition, partOfSpeech: bySongLineOcc.partOfSpeech, definitionAt: bySongLineOcc.definitionAt, hideAbove: bySongLineOcc.hideAbove };
    }
    // Try matching by songId + context line (no occurrence)
    const bySongAndLine = wordEntry.contexts.find(c =>
      c.songId === song?.id && c.context === line && !c.occurrence
    );
    if (bySongAndLine) {
      return { emoji: bySongAndLine.emoji, ipa: bySongAndLine.ipa, definition: bySongAndLine.definition, partOfSpeech: bySongAndLine.partOfSpeech, definitionAt: bySongAndLine.definitionAt, hideAbove: bySongAndLine.hideAbove };
    }
    // Try matching by songId only
    const bySong = wordEntry.contexts.find(c => c.songId === song?.id);
    if (bySong) {
      return { emoji: bySong.emoji, ipa: bySong.ipa, definition: bySong.definition, partOfSpeech: bySong.partOfSpeech };
    }
    // Try matching by context line text only
    const byLine = wordEntry.contexts.find(c => c.context === line);
    if (byLine) {
      return { emoji: byLine.emoji, ipa: byLine.ipa, definition: byLine.definition, partOfSpeech: byLine.partOfSpeech };
    }
    // Fall back to first context
    const first = wordEntry.contexts[0];
    if (!first) return { emoji: undefined, ipa: undefined, definition: undefined, partOfSpeech: undefined };
    return { emoji: first.emoji, ipa: first.ipa, definition: first.definition, partOfSpeech: first.partOfSpeech };
  }, [song?.id]);

  // Compute lines asynchronously to avoid blocking initial render
  useEffect(() => {
    if (!song) {
      setComputedLines([]);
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
          };
        });
        return {
          original: line,
          translations,
          romanized: romanizeLanguage !== null ? romanizeLine(line, romanizeLanguage) ?? undefined : undefined,
        };
      });
      setComputedLines(newLines);
    }, 0);

    return () => clearTimeout(timer);
  }, [song]);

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

  // Spotify: follows the song while it plays, highlighting and scrolling to its line, and seeks by line
  const spotifyConnected = useStore((s) => s.spotifyConnected);
  const wideWordSpacing = useStore((s) => s.wideWordSpacing);
  const annotationGap = useStore((s) => s.annotationGap);
  const cycleAnnotationGap = useStore((s) => s.cycleAnnotationGap);
  const highlightNewWords = useStore((s) => s.highlightNewWords);
  const toggleHighlightNewWords = useStore((s) => s.toggleHighlightNewWords);
  const quietKnownWords = useStore((s) => s.quietKnownWords);
  const toggleQuietKnownWords = useStore((s) => s.toggleQuietKnownWords);
  const toggleAutoLineByLine = useStore((s) => s.toggleAutoLineByLine);
  const autoPlayAudio = useStore((s) => s.autoPlayAudio);
  const setPortugueseVariant = useStore((s) => s.setPortugueseVariant);
  const toggleAutoPlayAudio = useStore((s) => s.toggleAutoPlayAudio);
  const toggleWideWordSpacing = useStore((s) => s.toggleWideWordSpacing);
  const originalLines = useMemo(() => lines.map((line) => line.original), [lines]);
  const spotify = useSpotifyLyricsSync(song, originalLines, spotifyConnected);
  // Songs whose "No synced lyrics" bar was closed, so it stays hidden for them
  const [noSyncHiddenSongs, setNoSyncHiddenSongs] = usePersistedState<string[]>(
    '@lyricsionary_no_sync_hidden_songs',
    [],
    (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
  );
  const noSyncHidden = !!song && noSyncHiddenSongs.includes(song.id);
  // Closing the "Playing, no synced lyrics" note hides the whole bar for this song until the app restarts
  const [playingNoteClosed, setPlayingNoteClosed] = useState<string[]>([]);
  const barGone = !!song && noSyncHidden && spotify.timings === 'none' && spotify.isThisSong && playingNoteClosed.includes(song.id);
  const nextLine = useNextLineToLearn(song, originalLines);
  const [followSpotify, setFollowSpotify] = usePersistedState('@lyricsionary_follow_spotify', true, (v): v is boolean => typeof v === 'boolean');
  // A long press on a line's word copies the line with its translations, to share it
  const [copiedLine, setCopiedLine] = useState(false);
  useEffect(() => {
    if (!copiedLine) return;
    const timer = setTimeout(() => setCopiedLine(false), 2000);
    return () => clearTimeout(timer);
  }, [copiedLine]);
  // A held line offers copying and editing, instead of copying straight away
  const [heldLine, setHeldLine] = useState<number | null>(null);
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
  // Quiz mode: one quiz on each line in turn, or on the line Spotify plays, in place of the lyrics
  // Learn shows the song (Song mode) or quizzes (Quiz mode). Quiz mode runs the review open in Learn
  // (the song's due words, or one started from launch, Words or Songs), then a quiz on each line in turn
  const hostedReview = useHostedReview();
  // The song of the question being asked can't be read until it's answered: its Song button stays off
  const quizLockedSong = useQuizLockedSong();
  const songLocked = songButtonLocked(quizLockedSong, song?.id, !!hostedReview);
  // A song opened only to hold Learn's layout while a review starts with no song selected: it shows no names
  const [placeholderSong, setPlaceholderSong] = useState<string | null>(null);
  const [mode, setMode] = useState<'song' | 'quiz'>(() => (getHostedReview() ? 'quiz' : 'song'));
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
    const changed = songSeen.current !== song?.id;
    songSeen.current = song?.id;
    if (getHostedReview()) {
      if (changed && song?.id && song.id !== reviewDrivenSong.current) setMode('song');
      return;
    }
    setQuizMode(null);
    setMode('song');
  }, [song?.id, lyricQuiz]);
  // A review started (or come back to) shows in Quiz mode
  useEffect(() => {
    if (!hostedReview) {
      setReviewStatus(null);
      return;
    }
    setMode('quiz');
    setSelectedWord(null);
    // With no song selected, the song Spotify is playing opens. Otherwise one opens only to hold the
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
        navigation.setParams({ songId: holder } as any);
      }
      if (useStore.getState().spotifyConnected) {
        void getSpotifyPlayback()
          .then((playing) => {
            if (!playing?.isPlaying || getHostedReview()?.key !== hostedReview.key) return;
            const match = useStore.getState().songs.find((x) => isSameTrack(x.songName, x.artistName ?? '', playing.trackName, playing.artists));
            if (!match) return;
            setPlaceholderSong(null);
            reviewDrivenSong.current = match.id;
            navigation.setParams({ songId: match.id } as any);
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
    setReviewStatus(status);
    if (status.item) setPlaceholderSong(null);
    const songId = status.item ? reviewItemSongId(status.item) : undefined;
    setQuizLockedSong(lockedSongFor({ hasItem: !!status.item, finished: status.finished, answered: status.answered }, songId));
    const switchSong = !!songId && songId !== activeSongRef.current;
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
        navigation.setParams({ songId, focus: undefined, fillIn: false } as any);
      }, 0)
    );
  }, [navigation]);
  useEffect(() => {
    if (followSpotify && spotify.currentLine !== null) setScrollToLine({ index: spotify.currentLine, key: Date.now() });
  }, [followSpotify, spotify.currentLine]);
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
  useEffect(() => setWriting(false), [openKey, focus, hostedReview?.key, song?.id]);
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
  // Web: Ctrl+F / Cmd+F opens the lyrics search (and Esc closes it) instead of the browser's find
  const findState = { web: Platform.OS === 'web', focused: learnFocused, inQuiz, hasLyrics: lines.length > 0, searchOpen };
  const findStateRef = useRef(findState);
  findStateRef.current = findState;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const action = findShortcutAction(e, findStateRef.current);
      if (!action) return;
      e.preventDefault();
      if (action === 'close') closeSearch();
      else if (action === 'open') setSearchOpen(true);
      else searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const closeSearch = () => {
    setSearchOpen(false);
    setSearchText('');
    setFoundLine(null);
  };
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
  const [marked, setMarked] = useState<Map<string, { word: string; line: string; lineIndex: number; occurrence: number }>>(new Map());
  const [markedToast, setMarkedToast] = useState<string | null>(null);
  useEffect(() => {
    if (!markedToast) return;
    const timer = setTimeout(() => setMarkedToast(null), 3000);
    return () => clearTimeout(timer);
  }, [markedToast]);
  const pickWord = (word: string, line: string, lineIndex: number, occurrence: number, toggle: boolean) => {
    const cleaned = isSplitPhrase(word) ? word : cleanLyricWord(word);
    if (!cleaned || !isTappableLyric(cleaned)) return;
    const key = cleaned.toLowerCase();
    setMarked((prev) => {
      if (prev.has(key) && !toggle) return prev;
      const next = new Map(prev);
      if (prev.has(key)) next.delete(key);
      else next.set(key, { word: cleaned, line, lineIndex, occurrence });
      return next;
    });
  };
  const exitMarkMode = () => {
    setMarkMode(false);
    setMarked(new Map());
  };
  const startMarkMode = () => {
    setSelectedWord(null);
    setMarkMode(true);
  };
  // Saves the words not saved yet at the level and moves the saved ones to it. The picks clear, the toast
  // shows and the store changes in one go, so the lyrics redraw once and right away; writing waits
  const markPickedLevel = (level: MasteryLevel) => {
    if (!song || marked.size === 0) return;
    // Picks on a line set to another language are saved in it
    const byLanguage = new Map<string, Parameters<typeof setPickedWordsLevel>[0]>();
    for (const item of marked.values()) {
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
    setMarked(new Map());
    setMarkedToast(`Set ${count} ${count === 1 ? 'word' : 'words'} ${level}`);
    for (const [language, picked] of byLanguage) void setPickedWordsLevel(picked, language, level);
  };

  // Ignores the picked words that aren't saved; saved ones are left as they are
  const ignorePicked = () => {
    if (marked.size === 0) return;
    const all = [...marked.values()];
    const byLanguage = new Map<string, string[]>();
    let skipped = 0;
    for (const item of all) {
      const languages = wordLanguagesOf(item.line, item.word);
      const language = languages?.[0] || 'unknown';
      if (ctxFor(languages).findSavedEntry(item.word)) skipped++;
      else if (!isIgnoredWord(item.word, language)) byLanguage.set(language, [...(byLanguage.get(language) ?? []), item.word]);
    }
    const count = [...byLanguage.values()].reduce((sum, list) => sum + list.length, 0);
    setMarked(new Map());
    const done = `Ignored ${count} ${count === 1 ? 'word' : 'words'}`;
    setMarkedToast(skipped ? `${done}, ${skipped} saved left as is` : done);
    for (const [language, picked] of byLanguage) void ignoreWords(picked, language);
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
    if (markMode) {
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
      setScrollToLine({ index: lineIndex, key: Date.now(), center: true });
    }
  };

  // Selects a word or phrase dragged across, e.g. 二人 or "give up", ending at `end` in the line. The word
  // a tap just saved inside it, e.g. 二, is replaced by it. A phrase of words written apart keeps it, since
  // the phrase is saved only when Wiktionary has it
  const selectPhrase = (word: string, line: string, lineIndex: number, end: number, dragged?: { words: string[]; start: number }) => {
    // Three or more words dragged across can leave the ones between out, e.g. hört all dieser Schmerz auf -> hört … auf
    setDragSelection(dragged && dragged.words.length >= 3
      ? { phrase: word, line, lineIndex, start: dragged.start, words: dragged.words, dropped: [] }
      : null);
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
  const [dragSelection, setDragSelection] = useState<{
    phrase: string; line: string; lineIndex: number; start: number; words: string[]; dropped: number[];
  } | null>(null);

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
  const wordRectsRef = useRef<Record<number, (WordRect | undefined)[]>>({});
  // The words being dragged across, shown selected until the finger lifts
  const [dragRange, setDragRange] = useState<{ lineIndex: number; from: number; to: number } | null>(null);
  const dragStartRef = useRef(-1);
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
  const [visibleRange, setVisibleRange] = useState<{ from: number; to: number } | null>(null);
  // A mixed line's words that common words and spellings don't tell apart have their meanings read in each of the
  // song's languages, so the line's translation tells which one they're in: ma "but" is Italian (LYR-13)
  const meaningsRequestedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!song || !visibleRange || (song.originalLanguages?.length ?? 0) < 2) return;
    for (let i = Math.max(0, visibleRange.from - 5); i <= Math.min(lines.length - 1, visibleRange.to + 5); i++) {
      const text = lines[i]?.original;
      if (!text?.trim()) continue;
      for (const { word, languages } of wordsNeedingMeanings(song, text)) {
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
  }, [song, visibleRange, lines]);

  // The meaning above a saved word that fits the line's translation, when the saved one isn't in it,
  // e.g. auch saved as "even" in "I think you are, too" shows "too", like Look Up fills it in.
  // Uses the saved meanings and Wiktionary's, once read; null keeps the saved one
  const fittingMeaning = (entry: WordEntry, ctx: { definition?: string } | null, lineIndex: number): string | null => {
    const translation = lines[lineIndex]?.translations
      .filter((tl) => !isRomanized(tl.language) && tl.text)
      .map((tl) => tl.text)
      .join(' / ');
    if (!translation) return null;
    const saved = ctx?.definition || entry.contexts.find((c) => c.definition)?.definition;
    if (saved && findDefinitionHighlight(translation, [saved])) return null;
    const wiktionary = peekWiktionaryDefinitions(entry.word, entry.language) ?? [];
    const candidates = [
      ...entry.contexts.filter((c) => c.definition).map((c) => ({ text: c.definition!, partOfSpeech: c.partOfSpeech ?? '' })),
      ...(entry.definitions ?? []).map((d) => ({ text: d.text, partOfSpeech: '' })),
      ...wiktionary,
    ] as Parameters<typeof pickDefinition>[0];
    const unique = new Set(candidates.map((d) => d.text));
    if (unique.size < 2) return null;
    const picked = pickDefinition(candidates, translation);
    return picked && picked !== saved ? picked : null;
  };

  // Saved words in view have their Wiktionary meanings read, so the line's translation can pick the one it's about
  const fittingRequestedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!showMeaning || !visibleRange) return;
    for (let li = visibleRange.from; li <= visibleRange.to; li++) {
      const line = lines[li];
      if (!line || !line.translations.some((tl) => tl.text)) continue;
      for (const token of splitLyricTokens(line.original)) {
        const word = cleanLyricWord(token);
        const entry = word ? ctxFor(wordLanguagesOf(line.original, word)).findSavedEntry(word) : undefined;
        if (!entry) continue;
        const key = `${entry.language}\u0000${entry.word}`;
        if (fittingRequestedRef.current.has(key) || peekWiktionaryDefinitions(entry.word, entry.language)) continue;
        fittingRequestedRef.current.add(key);
        getWiktionaryDefinitions(entry.word, entry.language).then((defs) => {
          if (!defs?.length || !preloadAliveRef.current) return;
          setPreloadedLines((prev) => Object.fromEntries(Object.keys(prev).concat(lines.map((_, i) => String(i))).map((i) => [i, (prev[+i] ?? 0) + 1])));
        }).catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMeaning, visibleRange, lines]);

  // What each drawn line looked up about its words, by line and its text
  const lineLookupsRef = useRef(new Map<number, Map<string, LineLookupNotes>>());
  const pressHandlersRef = useRef({ handleWordPress, selectPhrase });
  pressHandlersRef.current = { handleWordPress, selectPhrase };
  // The saved, ignored and picked words of a language set (a song's, or a line set to another language): a
  // change to them redraws only the lines it changes
  const lookupsFor = useMemo(() => {
    const cache = new Map<string, WordLookups>();
    return (languages?: string[]): WordLookups => {
      const key = (languages ?? []).join('\u0000');
      const cached = cache.get(key);
      if (cached) return cached;
      const ctx = ctxFor(languages);
      const language = languages?.[0] || 'unknown';
      const made: WordLookups = {
        saved: ctx.findSavedEntry,
        entry: ctx.findWordEntry,
        ignored: (word) => isIgnoredWord(word, language),
        listed: (word) => isListedWord(word, language),
        picked: (word) => markMode && marked.has(word),
        gap: gapEntry,
        compound: (word) => getCompoundParts(word, compoundSplits, knownGermanWords),
        splits: () => ctx.savedSplitPhrases,
      };
      cache.set(key, made);
      return made;
    };
  }, [ctxFor, isIgnoredWord, isListedWord, markMode, marked, gapEntry, compoundSplits, knownGermanWords]);
  // Anything else the lines show from: a change to it redraws every line
  const drawAllLines = useMemo(() => ({}), [song?.originalLanguages, song?.lineLanguages, song?.id, selectedWord, selectedLineIndex, selectedOccurrence, showIpa, showIpaBrackets, showEmoji, showLineFlags, showMeaning, fontSize, showMasteryLevelColors, findWordContext, wideWordSpacing, annotationGap, highlightNewWords, quietKnownWords, dragRange, loadingWords, markMode, lines, ignoredLineSet]);
  const renderPressableText = useCallback((text: string, lineIndex: number) => {
    // Each lookup about the line's words is noted down, so a change to the saved, ignored or picked words
    // redraws only the lines whose answers change (lineVersions)
    const notes: LineLookupNotes = new Map();
    const byText = lineLookupsRef.current.get(lineIndex) ?? new Map<string, LineLookupNotes>();
    byText.set(text, notes);
    lineLookupsRef.current.set(lineIndex, byText);
    // A line set to another language is drawn with that language's lookups
    const lineLanguages = lineLanguagesOf(text);
    const lineCtx = ctxFor(lineLanguages);
    // The line's translation, which picks the meaning shown above a word not saved yet
    const lineTranslation = lines[lineIndex]?.translations
      .filter((tl) => !isRomanized(tl.language) && tl.text)
      .map((tl) => tl.text)
      .join(' / ');
    const { hasFrenchLanguage, hasItalianLanguage, isGermanSong, isStressSong, isRtlSong } = lineCtx;
    const looked = noteLookups(lookupsFor(lineLanguages), notes);
    const findSavedEntry = looked.saved as (word: string) => WordEntry | undefined;
    const findWordEntry = looked.entry as (word: string) => WordEntry | undefined;
    const isIgnoredWord = (word: string, _language: string) => looked.ignored(word);
    const isListed = looked.listed;
    const isPicked = looked.picked;
    const gapEntry = looked.gap as (word: string) => WordEntry | undefined;
    const compoundPartsOf = looked.compound as (word: string) => ReturnType<typeof getCompoundParts>;
    const savedSplitPhrases = looked.splits() as string[];
    // A line not drawn again keeps its handlers, so they call the latest ones
    const handleWordPress = (...args: Parameters<typeof pressHandlersRef.current.handleWordPress>) =>
      pressHandlersRef.current.handleWordPress(...args);
    const selectPhrase = (...args: Parameters<typeof pressHandlersRef.current.selectPhrase>) =>
      pressHandlersRef.current.selectPhrase(...args);
    // An ignored line, e.g. English lines in a Portuguese song, is plain muted text: hold it to unignore
    if (ignoredLineSet.has(lineIgnoreKey(text))) {
      return (
        <Text
          onLongPress={() => setHeldLine(lineIndex)}
          style={{ fontSize, lineHeight: fontSize * 1.6, color: Colors.textMuted }}
        >
          {text}
        </Text>
      );
    }
    // CJK scripts do not separate words with spaces, so each CJK character is a selectable token, joined
    // back into a word when the characters are a saved word, or the word being selected, e.g. 二人
    // Words written apart join into a saved or selected phrase the same way, e.g. "give up" or yêu thương
    const isSelectedLine = lineIndex === selectedLineIndex;
    const isWord = (candidate: string) => (isSelectedLine && candidate === selectedWord) || !!findSavedEntry(candidate);
    const cjkGrouped = groupCjkTokens(splitLyricTokens(text), isWord);
    const spaced = groupSpacedWords(cjkGrouped, isWord);
    // A phrase can start after an elided start, e.g. aurai l'air of j'aurai l'air
    const textWords = hasFrenchLanguage || hasItalianLanguage ? splitElidedPhraseStarts(spaced, isWord) : spaced;
    const occurrenceMap: Record<number, number> = {};
    const wordCountMap: Record<string, number> = {};
    // How many times each elided start, e.g. j', has come up so far in the line
    const elidedStartCounts: Record<string, number> = {};
    // Where each token ends in the line, so a grown selection knows which occurrence it is
    const tokenEnds: number[] = [];
    let offset = 0;
    textWords.forEach((w, i) => {
      offset += w.length;
      tokenEnds[i] = offset;
      if (!w.trim()) return;
      const cleaned = cleanLyricWord(w);
      if (cleaned) {
        wordCountMap[cleaned.toLowerCase()] = (wordCountMap[cleaned.toLowerCase()] || 0) + 1;
        occurrenceMap[i] = wordCountMap[cleaned.toLowerCase()];
      }
    });
    // Words of a phrase that sit apart, e.g. hört and auf of hört … auf, show and select as the phrase
    const wordOccurrences = { ...occurrenceMap };
    const splitParts = new Map<number, { phrase: string; part: number }>();
    const splitPartCounts = new Map<string, number>();
    const splitCandidates = isSelectedLine && selectedWord && isSplitPhrase(selectedWord) ? [selectedWord, ...savedSplitPhrases] : savedSplitPhrases;
    for (const hit of splitCandidates.length ? findSplitPhrases(textWords, splitCandidates) : []) {
      hit.indices.forEach((index, part) => {
        splitParts.set(index, { phrase: hit.phrase, part });
        splitPartCounts.set(hit.phrase, hit.indices.length);
        occurrenceMap[index] = hit.occurrence;
      });
    }
    // Dragging across words selects them as one, Chinese, Japanese or Thai characters as a word, e.g. 二人,
    // others as a phrase, e.g. "give up". Vertical drags fall through to scrolling
    const rects = (wordRectsRef.current[lineIndex] ??= []);
    const onWordLayout = (i: number) => (event: LayoutChangeEvent) => {
      rects[i] = event.nativeEvent.layout;
    };
    const wordAt = (x: number, y: number) =>
      findWordIndex(textWords.map((w, i) => (w.trim() && cleanLyricWord(w) ? rects[i] : undefined)), x, y);
    const dragTo = (x: number, y: number) => {
      const end = wordAt(x, y);
      return end < 0 ? null : draggedPhrase(textWords, dragStartRef.current, end);
    };
    const isDragged = (i: number) => dragRange?.lineIndex === lineIndex && i >= dragRange.from && i <= dragRange.to;
    const drag = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-8, 8])
      .failOffsetY([-12, 12])
      .onStart((event) => {
        dragStartRef.current = wordAt(event.x - event.translationX, event.y - event.translationY);
        if (dragStartRef.current < 0) return;
        // A drag starting on the rest of an elided word, e.g. aurai of j'aurai, leaves the start out
        dragCutRef.current = 0;
        const startToken = textWords[dragStartRef.current];
        const startRect = rects[dragStartRef.current];
        const startCut = startToken.search(/['’]/) + 1;
        if (startRect && startCut > 0 && startCut < startToken.length && hasContractedPrefix(cleanLyricWord(startToken).replace(/’/g, "'"))) {
          const x = event.x - event.translationX;
          if (x > startRect.x + startRect.width * (startCut / startToken.length)) dragCutRef.current = startCut;
        }
        const range = dragTo(event.x, event.y);
        if (range) setDragRange({ lineIndex, from: range.from, to: range.to });
      })
      .onUpdate((event) => {
        if (dragStartRef.current < 0) return;
        const range = dragTo(event.x, event.y);
        if (range) setDragRange((prev) =>
          prev?.from === range.from && prev.to === range.to ? prev : { lineIndex, from: range.from, to: range.to });
      })
      .onEnd((event) => {
        if (dragStartRef.current < 0) return;
        const range = dragTo(event.x, event.y) ?? draggedPhrase(textWords, dragStartRef.current, dragStartRef.current);
        if (range.from === range.to) handleWordPress(textWords[range.from], text, lineIndex, occurrenceMap[range.from] || 1);
        else if (markMode) {
          for (let j = range.from; j <= range.to; j++) pickWord(textWords[j], text, lineIndex, occurrenceMap[j] || 1, false);
        } else if (isTappableLyric(range.word)) {
          const cut = dragStartRef.current === range.from ? dragCutRef.current : 0;
          const tokens = textWords.slice(range.from, range.to + 1);
          tokens[0] = tokens[0].slice(cut);
          // A drag ending on the start of an elided word, e.g. j' of j'aurai, leaves the rest out
          const endToken = tokens[tokens.length - 1];
          const endRect = rects[range.to];
          const endCut = endToken.search(/['’]/) + 1;
          let endTrim = 0;
          if (tokens.length > 1 && dragStartRef.current === range.from && endRect && endCut > 0 && endCut < endToken.length &&
              hasContractedPrefix(cleanLyricWord(endToken).replace(/’/g, "'")) &&
              event.x < endRect.x + endRect.width * (endCut / endToken.length)) {
            endTrim = endToken.length - endCut;
            tokens[tokens.length - 1] = endToken.slice(0, endCut);
          }
          const words = tokens.map(cleanLyricWord).filter(Boolean);
          const start = tokenEnds[range.from] - textWords[range.from].length + cut;
          selectPhrase(cut || endTrim ? cleanLyricWord(tokens.join('')) : range.word, text, lineIndex, tokenEnds[range.to] - endTrim, { words, start });
        }
      })
      .onFinalize(() => {
        dragStartRef.current = -1;
        setDragRange(null);
      });
    // A multilingual song's line starts with its main language's flag, and a run of words in another of the
    // song's languages is bracketed by small raised flags of it (LYR-70)
    const flagsOn = showLineFlags && isMultilingualSong(song);
    const flagRuns = flagsOn
      ? lineFlagRuns(textWords.map((w) => {
          const cleaned = w.trim() ? cleanLyricWord(w) : '';
          return cleaned ? (wordLanguagesOf(text, cleaned) ?? lineLanguages)?.[0] : undefined;
        }), lineLanguages?.[0])
      : lineFlagRuns([], undefined);
    const lineFlag = flagsOn && lineLanguages?.[0] ? getFlagForLanguage(lineLanguages[0]) : undefined;
    return (
      <GestureDetector gesture={drag}>
      <View
        style={{
          flexDirection: isRtlSong !== !!I18nManager.isRTL ? 'row-reverse' : 'row',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          rowGap: wideWordSpacing ? fontSize * 0.4 : 0,
        }}
      >
        {!!lineFlag && <Text style={[styles.lineFlag, { fontSize: fontSize - 4, lineHeight: fontSize * 1.6 }]}>{lineFlag}</Text>}
        {textWords.map((word, i) => {
          const runStart = flagRuns.starts.get(i);
          const runEnd = flagRuns.ends.get(i);
          // A run's flags wrap together with their word, so a flag is never left alone at the end of a line
          if (!runStart && !runEnd) return <React.Fragment key={i}>{renderWord(word, i)}</React.Fragment>;
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              {!!runStart && <Text style={[styles.runFlag, runFlagBox(fontSize)]}>{getFlagForLanguage(runStart)}</Text>}
              {renderWord(word, i)}
              {!!runEnd && <Text style={[styles.runFlag, runFlagBox(fontSize)]}>{getFlagForLanguage(runEnd)}</Text>}
            </View>
          );
        })}
      </View>
      </GestureDetector>
    );
    function renderWord(word: string, i: number) {
          if (!word.trim()) {
            // Wide spacing: more room between words, so a tap lands on the one meant
            return (
              <Text key={i} style={{ fontSize, lineHeight: fontSize * 1.6, marginHorizontal: wideWordSpacing ? fontSize * 0.3 : 0 }}>
                {word}
              </Text>
            );
          }

          const split = splitParts.get(i);
          const cleanedWord = split?.phrase ?? cleanLyricWord(word);
          // Tapping a part of a selected phrase whose words sit apart selects the word on its own
          const single = split ? { word, occurrence: wordOccurrences[i] || 1 } : undefined;

          // A phrase like "tout à fait" shows whole, as saved or being selected
          const isPhrase = cleanedWord.includes(' ');
          const hasContractedPrefixWord = !isPhrase && hasContractedPrefix(cleanedWord);

          // Check if this word should be split for elision rendering (e.g., l'essence → l' + essence, dell'umanità → dell' + umanità),
          // unless the whole word is saved (e.g., c'est)
          const elisionParts = cleanedWord && hasContractedPrefixWord && (hasFrenchLanguage || hasItalianLanguage) && !findWordEntry(cleanedWord)
            ? splitElisionParts(cleanedWord)
            : null;

          if (elisionParts && elisionParts.length > 1) {
            // Compute display parts by splitting the original text to match the cleaned parts
            // The punctuation around the word stays uncolored, e.g. the comma in l'amour,
            const { leading, trailing } = splitEdgePunctuation(word);
            const cleanStart = leading.length;
            const cleanEnd = word.length - trailing.length;

            const displayParts = elisionDisplayParts(cleanedWord, word.slice(cleanStart, cleanEnd))?.display ?? elisionParts;

            const isElisionIgnored = isIgnoredWord(cleanedWord, lineLanguages?.[0] || 'unknown');
            const partEntries = elisionParts.map(part =>
              part ? findWordEntry(part) ?? null : null
            );

            const mainEntry = [...partEntries].reverse().find(e => e !== null) || null;

            const ctx = mainEntry ? findWordContext(mainEntry, text, occurrenceMap[i] || 1) : null;

            // Known words go without IPA and emoji
            const quiet = quietKnownWords && mainEntry?.masteryLevel === 'Known';
            let displayContent = '';
            if (showIpa && mainEntry && !quiet) {
              // Every saved part adds its own IPA, e.g. n' (/n‿/) and passe (/pas/) read /n‿pas/
              const partIpas = partEntries.map((entry, pi) => {
                if (!entry || (pi < partEntries.length - 1 && quietKnownWords && entry.masteryLevel === 'Known')) return '';
                const value = pi === partEntries.length - 1
                  ? formIpa(entry, cleanedWord) || ctx?.ipa || entry.pronunciation
                  : formIpa(entry, elisionParts[pi]) || entry.pronunciation;
                return value ? formatIpa(value, false) : '';
              }).filter(Boolean);
              const fallback = formIpa(mainEntry, cleanedWord) || ctx?.ipa || mainEntry.pronunciation;
              if (partIpas.length > 1) displayContent = formatIpa(partIpas.join(''), showIpaBrackets);
              else if (fallback) displayContent = formatIpa(fallback, showIpaBrackets);
            }

            const contextEmoji = ctx?.emoji;
            const globalEmoji = mainEntry?.emoji;
            const effectiveEmoji = contextEmoji || globalEmoji;
            const shouldShowEmoji = showEmoji && mainEntry && !quiet && effectiveEmoji &&
              effectiveEmoji !== getFlagForLanguage(mainEntry.language);

            // Every saved part adds its own meaning, e.g. j' (I) and te (you) read "I you"
            const meaningText = showMeaning && mainEntry && !quiet
              ? (() => {
                  const partMeanings = partEntries.map((entry, pi) => {
                    if (!entry) return '';
                    if (pi < partEntries.length - 1 && quietKnownWords && entry.masteryLevel === 'Known') return '';
                    const partCtx = entry === mainEntry ? ctx : findWordContext(entry, text, occurrenceMap[i] || 1);
                    return meaningAbove(entry, partCtx, fittingMeaning(entry, partCtx, lineIndex));
                  });
                  return (hasFrenchLanguage ? orderElisionMeanings(elisionParts, partMeanings) : partMeanings).filter(Boolean).join(' ');
                })()
              : '';

            // The start is saved but the rest isn't yet (s' of s'amarrer): its meaning and IPA sit over the start, not centered
            const startOnly = onlyStartSaved(partEntries);

            return (
              <View key={i} onLayout={onWordLayout(i)} style={{ alignItems: 'center' }}>
                <View style={[styles.annotationSpace, startOnly && { alignSelf: 'flex-start' }]}>
                  {shouldShowEmoji && (
                    <Text style={styles.wordAnnotation}>
                      {effectiveEmoji}
                    </Text>
                  )}
                  {(!!meaningText || !!displayContent) && (
                    <View style={[styles.annotationStack, startOnly && { alignItems: 'flex-start' }, { paddingHorizontal: annotationGap }]}>
                      {!!meaningText && (
                        <Text style={styles.wordAnnotation}>
                          {meaningText}
                        </Text>
                      )}
                      {!!displayContent && (
                        <Text style={styles.wordAnnotation}>
                          {displayContent}
                        </Text>
                      )}
                    </View>
                  )}
                </View>
                <Text style={{ fontSize, lineHeight: fontSize * 1.6, color: Colors.text }}>
                  {leading}
                  {elisionParts.map((part, pi) => {
                    const partEntry = partEntries[pi];
                    // The start of the word, e.g. j', is selected on its own; the rest selects the whole word
                    const isElidedStart = true;
                    const startOccurrence = isElidedStart ? (elidedStartCounts[part.toLowerCase()] = (elidedStartCounts[part.toLowerCase()] || 0) + 1) : 0;
                    const isStartSelected = isElidedStart && !!selectedWord && part.toLowerCase() === selectedWord.toLowerCase() &&
                      lineIndex === selectedLineIndex && startOccurrence === selectedOccurrence;
                    const isPartSelected = (selectedWord && cleanedWord.toLowerCase() === selectedWord.toLowerCase()) || isStartSelected;
                    const isPartActiveOccurrence = isStartSelected ||
                      (isPartSelected && lineIndex === selectedLineIndex && (occurrenceMap[i] || 1) === selectedOccurrence);
                    // Picking words to mark picks a word like c'est, I'm or l'envers whole, not its parts
                    const isPartMarked = markMode && !!cleanedWord && isPicked(cleanedWord.toLowerCase());
                    const partColor = isPartSelected || isDragged(i) || isPartMarked
                      ? Colors.primary
                      : isElisionIgnored
                      ? Colors.textMuted
                      : highlightNewWords
                      ? (partEntry || isListed(part) ? Colors.textMuted : Colors.text)
                      : (showMasteryLevelColors && partEntry?.masteryLevel)
                        ? getMasteryLevelColor(partEntry.masteryLevel)
                        : showMasteryLevelColors && !partEntry && isListed(part)
                        ? getMasteryLevelColor('Known')
                        : Colors.text;
                    const displayPart = displayParts[pi] || part;
                    return (
                      <Text
                        key={pi}
                        onPress={() => isElidedStart && !markMode
                          ? handleWordPress(part, text, lineIndex, startOccurrence)
                          : handleWordPress(word, text, lineIndex, occurrenceMap[i] || 1)}
                        onLongPress={() => setHeldLine(lineIndex)}
                        style={{
                          color: partColor,
                          fontWeight: isPartActiveOccurrence ? '700' : '400',
                          fontSize,
                          lineHeight: fontSize * 1.6,
                        }}
                      >
                        {displayPart}
                      </Text>
                    );
                  })}
                  {trailing}
                </Text>
              </View>
            );
          }

          // Standard rendering for non-elision words
          const wordEntry = cleanedWord ? findSavedEntry(cleanedWord) ?? null : null;

          const isSelected = selectedWord && cleanedWord.toLowerCase() === selectedWord.toLowerCase();
          const isActiveOccurrence = isSelected && lineIndex === selectedLineIndex && (occurrenceMap[i] || 1) === selectedOccurrence;

          const wordCtx = wordEntry ? findWordContext(wordEntry, text, occurrenceMap[i] || 1) : null;

          // Known words go without IPA and emoji, unless tapped. A phrase whose words sit apart shows its emoji
          // over its first word only, and each word its own IPA
          const knownQuiet = quietKnownWords && wordEntry?.masteryLevel === 'Known' && !isActiveOccurrence;
          const quiet = knownQuiet || !!split?.part;
          let displayContent = '';
          if (showIpa && split) {
            // Each word of a phrase whose words sit apart shows its own IPA, as any word does
            const ownWord = cleanLyricWord(word);
            const ownEntry = ownWord ? findSavedEntry(ownWord) ?? null : null;
            const ownQuiet = quietKnownWords && ownEntry?.masteryLevel === 'Known' && !isActiveOccurrence;
            if (ownEntry && !ownQuiet) {
              const ownCtx = findWordContext(ownEntry, text, wordOccurrences[i] || 1);
              const ownIpa = formIpa(ownEntry, ownWord) || ownCtx?.ipa || ownEntry.pronunciation;
              if (ownIpa) displayContent = formatIpa(ownIpa, showIpaBrackets);
            }
          } else if (showIpa && wordEntry && !quiet) {
            const ipaValue = formIpa(wordEntry, cleanedWord) || wordCtx?.ipa || wordEntry.pronunciation;
            if (ipaValue) {
              displayContent = formatIpa(ipaValue, showIpaBrackets);
            }
          }

          const contextEmoji = wordCtx?.emoji;
          const globalEmoji = wordEntry?.emoji;
          let effectiveEmoji = contextEmoji || globalEmoji;
          let shouldShowEmoji = showEmoji && wordEntry && !quiet && effectiveEmoji &&
            effectiveEmoji !== getFlagForLanguage(wordEntry.language);

          const isIgnored = !!cleanedWord && isIgnoredWord(cleanedWord, lineLanguages?.[0] || 'unknown');
          // Ignored words show their IPA too, so the lyrics read the same all through
          const ipaKept = isIgnored;
          // A word on the known list reads like a saved Known word: its color, and no IPA when known words go quiet
          const listed = !wordEntry && !isIgnored && !!cleanedWord && !isPhrase && isListed(cleanedWord);

          const compoundParts = !wordEntry && !isIgnored && isGermanSong && cleanedWord && !isPhrase
            ? compoundPartsOf(cleanedWord)
            : null;
          const compoundStart = compoundParts ? word.indexOf(cleanedWord) : -1;
          const compoundEntries = compoundParts?.map((part) => findWordEntry(part.lemma));

          // A split compound shows its parts' IPA joined, e.g. Liebesbrief -> /ˈliːbəsbʁiːf/,
          if (showIpa && compoundParts && compoundEntries) {
            const compoundIpa = joinCompoundIpa(
              compoundParts,
              compoundEntries.map((entry) => entry && firstIpa(findWordContext(entry, text)?.ipa || entry.pronunciation))
            );
            if (compoundIpa) displayContent = formatIpa(compoundIpa, showIpaBrackets);
          }

          // and its parts' emojis side by side, e.g. Liebesbrief -> 💕✉️ (parts without one are skipped)
          if (showEmoji && compoundParts && compoundEntries) {
            const compoundEmoji = compoundEntries
              .map((entry) => {
                const emoji = entry && (findWordContext(entry, text)?.emoji || entry.emoji);
                return emoji && emoji !== getFlagForLanguage(entry.language) ? emoji : '';
              })
              .join('');
            if (compoundEmoji) {
              effectiveEmoji = compoundEmoji;
              shouldShowEmoji = true;
            }
          }

          // A new word shows the IPA preloaded for it, in white like any word not saved, without saving it
          if (showIpa && !displayContent && !wordEntry && (!isIgnored || ipaKept) && !(listed && quietKnownWords && !isActiveOccurrence) && !split && !isPhrase && cleanedWord) {
            const preloaded = getPreloadedIpa((wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0], cleanedWord);
            if (preloaded) displayContent = formatIpa(preloaded, showIpaBrackets);
          }

          const gap = !compoundParts && !split ? gapEntry(cleanedWord) : undefined;
          if (gap) {
            const isGapSelected = isActiveOccurrence;
            return (
              <View key={i} style={{ alignItems: 'center' }}>
                <View style={styles.annotationSpace} />
                <Text
                  onPress={() => {
                    setGapTarget({ entryId: gap.id, lineIndex, occurrence: occurrenceMap[i] || 1 });
                    handleWordPress(word, text, lineIndex, occurrenceMap[i] || 1);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Gap to fill in"
                  style={[styles.gap, isGapSelected && styles.gapSelected, { fontSize, lineHeight: fontSize * 1.6 }]}
                >
                  {GAP}
                </Text>
              </View>
            );
          }

          const edgePunctuation = splitEdgePunctuation(word);
          // A saved Russian or Ukrainian word shows its stress from its IPA, e.g. любо́вь
          const stressIpa = firstIpa((wordEntry && formIpa(wordEntry, cleanedWord)) || wordCtx?.ipa || wordEntry?.pronunciation);
          const stressedWord = isStressSong && showIpa && stressIpa && wordEntry &&
            removeStressMarks(cleanedWord.toLowerCase()) === removeStressMarks(wordEntry.word.toLowerCase())
            ? addStressMark(edgePunctuation.core, stressIpa)
            : edgePunctuation.core;
          const isMarked = markMode && !!cleanedWord && isPicked(cleanedWord.toLowerCase());
          const wordColor = isSelected || isDragged(i) || isMarked
            ? Colors.primary
            : isIgnored
              ? Colors.textMuted
              : highlightNewWords
              // Only the words left to learn stand out
              ? (wordEntry || listed ? Colors.textMuted : Colors.text)
              : (showMasteryLevelColors && wordEntry?.masteryLevel)
              ? getMasteryLevelColor(wordEntry.masteryLevel)
              : showMasteryLevelColors && listed
              ? getMasteryLevelColor('Known')
              : Colors.text;

          // A phrase written apart, e.g. viel zu viel, with no IPA of its own shows each of its words' own IPA
          if (isPhrase && showIpa && !split && !displayContent && !compoundParts) {
            const phraseWordList = edgePunctuation.core.split(/\s+/).filter(Boolean);
            const ownIpas = phraseWordList.map((pw) => {
              const ownWord = cleanLyricWord(pw);
              const ownEntry = ownWord ? findSavedEntry(ownWord) ?? null : null;
              if (!ownEntry || (quietKnownWords && ownEntry.masteryLevel === 'Known' && !isActiveOccurrence)) return '';
              const ownIpa = formIpa(ownEntry, ownWord) || findWordContext(ownEntry, text)?.ipa || ownEntry.pronunciation;
              return ownIpa ? formatIpa(ownIpa, showIpaBrackets) : '';
            });
            if (ownIpas.some(Boolean)) {
              const phraseStyle = [
                {
                  color: wordColor,
                  fontWeight: isActiveOccurrence ? ('700' as const) : ('400' as const),
                  fontSize,
                  lineHeight: fontSize * 1.6,
                },
                !!wordEntry && {
                  textDecorationLine: 'underline' as const,
                  textDecorationStyle: 'solid' as const,
                  textDecorationColor: wordColor,
                },
              ];
              return (
                <View key={i} onLayout={onWordLayout(i)} style={{ flexDirection: 'row' }}>
                  {phraseWordList.map((pw, pi) => (
                    <View key={pi} style={{ alignItems: 'center' }}>
                      <View style={styles.annotationSpace}>
                        {!!ownIpas[pi] && <Text style={styles.wordAnnotation}>{ownIpas[pi]}</Text>}
                      </View>
                      <Text
                        onPress={() => handleWordPress(word, text, lineIndex, occurrenceMap[i] || 1, single)}
                        onLongPress={() => setHeldLine(lineIndex)}
                        style={{ fontSize, lineHeight: fontSize * 1.6, color: Colors.text }}
                      >
                        {pi === 0 && renderEdge(edgePunctuation.leading, wordColor, fontSize)}
                        <Text style={phraseStyle}>{pw}</Text>
                        {pi < phraseWordList.length - 1 && <Text style={phraseStyle}>{' '}</Text>}
                        {pi === phraseWordList.length - 1 && renderEdge(edgePunctuation.trailing, wordColor, fontSize)}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            }
          }

          // Japanese characters keep no empty space above them, so a line with nothing to show
          // above it stays as tight as the lyrics themselves
          const isLoadingWord = !displayContent && !!cleanedWord && (
            loadingWords.has(loadingWordKey(cleanedWord, lineIndex, occurrenceMap[i] || 1)) ||
            (showIpa && !wordEntry && (!isIgnored || ipaKept) && !split && !isPhrase &&
              preloadPendingRef.current.has(preloadKey((wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0], cleanedWord))));
          // A phrase whose words sit apart shares its meaning among them: "feel like" reads feel over komm, like over vor
          const savedMeaning = showMeaning && wordEntry && !knownQuiet ? meaningAbove(wordEntry, wordCtx, fittingMeaning(wordEntry, wordCtx, lineIndex)) : '';
          // A word not saved yet shows the meaning read with its IPA that its line's translation has, e.g. ancora -> still
          const fullMeaning = savedMeaning || (
            showMeaning && !wordEntry && !isIgnored && !listed && !split && !isPhrase && !compoundParts && cleanedWord
              ? unsavedMeaningAbove(getPreloadedWord((wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0], cleanedWord)?.definitions, lineTranslation)
              : ''
          );
          const meaningText = split
            ? splitPhraseMeaning(fullMeaning, split.part, splitPartCounts.get(split.phrase) ?? 1)
            : quiet ? '' : fullMeaning;
          const hasAnnotation = !!shouldShowEmoji || !!displayContent || !!meaningText || isLoadingWord;
          const keepAnnotationSpace = hasAnnotation || !isCjkWord(word);

          return (
            <View key={i} onLayout={onWordLayout(i)} style={{ alignItems: 'center' }}>
              {keepAnnotationSpace && (
                <View style={styles.annotationSpace}>
                  {shouldShowEmoji && (
                    <Text style={styles.wordAnnotation}>
                      {effectiveEmoji}
                    </Text>
                  )}
                  {(!!meaningText || !!displayContent) && (
                    <View style={[styles.annotationStack, { paddingHorizontal: annotationGap }]}>
                      {!!meaningText && (
                        <Text style={styles.wordAnnotation}>
                          {meaningText}
                        </Text>
                      )}
                      {!!displayContent && (
                        <Text style={styles.wordAnnotation}>
                          {displayContent}
                        </Text>
                      )}
                    </View>
                  )}
                  {isLoadingWord && (
                    <ActivityIndicator size={10} color={Colors.textSecondary} accessibilityLabel="Loading IPA" />
                  )}
                </View>
              )}
              <Text
                onPress={() => handleWordPress(split ? split.phrase : word, text, lineIndex, occurrenceMap[i] || 1, single)}
                onLongPress={() => setHeldLine(lineIndex)}
                style={{
                  fontSize,
                  lineHeight: fontSize * 1.6,
                  color: Colors.text,
                  fontWeight: isActiveOccurrence ? '700' : '400',
                }}
              >
                {compoundParts && compoundStart >= 0 ? (
                  <>
                    {word.slice(0, compoundStart)}
                    {compoundParts.map((part, pi) => {
                      const partEntry = compoundEntries?.[pi];
                      const partColor = isSelected || isDragged(i) || isMarked
                        ? Colors.primary
                        : highlightNewWords
                        ? (partEntry ? Colors.textMuted : Colors.text)
                        : (showMasteryLevelColors && partEntry?.masteryLevel)
                          ? getMasteryLevelColor(partEntry.masteryLevel)
                          : Colors.text;
                      return (
                        <React.Fragment key={pi}>
                          <Text
                            style={{
                              color: partColor,
                              fontWeight: isActiveOccurrence ? '700' : '400',
                              fontSize,
                              lineHeight: fontSize * 1.6,
                            }}
                          >
                            {part.text}{part.after}
                          </Text>
                        </React.Fragment>
                      );
                    })}
                    {word.slice(compoundStart + cleanedWord.length)}
                  </>
                ) : (
                  // The punctuation around the word takes its color, e.g. the brackets in (Amore) and the question mark in mich?
                  <>
                    {renderEdge(edgePunctuation.leading, wordColor, fontSize)}
                    <Text
                      style={[
                        {
                          color: wordColor,
                          fontWeight: isActiveOccurrence ? '700' : '400',
                          fontSize,
                          lineHeight: fontSize * 1.6,
                        },
                        // A saved phrase, from this song or another, reads as one: tout à fait
                        isPhrase && !!wordEntry && {
                          textDecorationLine: 'underline',
                          textDecorationStyle: 'solid',
                          textDecorationColor: wordColor,
                        },
                      ]}
                    >
                      {stressedWord}
                    </Text>
                    {renderEdge(edgePunctuation.trailing, wordColor, fontSize)}
                  </>
                )}
              </Text>
            </View>
          );
    }
  }, [ctxFor, lineLanguagesOf, wordLanguagesOf, lookupsFor, drawAllLines, showLineFlags]);

  // A number per line that changes when the line has to be drawn again: all of them when anything but the
  // words changes, else only for the lines whose lookups now get other answers
  const lineVersionsRef = useRef<{ drawAll: object; versions: number[] }>({ drawAll: drawAllLines, versions: [] });
  const lineVersions = useMemo(() => {
    const prev = lineVersionsRef.current;
    const drawAll = prev.drawAll !== drawAllLines;
    if (drawAll) lineLookupsRef.current.clear();
    const versions = lines.map((_, i) => {
      const version = prev.versions[i] ?? 0;
      if (drawAll) return version + 1;
      const byText = lineLookupsRef.current.get(i);
      if (!byText) return version;
      for (const [text, notes] of byText) if (!sameLookups(lookupsFor(lineLanguagesOf(text)), notes)) return version + 1;
      return version;
    });
    lineVersionsRef.current = { drawAll: drawAllLines, versions };
    return versions;
  }, [lookupsFor, lineLanguagesOf, drawAllLines, lines]);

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
  const translationLineOf = (languages?: string[]) =>
    selectedLineIndex !== null && lines[selectedLineIndex]
      ? lines[selectedLineIndex].translations
          .filter((tl) => tl.show && !isRomanized(tl.language) && (!languages || languages.includes(tl.key)))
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
  const selectedWordIgnored = !!selectedWord && !!songLanguage && isIgnoredWord(selectedWord, songLanguage);
  // The tapped word whose meaning and IPA are still being fetched, so its card shows them loading
  const [fetchingWord, setFetchingWord] = useState<string | null>(null);
  // The word a tap just saved, whose card keeps showing Saved until another word is tapped or the card closes
  const [justSavedWord, setJustSavedWord] = useState<string | null>(null);
  useEffect(() => {
    setJustSavedWord(null);
  }, [selectedWord]);
  useEffect(() => {
    if (!selectedWord || selectedWordSaved || selectedWordIgnored || !songLanguage || !song) return;
    // An elided word, e.g. j'vois or l'abîme, isn't saved whole: its parts are tapped and saved on their own
    if (elidedStartsOf(selectedWord).length > 1) return;
    const job = { word: selectedWord, cancelled: false };
    wordFetchRef.current = job;
    const loadingKey = loadingWordKey(selectedWord, selectedLineIndex, selectedOccurrence);
    setLoadingWords((keys) => new Set(keys).add(loadingKey));
    const doneLoading = () => setLoadingWords((keys) => {
      if (!keys.has(loadingKey)) return keys;
      const next = new Set(keys);
      next.delete(loadingKey);
      return next;
    });
    const stillSelected = () => selectedWordRef.current === job.word;
    setFetchingWord(selectedWord);
    // A word Wiktionary doesn't have is saved as what it's about: a Korean word without its particles,
    // e.g. 너 for 너를, or a Spanish or Portuguese verb without its pronouns, e.g. amar for amarte
    const baseWord = (isKoreanSong ? getKoreanStem(selectedWord, { loose: true }) : null) ??
      getRomanceBaseWord(selectedWord, activeLanguages, { loose: true });
    // A song in several languages, e.g. German then French, has each word looked up in the first language that
    // has it, and the word is saved in that language
    let wordLanguage = songLanguage;
    const lookUp = (word: string, language = wordLanguage) => {
      const cached = preloaded(word, language);
      if (cached) return Promise.resolve(cached);
      return Promise.all([getWiktionaryDefinitions(word, language), getWiktionaryPronunciation(word, language)])
        .then(([definitions, pronunciation]) => ({ word, definitions, pronunciation }));
    };
    // What Learn preloaded for the word is used as it is, not asked of Wiktionary again
    const preloaded = (word: string, language?: string) => {
      const cached = getFreshPreloadedWord(songLanguage, word);
      if (!cached || (!cached.ipa && !cached.definitions?.length)) return undefined;
      if (language && !isSameLanguage(cached.language ?? songLanguage, language)) return undefined;
      return {
        word,
        definitions: cached.definitions?.length ? cached.definitions : null,
        // No recordings cached: the saved word's card fetches them, as when Wiktionary gave no answer
        pronunciation: { ipa: cached.ipa ? [cached.ipa] : [], audio: undefined as unknown as [] },
        language: cached.language ?? songLanguage,
      };
    };
    const lookUpInSongLanguages = async (word: string) => {
      const cached = preloaded(word);
      if (cached) {
        wordLanguage = cached.language;
        return cached;
      }
      const languages = activeLanguages?.length ? activeLanguages : [songLanguage];
      let first: Awaited<ReturnType<typeof lookUp>> | undefined;
      for (const language of languages) {
        const found = await lookUp(word, language);
        first ??= found;
        if (found.definitions?.length || found.pronunciation?.ipa.length) {
          wordLanguage = language;
          return found;
        }
        if (job.cancelled) break;
      }
      return first!;
    };
    // A phrase whose words sit apart isn't a page on Wiktionary, e.g. hört … auf
    const firstLookUp = isSplitPhrase(selectedWord)
      ? Promise.resolve({ word: selectedWord, definitions: null, pronunciation: null })
      : lookUpInSongLanguages(selectedWord);
    // The phrase as Wiktionary has it, which it's saved as, with the phrase as written as a form
    let phraseForm: string | undefined;
    // A capitalized word opening a line is capitalized by the line, e.g. Dann, and one Wiktionary has
    // no entry for as written is saved lowercase; otherwise it's saved as written, e.g. a German noun
    const lowered = selectedWord.toLowerCase();
    const opensLine = !!selectedLine && selectedLine.replace(/^[^\p{L}\p{N}]+/u, '').startsWith(selectedWord) && selectedOccurrence === 1;
    firstLookUp.then(async (found) => {
      // The lowercase page is only asked about when it could be used: for a word opening a line, or one with no meaning
      if (lowered !== selectedWord && !isSplitPhrase(selectedWord) && !/\s/.test(selectedWord) && (opensLine || !found.definitions?.length)) {
        const asLower = await lookUp(lowered);
        if (asLower.definitions?.length) found = asLower;
      }
      if (baseWord && !found.definitions?.length) {
        const stemFound = await lookUp(baseWord);
        if (stemFound.definitions?.length) found = stemFound;
      }
      // A German word with its ending dropped, e.g. kauf' for kaufe or kaufen, or find for finde, is saved
      // as written with the meaning of its full form and that form's IPA without the ending
      if (!found.definitions?.length) {
        for (const candidate of clippedFullForms(selectedWord, wordLanguage)) {
          if (job.cancelled) break;
          const full = await lookUp(candidate);
          if (!full.definitions?.length) continue;
          const ipa = [full.pronunciation?.ipa[0], ...(full.pronunciation?.ipa.slice(1) ?? [])]
            .map((i) => (i ? (isGermanLanguage([wordLanguage]) ? clippedFormIpa(selectedWord, i) : i) : undefined)).find(Boolean);
          found = {
            word: selectedWord,
            definitions: full.definitions,
            pronunciation: { ...(full.pronunciation ?? { audio: [] }), ipa: ipa ? [ipa] : [], audio: [] },
          };
          break;
        }
      }
      // A phrase whose words sit apart, or a German verb with its particle, as Wiktionary has it:
      // aufhören for hört … auf or "hört auf", "turn off" for turn … off
      if (!found.definitions?.length && /\s/.test(selectedWord)) {
        for (const candidate of await phraseLookupWords(selectedWord, wordLanguage, isGermanLanguage([wordLanguage]))) {
          if (job.cancelled) break;
          const phraseFound = await lookUp(candidate);
          if (phraseFound.definitions?.length) {
            found = phraseFound;
            phraseForm = selectedWord;
            break;
          }
        }
      }
      return found;
    }).then(({ word: savedWord, definitions, pronunciation }) => {
      doneLoading();
      if (job.cancelled) return;
      setFetchingWord((word) => (word === job.word ? null : word));
      // Saved or ignored from elsewhere while it loaded in the background
      {
        const { words: savedWords, ignoredWords: ignored } = useStore.getState();
        // Ignored while it loaded, even with the word still selected: it isn't saved after all
        if (isWordIgnored(ignored, job.word, songLanguage)) return;
        if (!stillSelected() && findSavedWord(savedWords, savedWord, wordLanguage)) return;
      }
      // A phrase of two or more words, e.g. "give up", is saved only when Wiktionary has it; otherwise
      // its card stays unsaved for the NEW badge to save it
      if (/\s/.test(savedWord.trim()) && !definitions?.length) return;
      const answer = definitions?.length ? pickDefinition(definitions, selectedTranslationLine) ?? definitions[0].text : undefined;
      const context: WordContext = {
        context: selectedLine ?? '',
        definition: answer,
        partOfSpeech: answer ? normalizePartOfSpeech(definitions!.find((d) => d.text === answer)?.partOfSpeech) : undefined,
        songId: song.id,
        songName: song.songName,
        translation: selectedTranslationLine || undefined,
        fromSong: !!selectedLine,
        occurrence: selectedOccurrence,
      };
      // Without Wiktionary's answer the saved word's card fetches the IPA and recordings itself
      if (stillSelected()) {
        autoSavedWordRef.current = savedWord;
        markAutoSaved(savedWord, wordLanguage);
      }
      const { updateWordEntry } = useStore.getState();
      const addForm = async () => {
        const entry = phraseForm && findSavedWord(useStore.getState().words, savedWord, wordLanguage);
        if (entry && phraseForm) await updateWordEntry(entry.id, { forms: [...(entry.forms ?? []), phraseForm] });
      };
      // A phrase's dictionary form saved before, e.g. aufhören, takes it as another form, keeping its level
      const saved = phraseForm ? findSavedWord(useStore.getState().words, savedWord, wordLanguage) : undefined;
      if (saved) {
        autoSavedWordRef.current = null;
        void updateWordEntry(saved.id, { contexts: [...saved.contexts, context] }).then(addForm).then(() => stillSelected() && setJustSavedWord(savedWord));
        return;
      }
      // A word on the known list, e.g. marked known from a vocabulary test, is saved at 100% and leaves the list
      const isListed = makeKnownListChecker(useStore.getState().knownLists);
      const listed = isListed(job.word, songLanguage) || isListed(savedWord, wordLanguage);
      void addOrUpdateWord(savedWord, wordLanguage, pronunciation?.ipa[0], [context], 'Seen', pronunciation?.audio)
        .then(async () => {
          if (!listed) return;
          // A word on the known list is known by meaning only: the other skills start from the beginning
          const entry = findSavedWord(useStore.getState().words, savedWord, wordLanguage);
          if (entry) await useStore.getState().setWordSkill(entry.id, 'meaning', 100);
          await useStore.getState().unlistKnownWords(wordLanguage, [job.word, savedWord]);
          if (!isSameLanguage(wordLanguage, songLanguage)) await useStore.getState().unlistKnownWords(songLanguage, [job.word]);
        })
        .then(addForm)
        .then(() => stillSelected() && setJustSavedWord(savedWord));
    }, doneLoading);
    // Tapping another word (or closing the card) lets it keep loading; the same word tapped again,
    // ignored or saved meanwhile stops it
    return () => {
      if (selectedWordRef.current === job.word) job.cancelled = true;
      if (job.cancelled) doneLoading();
      if (wordFetchRef.current === job) wordFetchRef.current = null;
      setFetchingWord(null);
    };
    // Saved once per tap, with the line it was tapped in
  }, [selectedWord, selectedWordSaved, selectedWordIgnored, songLanguage, selectedLineIndex, selectedOccurrence]);

  // Unsaved words in the lines on screen (and a screen's worth around them) have their IPA preloaded, so it shows
  // above them like a saved word's. Only the lookup is kept for the session: nothing is saved. Words are asked
  // five at a time in reading order, each once; saved, ignored and number words are left out
  const preloadQueueRef = useRef<{ key: string; word: string; lines: number[]; translation?: string; languages: string[] }[]>([]);
  const preloadActiveRef = useRef(0);
  const preloadPumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preloadRequestedRef = useRef(new Set<string>());
  const preloadDirtyRef = useRef(new Set<number>());
  const preloadFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preloadAliveRef = useRef(true);
  useEffect(() => {
    preloadAliveRef.current = true;
    return () => {
      preloadAliveRef.current = false;
      if (preloadFlushRef.current) clearTimeout(preloadFlushRef.current);
      if (preloadPumpTimerRef.current) clearTimeout(preloadPumpTimerRef.current);
    };
  }, []);
  const preloadSongLanguage = song?.originalLanguages?.[0];
  // Words looked up in earlier sessions show at once, and aren't asked again
  const [preloadCacheLoaded, setPreloadCacheLoaded] = useState(false);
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
    if (!preloadCacheLoaded || (!showIpa && !showMeaning) || !visibleRange || !preloadSongLanguage || !song) return;
    const language = preloadSongLanguage;
    const candidates = new Map<string, { key: string; word: string; lines: number[]; translation?: string; languages: string[] }>();
    // Top to bottom, and left to right within a line
    const order = lines.map((_, i) => i).filter((i) => i >= visibleRange.from && i <= visibleRange.to);
    for (const lineIndex of order) {
      if (isLineIgnored(song, lines[lineIndex].original)) continue;
      // A line set to another language looks its words up in that one
      const lineLangs = lineLanguagesOf(lines[lineIndex].original);
      const lineCtx = ctxFor(lineLangs);
      for (const token of splitLyricTokens(lines[lineIndex].original)) {
        if (!token.trim()) continue;
        const word = cleanLyricWord(token);
        // A word in another of the song's languages than the rest of its line, e.g. spaghetti in a French line
        const wordLangs = wordLanguagesOf(lines[lineIndex].original, word) ?? lineLangs;
        const lineLanguage = wordLangs?.[0] ?? language;
        if (!word || !isLyricWord(word) || /\p{N}/u.test(word) || word.includes(' ') || isCjkWord(word)) continue;
        // Elided words, e.g. l'essence, show their parts' IPA instead
        if ((lineCtx.hasFrenchLanguage || lineCtx.hasItalianLanguage) && hasContractedPrefix(word)) continue;
        if (lineCtx.findSavedEntry(word)) continue;
        // A known-list word shows no IPA while known words go quiet, so it needn't be looked up
        if (quietKnownWords && isListedWord(word, lineLanguage)) continue;
        const key = preloadKey(lineLanguage, word);
        if (hasPreloadedIpa(key) || preloadRequestedRef.current.has(key)) continue;
        const known = candidates.get(key);
        if (known) {
          if (!known.lines.includes(lineIndex)) known.lines.push(lineIndex);
        } else {
          // The line's translation, to pick the meaning it's about
          const translation = lines[lineIndex].translations
            .filter((tl) => !isRomanized(tl.language) && tl.text)
            .map((tl) => tl.text)
            .join(' / ');
          candidates.set(key, { key, word, lines: [lineIndex], translation: translation || undefined, languages: wordLangs?.length ? wordLangs : [lineLanguage] });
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
    const lookUpIn = async (word: string, wordLanguage: string, translation: string | undefined, fallbacks: boolean): Promise<PreloadedWord> => {
      const first = async (candidate: string) => (await getWiktionaryPronunciation(candidate, wordLanguage))?.ipa.find(Boolean);
      const [direct, definitions] = await Promise.all([
        first(word),
        getWiktionaryDefinitions(word, wordLanguage).catch(() => null),
      ]);
      let ipa = direct;
      // The slower guesses only when no language had the word as written
      if (fallbacks && !ipa) {
        for (const full of clippedFullForms(word, wordLanguage)) {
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
      const definition = definitions?.length ? pickDefinition(definitions, translation) ?? definitions[0].text : undefined;
      const partOfSpeech = definition ? normalizePartOfSpeech(definitions!.find((d) => d.text === definition)?.partOfSpeech) : undefined;
      return { ipa: ipa ?? '', definition, partOfSpeech, language: wordLanguage, definitions: definitions?.length ? definitions : undefined };
    };
    const lookUp = async (word: string, languages: string[], translation?: string): Promise<PreloadedWord> => {
      let firstFound: PreloadedWord | undefined;
      for (const fallbacks of [false, true]) {
        for (const wordLanguage of languages) {
          const found = await lookUpIn(word, wordLanguage, translation, fallbacks);
          firstFound ??= found;
          if (found.ipa || found.definition) return found;
        }
      }
      return firstFound ?? { ipa: '' };
    };
    const flushSoon = (delay: number) => {
      if (!preloadFlushRef.current) preloadFlushRef.current = setTimeout(flush, delay);
    };
    // Up to five words are looked up at once, in reading order, each starting a moment after the one before: a word's
    // spinner pops up as its lookup starts, and turns into its IPA when it's done
    const pump = () => {
      if (!preloadAliveRef.current || preloadPumpTimerRef.current) return;
      if (preloadActiveRef.current >= PRELOAD_BATCH) return;
      let job: { key: string; word: string; lines: number[]; translation?: string; languages: string[] } | undefined;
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
      lookUp(started.word, started.languages, started.translation).catch((): PreloadedWord => ({ ipa: '' })).then(({ ipa, definition, partOfSpeech, language, definitions }) => {
        // A failed or empty lookup is left empty, and not asked again this session
        setPreloadedWord(started.key, { ipa, definition, partOfSpeech, language, definitions });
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
  }, [preloadCacheLoaded, visibleRange, lines, showIpa, showMeaning, preloadSongLanguage, ignoredWords, words, quietKnownWords, isListedWord, song?.lineLanguages, wordLanguagesOf]);

  // A saved word tapped without any IPA, e.g. saved before IPA was fetched, gets it from Wiktionary
  // (including IPA put together from its etymology or inflected form). Only an empty IPA is filled
  const selectedWordEntry0 = selectedWord ? findSelectedEntry(selectedWord) ?? null : null;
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
        for (const candidate of clippedFullForms(entry.word, lookupLanguage)) {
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
  // takes it as a form, so the line shows it saved
  useEffect(() => {
    if (!selectedWord || !isSplitPhrase(selectedWord) || selectedWordSaved || !songLanguage) return;
    const together = findSavedWord(words, splitPhraseParts(selectedWord).join(' '), songLanguage);
    if (together) void useStore.getState().updateWordEntry(together.id, { forms: [...(together.forms ?? []), selectedWord] });
  }, [words, selectedWord, selectedWordSaved, songLanguage]);

  // Quiz mode is offered once every word in the song is saved (or ignored)
  // Lines whose words are all ignored have nothing to quiz
  const quizLines = useMemo(() => {
    return contentLines.filter((i) => {
      const text = lines[i]?.original ?? '';
      const found = lineWordsAt(text, () => false);
      // Each word of a mixed line is ignored in its own language (LYR-13)
      return !ignoredLineSet.has(lineIgnoreKey(text)) && (!found.length || !found.every((w) => isIgnoredWord(w.text, wordLanguagesOf(text, w.text)?.[0] || 'unknown')));
    });
  }, [contentLines, lines, isIgnoredWord, ignoredLineSet, wordLanguagesOf]);

  // Hooks below stay above the no-song return, so deleting the open song doesn't change their count
  const songReviewCount = useMemo(() => (song ? Math.min(songDueWords(song.id, words).length, SONG_REVIEW_SIZE) : 0), [song, words]);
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
  const [actionBarCollapsed, setActionBarCollapsed] = usePersistedState('@lyricsionary_learn_actionbar_collapsed', false, (v): v is boolean => typeof v === 'boolean');
  const [spotifyBarHidden, setSpotifyBarHidden] = usePersistedState('@lyricsionary_spotify_bar_hidden', false, (v): v is boolean => typeof v === 'boolean');
  // One level past the folded action bar: the header drops its flags and word count and puts its buttons beside the names
  const [headerCompact, setHeaderCompact] = usePersistedState('@lyricsionary_learn_header_compact', false, (v): v is boolean => typeof v === 'boolean');
  const revealMore = () => {
    if (headerCompact) setHeaderCompact(false);
    else if (actionBarCollapsed) setActionBarCollapsed(false);
    else if (spotifyBarHidden) setSpotifyBarHidden(false);
  };
  const [headerButtonsSize, setHeaderButtonsSize] = useState<{ width: number; height: number } | null>(null);
  const collapseMore = () => {
    if (!actionBarCollapsed) setActionBarCollapsed(true);
    else setHeaderCompact(true);
  };
  const headerSwipe = useSwipe(collapseMore, revealMore);
  const [markMenuOpen, setMarkMenuOpen] = useState(false);

  const excludedLanguages = useStore((s) => s.excludedLanguages);
  const allDueCount = useMemo(
    () => (hostedReview?.scope === 'song' ? dueWords(words, Date.now(), words).filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language)).length : 0),
    [hostedReview?.scope, words, excludedLanguages]
  );

  // Every due word, not just the opened song's (what the Words screen's review does)
  const reviewAllDue = () => {
    const excluded = useStore.getState().excludedLanguages;
    const ordered = orderDueWords(dueWords(words, Date.now(), words).filter((w) => canReview(w) && !isLanguageExcluded(excluded, w.language)), songs, words);
    const FIRST = 60;
    const totals: Record<string, number> = {};
    for (const w of ordered) totals[w.language] = (totals[w.language] ?? 0) + 1;
    const first = buildReviewItems(ordered.slice(0, FIRST), words, undefined, undefined, songs);
    if (!first.length) return;
    const key = startReview({ dueItems: first, dueTotals: totals });
    buildRestInBackground(key, ordered.slice(FIRST), words, songs);
  };
  // No song open: the Song | Quiz | Write switch still shows, Song off, with every due word for Quiz
  const noSongDue = useMemo(
    () => (song ? 0 : dueWords(words, Date.now(), words).filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language)).length),
    [!!song, words, excludedLanguages]
  );
  const [noSongIdle, setNoSongIdle] = useState(false);
  useEffect(() => {
    setNoSongIdle(false);
    if (song) return;
    // A song or review about to open shows instead of a flash of this
    const timer = setTimeout(() => setNoSongIdle(true), 600);
    return () => clearTimeout(timer);
  }, [!!song]);

  if (!song) {
    // A review needs no song open; the Song | Quiz | Write switch stays on top, Song off
    if (hostedReview) {
      const reviewSwitch = (
        <LearnModeSwitch
          mode={writing ? 'write' : 'quiz'}
          disabledModes={['song']}
          quizBadge={reviewBadgePosition(reviewStatus)}
          quizTotal={reviewStatus && !reviewStatus.finished && reviewStatus.total > 0 ? reviewStatus.total : undefined}
          onModeChange={(next) => setWriting(next === 'write')}
        />
      );
      if (writing) {
        return (
          <ScreenWrapper noPadding>
            <WriteMode modeSwitch={reviewSwitch} />
          </ScreenWrapper>
        );
      }
      return (
        <ScreenWrapper noPadding>
          <View style={styles.noSongRow}>
          <View style={styles.noSongMain}>
          <View style={styles.noSongHeader}>{reviewSwitch}</View>
          <ReviewSession
            key={hostedReview.key}
            inline
            dueItems={hostedReview.dueItems}
            startSize={hostedReview.startSize}
            past={hostedReview.past}
            dueTotals={hostedReview.dueTotals}
            wordsForLanguage={hostedReview.wordsForLanguage}
            hostBuilding={hostedReview.building}
            resume={hostedReview.resume}
            onClose={endReview}
            onStatus={onReviewStatus}
            isWide={isWide}
          />
          </View>
          {isWide && lookupParams && (
            <View style={styles.noSongLookupPanel}>
              <WordLookupScreen embedded />
            </View>
          )}
          </View>
        </ScreenWrapper>
      );
    }
    const noSongSwitch = (
      <LearnModeSwitch
        mode={writing ? 'write' : 'song'}
        disabledModes={noSongDue ? ['song'] : ['song', 'quiz']}
        quizBadge={idleDueBadge(noSongIdle, noSongDue)}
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
          <WriteMode modeSwitch={noSongSwitch} />
        </ScreenWrapper>
      );
    }
    return (
      <ScreenWrapper noPadding>
        <View style={styles.noSongHeader}>{noSongSwitch}</View>
        {/* With songs saved, a song or a review may be about to open: the message waits a moment rather than flash */}
        {!noSongIdle ? null : songs.length ? (
          <EmptyState
            icon="musical-notes-outline"
            title="No song open"
            message={noSongDue ? `Open a song from Songs, review ${noSongDue} due words in Quiz, or practice writing in Write.` : 'Open a song from Songs, or practice writing in Write.'}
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
      </ScreenWrapper>
    );
  }

  /* ─── Word panel ──────────────────────────────────────── */
  const selectedWordEntry = selectedWord
    ? findSelectedEntry(selectedWord) ?? null
    : null;

  // Definitions of the selected word to look for in its line's translation
  const definitionsOf = (entry: WordEntry, line: string, occurrence?: number): string[] =>
    withWordForms(
      [
        // The meaning shown above the word, e.g. "too" when auch is saved as "even"
        selectedLineIndex !== null ? fittingMeaning(entry, findWordContext(entry, line, occurrence) ?? null, selectedLineIndex) : null,
        findWordContext(entry, line, occurrence)?.definition,
        ...(entry.definitions ?? []).map((d) => d.text),
      ].filter((d): d is string => !!d?.trim())
    );

  // A split compound highlights its parts' definitions together, e.g. Liebesbrief -> "love letter"
  const selectedCompoundEntries = !selectedWordEntry && selectedWord && isGermanSong &&
    !isWordIgnored(ignoredWords, selectedWord, activeLanguages?.[0] || 'unknown')
    ? getCompoundParts(selectedWord, compoundSplits, knownGermanWords)
        ?.map((part) => findWordEntry(part.lemma))
        .filter((entry): entry is WordEntry => !!entry)
    : undefined;

  const selectedDefinitions = selectedLine === null
    ? []
    : selectedWordEntry
      ? [definitionsOf(selectedWordEntry, selectedLine, selectedOccurrence)]
      : (selectedCompoundEntries ?? []).map((entry) => definitionsOf(entry, selectedLine));

  // Where the selected word's meaning was picked in the translation (not saved before: highlights the first match)
  const pickedContext = selectedLine !== null && selectedWordEntry ? findWordContext(selectedWordEntry, selectedLine, selectedOccurrence) : null;
  const selectedPick = pickedContext?.definition && pickedContext.definitionAt !== undefined
    ? { definition: pickedContext.definition, at: pickedContext.definitionAt }
    : undefined;

  // The selected line's translations, as LearnLyricsView keys them
  const selectedLineTranslationCount =
    selectedLineIndex !== null && lines[selectedLineIndex]
      ? lines[selectedLineIndex].translations.filter((tl) => tl.show && !isRomanized(tl.language) && localSelectedLanguages.includes(tl.key)).length
      : 0;
  // The quiz would give itself away when the line's translation is, or was, readable
  const selectedTranslationSeen =
    selectedLineIndex !== null &&
    showTranslations &&
    selectedLineTranslationCount > 0 &&
    (!blurTranslations || reverseLyrics || seenAllTranslations || seenTranslationLines.has(selectedLineIndex));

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
        audio={false}
        prompt={<>What does <Text style={styles.quizWord}>{entry.word}</Text> mean here?</>}
        build={() => buildMeaningQuiz({ entry, ...sense, songId: song.id, excludeWords: parts }, useStore.getState().words)}
        hidden={selectedTranslationSeen || lookedUpTap === selectedTap}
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
    const gapLine = quizLine.split(/(\s+)/).map((token, i) => {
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

  // Wide layouts (web) have no word card: tapping a word opens Word Details on the right
  const wordCardPanel = isWide ? null : (
    selectedWord && selectedWordEntry ? (
      <View style={[styles.wordCardContainer, !isWide && styles.wordCardInSheet]}>
        <WordCard
          inSheet={!isWide}
          item={selectedWordEntry}
          showDelete={false}
          showClose={true}
          onClose={closeWordCard}
          onRemove={(item) => {
            // Closed first, so the word isn't saved again as a new word being tapped
            setSelectedWord(null);
            setRemovedWord({ entry: item });
            void deleteWord(item.id);
          }}
          onIgnore={(item) => {
            // Ignored first, so the word isn't saved again while it stays selected; its card then
            // shows it as ignored, with the button to unignore it, so no toast covers it
            void toggleIgnoredWord(item.word, ignoreLanguage);
            void deleteWord(item.id);
            clearAutoSaved();
          }}
          onLowercase={async (item) => {
            const kept = await lowercaseWord(item.id);
            if (kept) setSelectedWord(kept.word);
          }}
          stepper={!isWide && wordSpots.length > 1 ? (
            <WordSpotStepper count={wordSpots.length} index={wordSpotIndex} onStep={goToWordSpot} compact />
          ) : undefined}
          source="Learn"
          songId={song.id}
          songName={song.songName}
          artistName={song.artistName}
          lyricsLine={selectedLine ?? undefined}
          translationLine={selectedTranslationLine}
          originalLanguages={activeLanguages}
          occurrence={selectedOccurrence}
          quiz={meaningQuiz(selectedWordEntry)}
          quizPending={meaningQuizPending}
          quizAnswered={meaningQuizAnswered}
          justSaved={justSavedWord?.toLowerCase() === selectedWordEntry.word.toLowerCase()}
        />
        {/* Kept for a saved word with an apostrophe (l'envers), to look up and save the part after it */}
        {/['’‘]/.test(selectedWordEntry.word) && (
          <View style={styles.savedAlsoLookUp}>
            <WordTransformButtons
              word={selectedWordEntry.word}
              songId={song.id}
              songName={song.songName}
              artistName={song.artistName}
              lyricsLine={selectedLine ?? undefined}
              translationLine={selectedTranslationLine}
              originalLanguages={activeLanguages}
              source="Learn"
              occurrence={selectedOccurrence}
              hideOriginalWord
              compact
            />
          </View>
        )}
      </View>
    ) : selectedWord ? (
      <NewWordCard
        word={selectedWord}
        songId={song.id}
        songName={song.songName}
        artistName={song.artistName}
        lyricsLine={selectedLine ?? undefined}
        translationLine={selectedTranslationLine}
        originalLanguages={activeLanguages}
        onClose={closeWordCard}
        isWide={isWide}
        occurrence={selectedOccurrence}
        loading={fetchingWord === selectedWord}
        inSheet={!isWide}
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

  const lookupDirectly = opensLookupDirectly(isWide, inQuiz, !!(dictationPanel || gapPanel));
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
  const draggedKept = dragSelection?.words.map((word, index) => ({ word, index })).filter((w) => !dragSelection.dropped.includes(w.index));
  const phraseTrim = dragSelection && draggedKept && dragSelection.lineIndex === selectedLineIndex &&
    selectedWord && joinLineWords(draggedKept).toLowerCase() === selectedWord.toLowerCase() ? {
    words: dragSelection.words,
    dropped: dragSelection.dropped,
    onToggle: (index: number) => {
      const dropped = dragSelection.dropped.includes(index)
        ? dragSelection.dropped.filter((i) => i !== index)
        : [...dragSelection.dropped, index];
      const kept = dragSelection.words.map((word, i) => ({ word, index: i })).filter((w) => !dropped.includes(w.index));
      if (kept.length === 0) return;
      setDragSelection({ ...dragSelection, dropped });
      selectLineWords(kept, dragSelection.line, dragSelection.lineIndex, dragSelection.start);
    },
  } : undefined;
  const splitPhraseHint = separableVerb || phraseTrim
    ? <SplitPhraseHint suggestion={separableVerb ?? undefined} trim={phraseTrim} />
    : null;

  const wordPanel = inQuiz ? null : dictationPanel ?? gapPanel ?? (wordCardPanel && (wordSpots.length > 1 || selectedWordEntry || selectedLine?.trim()) ? (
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
          {selectedWordEntry && <LemmaMergeHint entry={selectedWordEntry} />}
        </>
      ) : (wordSpots.length > 1 || selectedWordEntry) && (
        // In the sheet, the merge hint and the song's other lines with the word share one row
        <View style={styles.sheetTopRow}>
          {selectedWordEntry && <LemmaMergeHint entry={selectedWordEntry} compact />}
          {wordSpots.length > 1 && !selectedWordEntry && (
            <WordSpotStepper
              count={wordSpots.length}
              index={wordSpotIndex}
              onStep={goToWordSpot}
              compact
            />
          )}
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
    autoLineByLine.current = false;
    setLineByLine(null);
    setMode('quiz');
    if (hostedReview) {
      // Back to the quizzed word's song, if another was opened meanwhile
      const songId = reviewStatus?.item ? reviewItemSongId(reviewStatus.item) : undefined;
      if (songId && songId !== song.id && songs.some((s) => s.id === songId)) {
        reviewDrivenSong.current = songId;
        navigation.setParams({ songId, focus: undefined, fillIn: false } as any);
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
  const closeReview = () => {
    endReview();
    setMode('song');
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
  const reviewPosition = reviewBadgePosition(reviewStatus);
  const quizBadge = hostedReview ? reviewPosition : songReviewCount;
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
  // Swiping down brings back the nearest hidden bar: the chip row, then the Spotify bar
  const pickAction = (run: () => void) => {
    setMarkMenuOpen(false);
    run();
  };
  const markBar = (
    <View style={styles.markBarWrap}>
      <View style={styles.markBar}>
        <TouchableOpacity onPress={() => { setMarkMenuOpen(false); exitMarkMode(); }} style={styles.markClose} accessibilityRole="button" accessibilityLabel="Stop picking words">
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.markCount} numberOfLines={1}>
          {marked.size === 0 ? 'Pick words' : `${marked.size} picked`}
        </Text>
        <TouchableOpacity
          onPress={() => setMarkMenuOpen((open) => !open)}
          disabled={marked.size === 0}
          style={[styles.markButton, marked.size === 0 && { opacity: 0.4 }]}
          accessibilityRole="button"
          accessibilityLabel="Choose what to do with the picked words"
        >
          <Ionicons name="options-outline" size={18} color="#fff" />
          <Text style={styles.markButtonText}>Set to</Text>
          <Ionicons name={markMenuOpen ? 'chevron-up' : 'chevron-down'} size={16} color="#fff" />
        </TouchableOpacity>
      </View>
      {markMenuOpen && marked.size > 0 && (
        <View style={styles.markMenu}>
          {MASTERY_LEVELS.map((level) => (
            <TouchableOpacity
              key={level}
              onPress={() => pickAction(() => markPickedLevel(level))}
              style={styles.markMenuItem}
              accessibilityRole="button"
              accessibilityLabel={`Set picked words to ${level}`}
            >
              <View style={[styles.markMenuDot, { backgroundColor: getMasteryLevelColor(level) }]} />
              <Text style={styles.markMenuText}>{level}</Text>
            </TouchableOpacity>
          ))}
          <View style={styles.markMenuDivider} />
          <TouchableOpacity
            onPress={() => pickAction(ignorePicked)}
            style={styles.markMenuItem}
            accessibilityRole="button"
            accessibilityLabel="Ignore picked words"
          >
            <Ionicons name="eye-off-outline" size={18} color={Colors.textSecondary} />
            <Text style={[styles.markMenuText, { color: Colors.textSecondary }]}>Ignore</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
  const headerInfo = namesHidden ? null : (
    <View style={styles.headerInfo}>
      {(song?.originalLanguages ?? []).map((lang) => (
        <Text key={lang} style={styles.headerFlag}>
          {getFlagForLanguage(lang)}
        </Text>
      ))}
      {wordProgress && (
        <Text style={styles.headerWords} numberOfLines={1}>
          {`${wordProgress.known}/${wordProgress.total} words`}
        </Text>
      )}
    </View>
  );
  const actionBar = (
    <FoldAway collapsed={actionBarCollapsed} onSwipeUp={() => setActionBarCollapsed(true)} onSwipeDown={revealMore}>
    <LearnActionBar
      fontSize={storedFontSize}
      lineCount={lineCount}
      wordProgress={wordProgress}
      info={headerInfo}
      onDecreaseFontSize={() => setFontSize(storedFontSize - 1)}
      onIncreaseFontSize={() => setFontSize(storedFontSize + 1)}
      lineByLine={lineByLine !== null}
      onToggleLineByLine={contentLines.length > 0 && !inQuiz ? toggleLineByLine : undefined}
      lineStep={lineByLine !== null && lineStep >= 0 ? { index: lineStep, count: contentLines.length, onStep: stepLine } : undefined}
      onEditLine={lineByLine !== null && !lyricQuiz ? () => navigation.navigate('Editor', { songId: song.id, lineIndex: lineByLine, lineKey: Date.now() }) : undefined}
      onShowAllLyrics={lyricQuiz ? () => navigation.setParams({ fillIn: false }) : undefined}
      trickyLinesOnly={trickyLinesOnly}
      onToggleTrickyLines={lyricQuiz && (trickyLines.size > 0 || trickyLinesOnly) ? () => setTrickyLinesOnly(!trickyLinesOnly) : undefined}
      onNextLine={nextLine !== null && !lyricQuiz && !inQuiz ? () => {
        setFoundLine(nextLine);
        setScrollToLine({ index: nextLine, key: Date.now() });
      } : undefined}
    />
    </FoldAway>
  );
  // Stays at every collapse level: the song's words by level, with the words not saved yet left empty
  const levelBar = wordProgress && !namesHidden ? (
    <SongLevelBar counts={songLevelCounts} rest={wordProgress.newWords} full style={styles.levelBar} barStyle={styles.levelBarTrack} />
  ) : null;

  const lyricsView = (
    <>
      {namesHidden && spotifyConnected && (
        // No song selected: what Spotify plays that isn't saved, as in Songs, with its lyrics to get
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
      {spotifyConnected && !barGone && !namesHidden && !inQuiz && (
        <SpotifyBar
          hidden={spotifyBarHidden}
          onHiddenChange={setSpotifyBarHidden}
          hideStatus={noSyncHidden && spotify.timings === 'none'}
          sync={spotify}
          selectedLineIndex={selectedLineIndex}
          follow={followSpotify}
          onToggleFollow={() => setFollowSpotify(!followSpotify)}
          onDictation={inQuiz ? undefined : (lineIndex) => {
            setSelectedWord(null);
            setDictation({ lineIndex, checked: false });
            void spotify.playLine(lineIndex);
          }}
          // Only "No synced lyrics" can be closed; "Not playing" holds the Play button
          onDismiss={song && spotify.timings === 'none' ? () => (noSyncHidden ? setPlayingNoteClosed([...playingNoteClosed, song.id]) : setNoSyncHiddenSongs([...noSyncHiddenSongs, song.id])) : undefined}
        />
      )}
      {hostedReview && !inQuiz && !stripDismissed && !!reviewStatus?.item && (
        <Animated.View exiting={SlideOutUp.duration(220)} style={styles.reviewStripWrap}>
        <TouchableOpacity style={styles.reviewStrip} onPress={showQuiz} accessibilityRole="button" accessibilityLabel="Back to the review">
          <Ionicons name="flash-outline" size={16} color={Colors.primaryLight} />
          <Text style={styles.reviewStripText} numberOfLines={1}>
            <Text style={[styles.reviewStripText, styles.reviewStripStrong]}>
              {reviewStatus?.label ?? 'Review'}
            </Text>
            {' · Go back'}
          </Text>
          <TouchableOpacity onPress={() => setStripDismissed(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide this">
            <Ionicons name="close" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </TouchableOpacity>
        </Animated.View>
      )}
      {hostedReview && (
        // Kept while the song shows, so Quiz comes back to the quiz as it was
        <View style={inQuiz ? styles.quizPane : styles.hiddenPane}>
          {hostedReview.scope === 'song' && allDueCount > 0 && (
            <TouchableOpacity style={styles.reviewStrip} onPress={reviewAllDue} accessibilityRole="button" accessibilityLabel={`Review all ${allDueCount} due words`}>
              <Ionicons name="flash-outline" size={16} color={Colors.primaryLight} />
              <Text style={styles.reviewStripText} numberOfLines={1}>
                <Text style={[styles.reviewStripText, styles.reviewStripStrong]}>Review all {allDueCount} due words</Text>
                {' · not just this song'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
          <ReviewSession
            key={hostedReview.key}
            inline
            dueItems={hostedReview.dueItems}
            startSize={hostedReview.startSize}
            past={hostedReview.past}
            dueTotals={hostedReview.dueTotals}
            wordsForLanguage={hostedReview.wordsForLanguage}
            hostBuilding={hostedReview.building}
            resume={hostedReview.resume}
            onClose={closeReview}
            onStatus={onReviewStatus}
            onLineByLine={quizLines.length ? reviewToLineQuiz : undefined}
            isWide={isWide}
          />
        </View>
      )}
      {inQuiz && hostedReview ? null : inQuiz && !quizMode ? (
        <View style={styles.quizEmpty}>
          <Ionicons name="school-outline" size={36} color={Colors.textMuted} />
          <Text style={styles.quizEmptyText}>Nothing to quiz in this song yet. Save some of its words first.</Text>
        </View>
      ) : inQuiz && quizMode ? (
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
      ) : (
      <LearnLyricsView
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
        playingLineIndex={spotify.currentLine}
        dictationLineIndex={dictation && !dictation.checked ? dictation.lineIndex : null}
        foundLineIndex={foundLine}
        onlyLines={lineByLine !== null ? new Set([lineByLine]) : trickyLinesOnly ? trickyLines : null}
        scrollKey={song.id}
        lineNotes={song.lineNotes}
        bottomInset={isWide ? 0 : sheetHeight}
      />
      )}
      {heldLine !== null && lines[heldLine] && (
        <LineActionSheet
          visible
          line={lines[heldLine].original.trim()}
          translationLanguages={lines[heldLine].translations
            .filter((t) => localSelectedLanguages.includes(t.language) && t.text.trim())
            .map((t) => t.language)}
          onClose={() => setHeldLine(null)}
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
        <View style={styles.toastStack} pointerEvents="box-none">
          <Toast message="Copied the line" />
        </View>
      )}
    </>
  );

  const headerMove = LinearTransition.duration(250);
  const headerButtons = (
    <View style={styles.headerRight}>
      {!inQuiz && (
      <TouchableOpacity
        style={[styles.headerBtn, searchOpen && styles.headerBtnOn]}
        hitSlop={6}
        onPress={searchOpen ? closeSearch : () => setSearchOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={searchOpen ? 'Close search' : 'Search the lyrics'}
      >
        <Ionicons name="search-outline" size={16} color={searchOpen ? '#fff' : Colors.primaryLight} />
      </TouchableOpacity>
      )}
      {!inQuiz && !lyricQuiz && (
        <TouchableOpacity
          style={[styles.headerBtn, markMode && styles.headerBtnOn]}
          hitSlop={6}
          onPress={markMode ? exitMarkMode : startMarkMode}
          accessibilityRole="button"
          accessibilityLabel={markMode ? 'Stop picking words' : 'Pick words to mark Known'}
        >
          <Ionicons name="checkmark-done-outline" size={16} color={markMode ? '#fff' : Colors.primaryLight} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.headerBtn}
        hitSlop={6}
        onPress={() => setShowDropdown(true)}
        accessibilityRole="button"
        accessibilityLabel="Learn settings"
      >
        <Ionicons name="settings-outline" size={16} color={Colors.primaryLight} />
      </TouchableOpacity>
    </View>
  );
  const showSwitch = !lyricQuiz && (contentLines.length > 0 || !!hostedReview);
  const besideSwitch = headerButtonsBesideSwitch(isWide, showSwitch, inQuiz);
  // Wide layouts: the search input sits in the toolbar row between the switch and the buttons; phones keep it above the lyrics
  const searchBar = (
      <View style={[styles.searchBar, besideSwitch && styles.searchBarInline]}>
        <TextInput
          ref={searchInputRef}
          style={styles.searchInput}
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search lyrics"
          placeholderTextColor={Colors.textMuted}
          autoFocus
          returnKeyType="search"
          onSubmitEditing={() => stepSearch(1)}
        />
        <Text style={styles.searchCount}>
          {searchText.trim() ? (searchMatches.length ? `${searchPos + 1}/${searchMatches.length}` : '0') : ''}
        </Text>
        <TouchableOpacity onPress={() => stepSearch(-1)} disabled={searchMatches.length < 2} style={styles.searchBtn} accessibilityRole="button" accessibilityLabel="Previous match">
          <Ionicons name="chevron-up" size={22} color={searchMatches.length < 2 ? Colors.textMuted : Colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => stepSearch(1)} disabled={searchMatches.length < 2} style={styles.searchBtn} accessibilityRole="button" accessibilityLabel="Next match">
          <Ionicons name="chevron-down" size={22} color={searchMatches.length < 2 ? Colors.textMuted : Colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={closeSearch} style={styles.searchBtn} accessibilityRole="button" accessibilityLabel="Close search">
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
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
        <View style={styles.noSongHeader}>
          <LearnModeSwitch mode="quiz" disabledModes={placeholderSong === song.id || songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} />
        </View>
      ) : (
      <View style={[styles.header, (headerCompact || inQuiz || showSwitch) && styles.headerCompactPad]} {...headerSwipe.panHandlers}>
        {/* One tree for both levels, so the buttons slide between them: under the names beside the
            flags and word count, or (swiped up once more) at the top right with the names flowing around them */}
        <Animated.View style={styles.headerFlow} layout={headerMove}>
          {showSwitch && (
            <Animated.View style={[styles.headerSwitch, besideSwitch && styles.headerSwitchRow]} layout={headerMove}>
              {/* Short on narrow screens while the search, check and settings buttons sit beside it (hidden in Quiz); wide layouts (web) have the room, so it stays expanded */}
              <LearnModeSwitch mode={inQuiz ? 'quiz' : 'song'} disabledModes={songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} short={!inQuiz && !isWide} />
              {besideSwitch && searchOpen && searchBar}
              {/* Wide layouts: the buttons sit right next to the switch */}
              {besideSwitch && headerButtons}
            </Animated.View>
          )}
          <Animated.View style={styles.headerNamesFull} layout={headerMove}>
            {headerCompact && !inQuiz && !showSwitch && headerButtonsSize ? (
              // The names flow around the buttons: beside them first, then under them at the whole width
              <WrapAroundNames
                songName={song.songName}
                artistName={song.artistName}
                clear={{ width: headerButtonsSize.width + 12, height: headerButtonsSize.height }}
                titleStyle={styles.headerTitle}
                artistStyle={styles.headerArtist}
              />
            ) : (
              <View style={[styles.headerNamesRow, quizHeaderRowWidth(isWide && inQuiz, leftWidth) != null && { maxWidth: quizHeaderRowWidth(isWide && inQuiz, leftWidth) }]}>
                <View style={styles.headerNamesFlex}>
                  <SongMetadataHeader
                    songName={namesHidden ? '' : song.songName}
                    artistName={namesHidden ? '' : song.artistName}
                    originalLanguages={song.originalLanguages ?? []}
                    fullNames
                  />
                </View>
                {/* Song mode: why the quiz's song isn't playing, with a way to start it */}
                {inQuiz && <QuizSongPill songName={song.songName} artistName={song.artistName} />}
              </View>
            )}
          </Animated.View>
          {!inQuiz && !besideSwitch && (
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
      )}
    </>
  );

  return (
    <ScreenWrapper noPadding>
      {!isWide && learnHeader}

      {searchOpen && !besideSwitch && searchBar}

      {/* Loading overlay - positioned below header */}
      {(isLoadingSong || isRendering) && !(inQuiz && hostedReview) && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading song...</Text>
        </View>
      )}

      {/* Settings Menu */}
      {song && (
        <LearnSettingsMenu
          visible={showDropdown}
          onClose={() => setShowDropdown(false)}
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
          onCycleAnnotationGap={cycleAnnotationGap}
          onToggleWideWordSpacing={toggleWideWordSpacing}
          highlightNewWords={highlightNewWords}
          onToggleHighlightNewWords={toggleHighlightNewWords}
          quietKnownWords={quietKnownWords}
          onToggleQuietKnownWords={toggleQuietKnownWords}
          autoLineByLine={autoLineByLineSetting}
          onToggleAutoLineByLine={toggleAutoLineByLine}
          autoPlayAudio={autoPlayAudio}
          onToggleAutoPlayAudio={toggleAutoPlayAudio}
          portugueseVariant={portugueseVariant}
          onTogglePortugueseVariant={() => setPortugueseVariant(portugueseVariant === 'br' ? 'pt' : 'br')}
          showMasteryLevelColors={showMasteryLevelColors}
          onToggleShowMasteryLevelColors={toggleShowMasteryLevelColors}
          previewLine={previewLineIndex !== null ? lines[previewLineIndex] : null}
          previewLineIndex={previewLineIndex ?? 0}
          fontSize={storedFontSize}
          showTranslations={showTranslations}
          renderPressableText={renderPressableText}
        />
      )}

      {/* One tree for both layouts, only styles change: the lyrics (and the review or line quiz held in them)
          stay mounted when a browser window is resized across the breakpoint */}
      <View style={isWide ? styles.wideMain : styles.narrowMain} onLayout={isWide ? (e) => setMainWidth(e.nativeEvent.layout.width) : undefined}>
        <View style={isWide ? styles.wideLeft : styles.narrowLeft} onLayout={isWide ? (e) => setLeftWidth(Math.round(e.nativeEvent.layout.width)) : undefined}>
          {isWide && learnHeader}
          {inQuiz ? null : markMode ? markBar : actionBar}
          {levelBar}
          {lyricsView}
        </View>
        {isWide && (
          /* ── Wide: right word/controls panel beside the lyrics ── */
          <View {...splitResizer} style={styles.wideResizeHandle}>
            <View style={styles.wideRightDivider} />
          </View>
        )}
        {isWide && (
          <View style={[styles.wideRight, rightWidth > 0 && fixedSplitWidth(rightWidth), lookupParams && styles.wideRightLookup]}>
            {lookupParams ? (
              <View style={styles.wideRightStack}>
                {/* "Part of hört … auf?" and a dragged phrase's words to leave out stay above Word Details */}
                {lookupDirectly && splitPhraseHint}
                <View style={styles.wideRightStackLookup}><WordLookupScreen embedded /></View>
              </View>
            ) : wordPanel ?? (
              <View style={styles.wordPlaceholder}>
                <Ionicons name="finger-print-outline" size={40} color={Colors.textMuted} />
                <Text style={styles.wordPlaceholderText}>Tap a word to look it up</Text>
              </View>
            )}
          </View>
        )}
        {/* ── Narrow: the word opens in a sheet sliding over the bottom of the lyrics, so nothing above them moves */}
        {!isWide && wordPanel && (
          <WordSheet
            resetKey={selectedWord}
            closing={closingWordCard}
            onClosed={() => setSelectedWord(null)}
            onHeight={setSheetHeight}
            onClose={dictationPanel ? () => setDictation(null) : selectedWord && !gapPanel ? closeWordCard : undefined}
          >
            {wordPanel}
          </WordSheet>
        )}
      </View>
      {markedToast && (
        <View style={styles.toastStack} pointerEvents="box-none">
          <Toast message={markedToast} />
        </View>
      )}
      {removedWord && (
        <View style={styles.toastStack} pointerEvents="box-none">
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
        <View style={writing ? styles.writePane : styles.hiddenPane}>
          <WriteMode
            songLanguage={song.originalLanguages?.[0]}
            modeSwitch={<LearnModeSwitch mode="write" disabledModes={(namesHidden && placeholderSong === song.id) || songLocked ? ['song'] : []} quizBadge={quizBadge} quizTotal={quizTotal} onModeChange={changeMode} />}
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

// Punctuation next to a word (brackets, quotes, commas, ?) is colored like the word
function renderEdge(text: string, color: string, fontSize: number): React.ReactNode {
  if (!text) return text;
  return <Text style={{ color, fontSize, lineHeight: fontSize * 1.6 }}>{text}</Text>;
}

const styles = StyleSheet.create({
  lineFlag: { marginRight: 6, alignSelf: 'flex-end', includeFontPadding: false },
  runFlag: { alignSelf: 'flex-end', marginHorizontal: 1, includeFontPadding: false },
  sheetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
  },
  gap: { color: Colors.primary },
  gapSelected: { fontWeight: '700', backgroundColor: 'rgba(108, 92, 231, 0.18)' },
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
  gapCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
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
  loadingOverlay: {
    position: 'absolute',
    top: 60,  // Position below the header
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
  noSongRow: { flex: 1, flexDirection: 'row' },
  noSongMain: { flex: 1, minWidth: 0 },
  noSongLookupPanel: { width: 440, borderLeftWidth: 1, borderLeftColor: Colors.border },
  wideMain: {
    flex: 1,
    flexDirection: 'row',
  },
  wideLeft: {
    flex: 3,
    minWidth: 0,
  },
  wideRightDivider: {
    width: 1,
    height: '100%',
    backgroundColor: Colors.border,
  },
  // A wider strip around the 1px line to grab
  wideResizeHandle: {
    width: 9,
    marginHorizontal: -4,
    zIndex: 1,
    alignItems: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'col-resize', touchAction: 'none', userSelect: 'none' } as object) : null),
  },
  wideRightStack: { flex: 1 },
  wideRightStackLookup: { flex: 1 },
  wideRightLookup: {
    padding: 0,
  },
  wideRight: {
    flex: 2,
    padding: 16,
  },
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
  nowPlayingWrap: { marginHorizontal: 12, marginTop: 8 },
  hiddenPane: { display: 'none' },
  noSongHeader: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 12, flexDirection: 'row' },
  writePane: { ...StyleSheet.absoluteFillObject, zIndex: 20, elevation: 20, backgroundColor: Colors.background },
  quizEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  quizEmptyText: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center' },
  narrowMain: {
    flex: 1,
    // The word sheet starts below, out of sight, and slides up
    overflow: 'hidden',
  },
  // Holds the bars and lyrics on phones as the wide layout's left panel does, so they keep their place in the tree
  narrowLeft: {
    flex: 1,
  },
  wordPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  wordPlaceholderText: {
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 4,
    // Above the review strip, which slides up under it when dismissed
    zIndex: 1,
    backgroundColor: Colors.background,
  },
  reviewStripWrap: { zIndex: 0 },
  // Names folded up beside the buttons: keep room above the colored bar
  headerCompactPad: { paddingBottom: 12 },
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
  // As tall as the buttons beside it, with its content centered, so the two line up
  headerInfoSlot: {
    flex: 1,
    height: 32,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    marginTop: 8,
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
    gap: 12,
  },
  headerButtonsBelow: {
    marginTop: 8,
  },
  headerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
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
    gap: 8,
  },
  markBarWrap: { zIndex: 20, elevation: 20 },
  markMenu: {
    position: 'absolute',
    top: '100%',
    right: 12,
    minWidth: 190,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.background,
    elevation: 20,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  markMenuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  markMenuDot: { width: 14, height: 14, borderRadius: 7 },
  markMenuText: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  markMenuDivider: { height: 1, marginVertical: 4, backgroundColor: Colors.background },
  markBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
  },
  markClose: { padding: 6 },
  markCount: { flex: 1, color: Colors.textSecondary, fontSize: 14 },
  markButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  ignoreButton: { backgroundColor: Colors.background },
  markButtonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingLeft: 12,
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: Colors.surface,
  },
  searchBarInline: { flex: 1, marginHorizontal: 0, marginBottom: 0, paddingLeft: 10 },
  searchInput: { minWidth: 0, flex: 1, paddingVertical: 8, color: Colors.text, fontSize: 15 },
  searchCount: { color: Colors.textMuted, fontSize: 13, minWidth: 28, textAlign: 'right' },
  searchBtn: { padding: 8 },
  // Pills like the Aa / 1 by 1 / Quiz row below, so the two rows look alike
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 32,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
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
  annotationSpace: {
    minHeight: 14,
    marginBottom: -6,
    flexDirection: 'row',
    gap: 4,
  },
  annotationStack: {
    alignItems: 'center',
  },
  wordAnnotation: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
});
