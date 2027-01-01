import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { ActivityIndicator, Animated as SlideAnimated, AppState, FlatList, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, TextInput, TouchableOpacity, View, Text as SpanText, useWindowDimensions } from 'react-native';
import { appBack } from '../utils/appBack';
import Animated, { Easing, FadeIn, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { scheduleOnRN } from 'react-native-worklets';
import { useFocusEffect, useIsFocused, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import TimedSpinner from '../components/TimedSpinner';
import ScreenWrapper from '../components/ScreenWrapper';
import { RunsUnderBar, useFloatingBarSpace } from '../navigation/floatingTabBar';
import { Text } from '../components/Text';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { findWordIndex } from '../components/SelectableTranslation';
import { liveRects, measuredRect, type MeasuredRect } from '../utils/liveRects';
import { draggedPhrase } from '../utils/cjkWords';
import { bookDraggedPhrase } from '../utils/books/dragPhrase';
import { isSplitPhrase, joinLineWords, phraseOccurrenceAt } from '../utils/splitPhrases';
import { isSelectedPhrase, phraseWordAt, toggleWord, TRIM_WORDS, trimPhrase, type TrimPhrase } from '../utils/phraseTrim';
import { renderLyricLine, type LyricLineLayout } from '../components/LyricLineWords';
import WordLookupScreen from './WordLookupScreen';
import WordDetailsPopover from '../components/WordDetailsPopover';
import { wordDetailsPlaceIn } from '../utils/books/wordDetailsPlace';
import TappedWordCard from '../components/TappedWordCard';
import MeaningGuess from '../components/MeaningGuess';
import { useLookupQuiz } from '../hooks/useLookupQuiz';
import LookupQuizPanel from '../components/LookupQuizPanel';
import { useQuizCooldown } from '../hooks/useQuizCooldown';
import { guessSense } from '../utils/meaningGuess';
import { useAutoBaseForm } from '../hooks/useAutoBaseForm';
import Toast from '../components/Toast';
import { UNDO_MS } from '../components/barUndo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasNavigationBar, setNavigationBarHidden } from '../utils/navigationBar';
import WordSheet, { BOOK_SETTINGS_SHEET, SESSION_SHEET } from '../components/WordSheet';
import { tapKey, useTapAutoSave } from '../hooks/useTapAutoSave';
import { clearAutoSaved } from '../utils/autoSavedWord';
import { SCREEN_PADDING } from '../components/ScreenWrapper';
import { sidebarFirst } from '../navigation/sidebarGesture';
import { GlassActions, GlassBar, GlassGap, GlassPill, GlassPlace, GlassRows, type GlassAction } from '../components/GlassHeader';
import { useGlassHeader } from '../hooks/useGlassHeader';
import WarmUpCard from '../components/WarmUpCard';
import { useWarmUp } from '../hooks/useWarmUp';
import { openBookInReader } from '../navigation/navigationRef';
import { endReview, startReview } from '../navigation/reviewHost';
import { buildDueReview, canReview, dueWords } from '../utils/reviewQuiz';
import { chapterWords, WARM_UP_SIZE } from '../utils/warmUp';
import PickWordsBar from '../components/PickWordsBar';
import BookSettingsPanel from '../components/BookSettingsPanel';
import FontTryBar from '../components/FontTryBar';
import { useReadingFonts } from '../hooks/useReadingFonts';
import { bookFontStyle } from '../utils/books/bookFonts';
import { SidePanelView, useSidePanel } from '../components/SidePanel';
import NewWordsPanel from '../components/NewWordsPanel';
import { newWordsOnPage } from '../utils/books/newWords';
import { columnShift, pageMarginStyles, framedPage } from '../utils/books/margins';
import Dialog, { dialogStyles } from '../components/Dialog';
import BookEditDialog from '../components/BookEditDialog';
import { useBookSettings } from '../store/useBookSettings';
import { LINE_HEIGHT_RATIO, PARAGRAPH_GAP_RATIO, annotationExtra, versionTextStyle, canJustify, justifiedWordGap } from '../utils/books/readSettings';
import { findInBook, findInChapter, matchParts, type BookMatch } from '../utils/books/search';
import { useFindShortcut } from '../hooks/useFindShortcut';
import FindBar from '../components/FindBar';
import Collapse from '../components/Collapse';
import { coverBox, COVER_FULL_WIDTH, readerBackStep, readerHeaderLayout, phoneReaderPills, readerNameRoom, HEADER_PILL } from '../utils/books/readerHeader';
import { shortName } from '../utils/books/shortName';
import FullNamesSheet from '../components/FullNamesSheet';
import { getFreshPreloadedWord, getPreloadedWord } from '../utils/preloadedIpa';
import { normalizePartOfSpeech } from '../utils/partOfSpeech';
import { isLanguageExcluded, isWordIgnored } from '../store/useStore';
import { Colors, Radius, Tint } from '../constants/theme';
import { useIsWide, sidebarWidthOf, useSidebarWidth } from '../hooks/useLayout';
import { useBooks } from '../store/useBooks';
import { useReimports } from '../store/useReimports';
import { useReadingFocus } from '../store/useReadingFocus';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Set once the hint on how to bring the menus back has been shown (LYR-214) */
const FOCUS_HINT_KEY = '@lyricsionary_read_focus_hint';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
import { loadBookText } from '../services/bookText';
import { timeLoadPart } from '../utils/loadTimer';
import { downloadBook, useDriveBooks } from '../services/driveBooks';
import { hostLookupWhile, onLookupDismissed, openWordDetails, useEmbeddedLookup } from '../navigation/embeddedLookup';
import { ctxForWords } from '../utils/lineLanguage';
import { makeKnownListChecker } from '../utils/knownList';
import { buildKnownGermanWords, getCompoundParts } from '../languages/german/compounds';
import { meaningQuizHidden, pickWordContext } from '../utils/meaningDisplay';
import { fittingMeaning } from '../utils/fittingMeaning';
import { meaningsToMark } from '../utils/meaningInTranslation';
import { peekWiktionaryDefinitions } from '../utils/wiktionary';
import { cleanLyricWord, isTappableLyric } from '../utils/cleanLyrics';
import { findSavedWord } from '../utils/wordForms';
import { isPreloadedIpaLoaded, loadPreloadedIpa } from '../utils/preloadedIpa';
import { keptLookups, type LineLookupNotes, type WordLookups } from '../utils/lineLookups';
import { createWordPicks } from '../utils/wordPicks';
import { usePickedChange } from '../hooks/usePickedChange';
import type { BookNote, BookPlace, BookTextSpan, BookText, RootTabParamList, WordEntry } from '../types';
import { pickedChangeText, type PickedChange, type SkillWord } from '../utils/skills';
import FootnoteDialog from '../components/FootnoteDialog';
import { withFlagFont } from '../utils/flagFont';
import { insertMarks, raisedMark } from '../utils/books/footnotes';
import { isNoteParagraph, noteTexts } from '../utils/books/noteText';
import { canJustifyStyled, paragraphFrame, spanFont, splitBySpans, styledFontSize, styledLineRatio, stylesByParagraph, wordsAlign } from '../utils/books/paragraphLook';
import { placeAt } from '../utils/books/listen';
import { bookLineIndex, sentencePlace } from '../utils/books/place';
import BookCover from '../components/BookCover';
import { SnippetEndLink, SnippetPicker } from '../components/SnippetReading';
import SnippetDialog from '../components/SnippetDialog';
import { useSnippets } from '../store/useSnippets';
import { isSnippetBookId, snippetAsBook, snippetBookId, snippetDate, snippetIdOf, snippetNeighbors, snippetSavedTitle, snippetSource, snippetText } from '../utils/snippets/snippets';
import { followOpenedLanguage } from '../utils/openedLanguage';
import { openSong } from '../navigation/navigationRef';
import { LearnModeSwitch, type LearnMode } from '../components/LearnActionBar';
import { resumeHostedReview } from '../navigation/reviewHost';
import { startDueReview } from '../navigation/reviewSource';
import { useLastTexts } from '../store/useLastTexts';
import ChapterListDialog from '../components/ChapterListDialog';
import ChapterSelectButton from '../components/ChapterSelectButton';
import ChapterEndLink from '../components/ChapterEndLink';
import ReaderList, { type ReaderListHandle } from '../components/ReaderList';
import PageList from '../components/PageList';
import { pageChars, rowLengths } from '../utils/books/pageOpen';
import { useBookPreload, wordsToPreload } from '../hooks/useBookPreload';
import { useNativeLanguages } from '../utils/nativeLanguages';
import { getFlagForLanguage } from '../constants/languages';
import { useLearnFrom } from '../utils/learnFrom';
import { besideChanges, besideVersion, matchVersion, NO_VERSION, versionsOf } from '../utils/books/versions';
import { pairAhead, pairChapters, pairedRows, rowOfParagraph, singleRows, textRatio, type ParagraphPair } from '../utils/books/align';
import { besideChoices, besideMatches, besideText as besideSentenceText, markedPieces, refKey, refsOfText, revealedSentences, spreadRanges } from '../utils/books/besideSentence';
import { findDefinitionHighlights, findPickedHighlight, withWordForms } from '../utils/definitionHighlight';
import { lineBlockHover } from '../utils/lineBlockHover';
import { useBesideSentences } from '../store/useBesideSentences';
// Held while another screen shows, so word changes elsewhere don't draw the hidden reader again (LYR-304)
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { markReading, setStudyLanguage, shareTime } from '../services/usageTime';
import { lookForTimerElsewhere } from '../services/sync/cloudSync';
import ListenBar, { BackToVoice, ListenCorner, ListenSettings } from '../components/ListenBar';
import ListenSpeedDialog from '../components/ListenSpeedDialog';
import { useBookListening } from '../hooks/useBookListening';
import { useListenKeys } from '../hooks/useListenKeys';
import { SessionGoalNotice, SessionPanel, SessionSummary, SessionTimerButton, SessionTimerCorner } from '../components/SessionTimer';
import Popover, { usePopover } from '../components/Popover';
import { createPlaceSaver } from '../utils/books/placeSaver';
import { sentenceShare } from '../utils/books/peek';
import { releaseReviewFromLook } from '../navigation/reviewResume';
import { chapterPlace, loadChapterPlaces, noteChapterPlace } from '../services/chapterPlaces';
import { mapKey, noteRowLookups, readRowSig, rowLookupsVersion, rowPreloadsVersion, setKey, type RowLookups, type RowPreloads } from '../utils/books/readRows';
import { chapterSections, sectionAt } from '../utils/books/chapterSections';
import { bookChapterFor, bookParagraphFor, panelReplacesVersion, draggedSplitRatio, pairedBeside, quickToggle, pageCentred, pageFillsWidth, panelKept, readerLayout, rowOfBeside, splitBarParts, versionPickChanges } from '../utils/books/splitView';
import { useTappedSynonyms, withSynonymsOf } from '../utils/meaningSynonyms';
import { useSwipeBack } from '../components/SwipeBack';
import { isOnWords, isSwipeBack } from '../utils/swipeBack';

const NO_PARAGRAPHS: string[][] = [];
/** The side panels' width; with its margins the right one takes this much off the page */
const SIDE_PANEL_WIDTH = 440;
/** Taller to the finger than they look, without reaching over each other */
const CHAPTER_ARROW_SLOP = { top: 6, bottom: 6 };

/** The version's mini-cover on the split's bar (LYR-229), about as tall as the chapter button */
const SPLIT_COVER_WIDTH = 26;

/**
 * The reader, part of Learn (LYR-187, LYR-494): one chapter at a time, each sentence drawn by Learn's line
 * code (renderLyricLine) so words have their level's color and their meaning and IPA above, flowing into
 * paragraphs like a page. Tapping a word opens Word Details with its sentence as the context, from this book.
 * A book linked with other versions (LYR-217) shows one of them beside it, paragraph pair by paragraph pair:
 * two columns on wide screens, the translation under each paragraph on phones, and sentence by sentence (like
 * Learn Song) where the sentences pair one to one.
 */
/** A row of the reader, drawn again only when the page's look, its own part or its words change (LYR-305) */
const ReadRow = React.memo(
  function ReadRow({ draw, info }: { draw: React.RefObject<(info: { item: ParagraphPair; index: number }, notes: LineLookupNotes) => React.ReactNode>; info: { item: ParagraphPair; index: number }; drawKey: object; sig: string; words: number; preloads: number }) {
    // What this drawing looked up, dropped once it's drawn again or scrolled far away
    const notes: LineLookupNotes = new Map();
    useEffect(() => () => notes.clear());
    return <>{draw.current(info, notes)}</>;
  },
  (a, b) => a.info.item === b.info.item && a.info.index === b.info.index && a.drawKey === b.drawKey && a.sig === b.sig && a.words === b.words && a.preloads === b.preloads,
);

/** After a look opens: time for the page to settle, and the room left above its sentence */
const PEEK_SCROLL_MS = 400;
const PEEK_HEADROOM = 80;

export default function ReadScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Read'>>();
  const isWide = useIsWide();
  const books = useBooks((s) => s.books);
  const currentBookId = useBooks((s) => s.currentBookId);
  const openBook = useBooks((s) => s.openBook);
  const setPosition = useBooks((s) => s.setPosition);
  const bookId = route.params?.bookId ?? currentBookId ?? undefined;
  // A snippet reads as a book of its own that isn't listed (LYR-488)
  const snippetId = snippetIdOf(bookId);
  const snippets = useSnippets((s) => s.snippets);
  const snippetsLoaded = useSnippets((s) => s.loaded);
  const snippet = snippetId ? snippets.find((s) => s.id === snippetId) : undefined;
  const snippetNav = useMemo(() => snippetNeighbors(snippets, snippetId ?? ''), [snippets, snippetId]);
  const snippetSong = useStore((s) => (snippet?.songId ? s.songs.find((x) => x.id === snippet.songId) : undefined));
  const snippetSongName = snippetSong?.songName ?? snippet?.songName;
  const showSnippet = useBooks((s) => s.showSnippet);
  const [snippetPickerOpen, setSnippetPickerOpen] = useState(false);
  const book = snippet ? snippetAsBook(snippet) : books.find((b) => b.id === bookId);
  // What a word saved here keeps as its source
  const savedTitle = snippet ? snippetSavedTitle(snippet, snippetSongName) : book?.title;
  // A book being reimported doesn't open, from wherever it was asked for (LYR-468)
  const reimportPart = useReimports((s) => (bookId ? s.parts[bookId] : undefined));
  const reimporting = reimportPart !== undefined;
  const updateBook = useBooks((s) => s.updateBook);
  // The book's other versions (LYR-217) and the one shown beside it
  const versions = useMemo(() => (bookId ? versionsOf(books, bookId) : []), [books, bookId]);
  const [learnFrom] = useLearnFrom();
  const beside = bookId ? besideVersion(books, bookId, learnFrom) : undefined;
  const besideId = beside?.id;
  // The version a word's translation comes from: the one beside, or, read alone, a linked one not drawn
  const source = bookId ? matchVersion(books, bookId, learnFrom) : undefined;
  const sourceId = source?.id;

  const [text, setText] = useState<BookText | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const downloadingHere = useDriveBooks((s) => (bookId ? s.downloading[bookId] !== undefined : false));
  const driveError = useDriveBooks((s) => s.error);
  const downloadingBeside = useDriveBooks((s) => (besideId ? s.downloading[besideId] !== undefined : false));
  const [chapter, setChapter] = useState(book?.position.chapter ?? 0);
  const [chapterListOpen, setChapterListOpen] = useState(false);
  const [fullNamesOpen, setFullNamesOpen] = useState(false);
  const [selected, setSelected] = useState<{ word: string; line: number; occurrence: number; fromNewWords?: boolean } | null>(null);
  // The new words whose blurred meaning was tapped into sight in the right panel (LYR-509)
  const [shownMeanings, setShownMeanings] = useState<ReadonlySet<string>>(() => new Set());
  // The paragraphs on screen (of this book, and the first of the version beside it, LYR-217)
  const [visible, setVisible] = useState<{ from: number; to: number; besideFrom?: number } | null>(null);
  // The toolbar's pills (LYR-214): search, pick words and Book settings, as in Learn
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchScope, setSearchScope] = useState<'chapter' | 'book'>('chapter');
  const [searchPos, setSearchPos] = useState(0);
  const [markMode, setMarkMode] = useState(false);
  // The picked words, kept out of the screen's state, so a tap draws only the word it picks (LYR-330)
  const [picks] = useState(() => createWordPicks<{ word: string; line: number; occurrence: number }>());
  const [toast, setToast] = useState<string | null>(null);
  // The Undo of the toast saying what the picked words were set to
  const [toastUndo, setToastUndo] = useState<{ toast: string; run: () => unknown } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsClosing, setSettingsClosing] = useState(false);
  // The session timer's panel (LYR-357): a sheet on phones, a popover on wide layouts
  const [timerSheet, setTimerSheet] = useState<'open' | 'closing' | null>(null);
  const timerPopover = usePopover();
  // Listening's settings (LYR-419), the same way
  const [listenSheet, setListenSheet] = useState<'open' | 'closing' | null>(null);
  const listenPopover = usePopover();
  // The same popover under the headset, when the voice can't read the book and has no player to point at
  const noVoicePopover = usePopover();
  // Where the chapter select ends, which the settings sheet stops under (LYR-258)
  const [mainTop, setMainTop] = useState(0);
  const [headerTop, setHeaderTop] = useState(0);
  const [controlsEnd, setControlsEnd] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  // The same request while the dialog is open: a new one would start its fields again
  const snippetEdit = useMemo(() => (editOpen && snippet ? { edit: snippet } : null), [editOpen, snippetId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Book settings' language and Edit button act on the snippet
  const snippetSettings = snippet ? { editLabel: 'Edit snippet', onLanguage: (language: string) => useSnippets.getState().updateSnippet(snippet.id, { language }) } : {};
  const uiHidden = useReadingFocus((s) => s.hidden);
  // With the tab bar hidden nothing keeps the sheet's buttons off the system navbar (3-button nav can report 0)
  const safeBottom = useSafeAreaInsets().bottom;
  const navBarHideable = hasNavigationBar();
  const sheetBottomInset = uiHidden ? (navBarHideable ? safeBottom : Math.max(safeBottom, 48)) : 0;
  const barSpace = useFloatingBarSpace();
  // Hide UI also hides the system navigation buttons (a swipe from the edge shows them briefly)
  useEffect(() => {
    setNavigationBarHidden(uiHidden);
    return () => setNavigationBarHidden(false);
  }, [uiHidden]);
  const setUiHidden = useReadingFocus((s) => s.setHidden);
  const tapToHideMenus = useBookSettings((s) => s.tapToHideMenus);
  // LYR-234: the corner button fades out after hideButtonDelay seconds without scrolling and comes back on a scroll
  const hideButtonDelay = useBookSettings((s) => s.hideButtonDelay);
  const cornerOpacity = useSharedValue(1);
  const [cornerFaded, setCornerFaded] = useState(false);
  const listeningOn = useRef(false);
  const cornerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeCornerButton = useCallback(() => {
    if (cornerTimer.current) clearTimeout(cornerTimer.current);
    cornerOpacity.value = withTiming(1, { duration: 200 });
    setCornerFaded((faded) => (faded ? false : faded));
    // Pause stays in reach while the voice reads (LYR-419)
    if (listeningOn.current) return;
    cornerTimer.current = setTimeout(() => {
      cornerOpacity.value = withTiming(0, { duration: 400 });
      setCornerFaded(true);
    }, hideButtonDelay * 1000);
  }, [hideButtonDelay, cornerOpacity]);
  useEffect(() => {
    if (uiHidden) wakeCornerButton();
    return () => {
      if (cornerTimer.current) clearTimeout(cornerTimer.current);
    };
  }, [uiHidden, wakeCornerButton]);
  const cornerStyle = useAnimatedStyle(() => ({ opacity: cornerOpacity.value }));
  const [versionsOpen, setVersionsOpen] = useState(false);
  // Side by side as a top/bottom split (LYR-229): the lower pane's chapter list and search, and the bar being dragged
  const [versionChaptersOpen, setVersionChaptersOpen] = useState(false);
  const [vSearchOpen, setVSearchOpen] = useState(false);
  const [vSearchText, setVSearchText] = useState('');
  const [vSearchPos, setVSearchPos] = useState(0);
  // The split's size lives on the UI thread while the bar is dragged (LYR-229): the panes resize there, and the
  // screen (hundreds of words) isn't drawn again each frame; the size is saved once, when the drag ends
  const splitHeight = useSharedValue(0);
  const dragFrom = useSharedValue(0);
  const besideListRef = useRef<FlatList<string[]>>(null);
  const [headerWidth, setHeaderWidth] = useState(360);
  const pageRoom = useRef(0);
  // Tap the cover or title to shrink them into a mini-cover on the button row (LYR-227); tap the mini-cover to bring them back
  const coverMini = useReadingFocus((s) => s.coverMini);
  const setCoverMini = useReadingFocus((s) => s.setCoverMini);
  const miniProgress = useSharedValue(coverMini ? 1 : 0);
  useEffect(() => {
    miniProgress.value = withTiming(coverMini ? 1 : 0, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [coverMini, miniProgress]);
  const coverBoxStyle = useAnimatedStyle(() => {
    const b = coverBox(miniProgress.value);
    return { width: b.width, height: b.height };
  });
  const coverScaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: coverBox(miniProgress.value).scale }] }));
  const listRef = useRef<ReaderListHandle>(null);
  // The paragraph the page is about to open at; null once it's there
  const scrollTarget = useRef<number | null>(null);

  // The book named in the address or by Books becomes the current one
  // Not for a look from a saved context, which leaves the current book as it was
  useEffect(() => {
    if (!reimporting && !route.params?.peek && route.params?.bookId && route.params.bookId !== currentBookId && books.some((b) => b.id === route.params?.bookId)) {
      openBook(route.params.bookId);
    }
  }, [route.params?.peek, route.params?.bookId, currentBookId, books, openBook, reimporting]);
  // A snippet named in the address becomes what the Read tab shows
  useEffect(() => {
    if (!snippet || !bookId || route.params?.peek || route.params?.bookId !== bookId || bookId === currentBookId) return;
    showSnippet(bookId);
    void followOpenedLanguage('books', bookId, snippet.language);
  }, [snippet, bookId, route.params?.peek, route.params?.bookId, currentBookId, showSnippet]);
  // Whether the page shown is such a look: nothing about where it's scrolled to is saved
  const peeking = useRef(false);
  // Whose text is loaded: right after another book is asked for, the last one's is still here
  const textOf = useRef<string | null>(null);

  // The text, read once per book and again when it's rebuilt (LYR-227); the reader opens where it was left, or at the place asked for
  const textAt = book?.textAt;
  // Its text is only in Drive (LYR-219), or the one here is from before a reimport on another device (LYR-442): the
  // old one isn't shown, since the reading place counts the new one's chapters. Read again once it's downloaded
  const notHere = !!book?.notHere;
  useEffect(() => {
    if (!bookId) return;
    let cancelled = false;
    setOpenedFor(null);
    setVisible(null);
    setText(null);
    setLoadError(null);
    // A snippet's text is what was pasted (LYR-488): there's no file to read
    if (snippetId) {
      textOf.current = bookId;
      setText(snippet ? snippetText(snippet) : null);
      return;
    }
    // Read once the reimport is done, and opened at the place it moved to
    if (reimporting) return;
    // Its own line in the loading timer, so a slow open shows how much was reading and how much drawing
    timeLoadPart('Opening a book, reading its text', loadBookText(bookId))
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded) setLoadError("This book's text isn't on this device.");
        else if (notHere) setLoadError('This book was imported again on another device. Download its new text to go on reading.');
        textOf.current = bookId;
        setText(notHere ? null : loaded);
      })
      .catch((e) => !cancelled && setLoadError(`The book couldn't be opened: ${e instanceof Error ? e.message : String(e)}`));
    return () => {
      cancelled = true;
    };
  }, [bookId, notHere, textAt, reimporting]);
  // The linked version: its text, read once per version, then paired with the book's
  const [besideText, setBesideText] = useState<{ id: string; text: BookText | null } | null>(null);
  useEffect(() => {
    if (!sourceId) return;
    let cancelled = false;
    loadBookText(sourceId)
      .then((loaded) => !cancelled && setBesideText({ id: sourceId, text: loaded }))
      .catch(() => !cancelled && setBesideText({ id: sourceId, text: null }));
    return () => {
      cancelled = true;
    };
  }, [sourceId, source?.textAt, source?.notHere]);
  // The page waits only for a version it draws
  const besideLoading = !!besideId && besideText?.id !== besideId;
  const versionText = sourceId && besideText?.id === sourceId ? besideText.text : null;
  // Which opening (book and place asked for) the page shows. The page waits for it, so it's drawn once, at the right
  // place, and not from the chapter's start first (LYR-338)
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  // A look's sentence still to be scrolled to, and the route's params for the Back button
  const peekAt = useRef<BookPlace | null>(null);
  const peekScroll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekRoute = useRef(route.params);
  peekRoute.current = route.params;
  const rowOfRef = useRef<number[]>([]);
  const paragraphsRef = useRef<string[][]>([]);
  useEffect(() => () => {
    if (peekScroll.current) clearTimeout(peekScroll.current);
  }, []);
  // Another snippet, or this one's text changed: a tapped word, picks and search were of the text before (LYR-488)
  const snippetShown = snippet ? `${snippet.id}:${snippetAsBook(snippet).textAt}` : null;
  useEffect(() => {
    if (!snippetShown) return;
    setSelected(null);
    picks.clear();
    setSearchOpen(false);
    setSearchText('');
  }, [snippetShown, picks]);
  const openingFor = book ? `${book.id}:${route.params?.openKey ?? ''}` : null;
  // The place asked for is used once: a text rebuilt under the open reader reopens at the saved place (LYR-362)
  const askedFor = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!book || !text || textOf.current !== book.id || openedFor === openingFor) return;
    const at = (askedFor.current === openingFor ? undefined : route.params?.at) ?? book.position;
    askedFor.current = openingFor;
    peeking.current = !!route.params?.peek;
    // A word tapped before the look isn't on this page
    if (peeking.current) setSelected(null);
    peekAt.current = peeking.current ? at : null;
    setChapter(Math.min(at.chapter, text.chapters.length - 1));
    setVisible(null);
    scrollTarget.current = at.paragraph;
    setOpenedFor(openingFor);
  }, [book, text, route.params?.at, openingFor, openedFor]);

  const paragraphs = text?.chapters[chapter]?.paragraphs ?? NO_PARAGRAPHS;
  const languages = book?.languages ?? [];
  // How the book prints each paragraph (LYR-358)
  const looks = useMemo(() => stylesByParagraph(text?.chapters[chapter]), [text, chapter]);
  // The chapter's footnotes by sentence (LYR-314), and the one whose mark was tapped: the book's own, whose words
  // work as the page's do (LYR-486), or the version's beside it
  const [footnote, setFootnote] = useState<BookNote | null>(null);
  const [versionFootnote, setVersionFootnote] = useState<BookNote | null>(null);
  const chapterNotes = text?.chapters[chapter]?.notes;
  const notesByLine = useMemo(() => {
    const byLine = new Map<number, { at: number; label: string; onPress: () => void }[]>();
    for (const note of chapterNotes ?? []) {
      const line = bookLineIndex(note.paragraph, note.sentence);
      byLine.set(line, [...(byLine.get(line) ?? []), { at: note.at, label: note.label, onPress: () => {
        setSelected(null);
        setFootnote(note);
      } }]);
    }
    return byLine;
  }, [chapterNotes]);
  const notePages = useMemo(() => noteTexts(chapterNotes ?? [], book?.languages[0]), [chapterNotes, book?.languages[0]]);
  const openNote = footnote && notePages.paragraphsOf.has(footnote) ? footnote : null;
  // A paragraph's sentences and a sentence's place in the book, of the page or of a footnote, saved at its mark
  const sentencesAt = (p: number) => (isNoteParagraph(p) ? notePages.sentences.get(p) : paragraphs[p]) ?? [];
  const lineText = (line: number) => sentencesAt(Math.floor(line / 1000))[line % 1000];
  const placeOf = (p: number, s: number) => {
    const note = notePages.noteOf.get(p);
    return sentencePlace(chapter, note ? note.paragraph : p, note ? note.sentence : s);
  };
  useEffect(() => {
    setFootnote(null);
    setVersionFootnote(null);
  }, [book?.id, chapter]);

  // Pairing with the linked version (LYR-217): chapters in order, then paragraphs by length, then sentences where sure
  const chapterPairs = useMemo(() => (text && versionText ? pairChapters(text.chapters, versionText.chapters) : null), [text, versionText]);
  const ratio = useMemo(() => (text && versionText ? textRatio(text.chapters, versionText.chapters) : 1), [text, versionText]);
  const besideChapter = chapterPairs?.[chapter] ?? null;
  const besideParagraphs = versionText && besideChapter !== null ? versionText.chapters[besideChapter]?.paragraphs ?? NO_PARAGRAPHS : NO_PARAGRAPHS;
  const paired = besideChapter !== null && besideParagraphs.length > 0;
  const aloneRows = useMemo<ParagraphPair[]>(() => singleRows(paragraphs.length), [paragraphs.length]);
  const matchRows = useMemo<ParagraphPair[]>(
    () => (paired ? pairedRows(paragraphs, besideParagraphs, ratio) : aloneRows),
    [paired, paragraphs, besideParagraphs, ratio, aloneRows],
  );
  // The chapters next to this one are paired before they're asked for (LYR-308)
  useEffect(() => {
    if (!text || !versionText || !chapterPairs) return;
    return pairAhead(text.chapters, versionText.chapters, chapterPairs, chapter, ratio);
  }, [text, versionText, chapterPairs, chapter, ratio]);
  // The page is drawn in pairs only with the version beside it
  const shownPaired = paired && !!beside;
  const rows = shownPaired ? matchRows : aloneRows;
  const rowOf = useMemo(() => rowOfParagraph(rows, paragraphs.length), [rows, paragraphs.length]);
  rowOfRef.current = rowOf;
  paragraphsRef.current = paragraphs;
  // Each sentence's paired sentence: the meaning above a word and a saved context's translation come from it,
  // as from a song line's translation. Sentences pair one to one, one to two or two to one where the lengths are
  // sure (LYR-237), and a sentence picked in Word Details takes the match's place
  const sentenceMatches = useMemo(
    () => (paired ? besideMatches(matchRows, paragraphs, besideParagraphs, ratio) : new Map<number, { p: number; s: number }[]>()),
    [paired, matchRows, paragraphs, besideParagraphs, ratio],
  );
  const besidePicks = useBesideSentences((s) => s.picks);
  const loadBesidePicks = useBesideSentences((s) => s.load);
  useEffect(() => void loadBesidePicks(), [loadBesidePicks]);
  const pairedSentence = useMemo(() => {
    const map = new Map<number, string>();
    for (const [line, refs] of sentenceMatches) {
      const text = besideSentenceText(refs, besideParagraphs);
      if (text) map.set(line, text);
    }
    if (bookId && sourceId && paired) {
      const prefix = `${bookId}>${sourceId}@${chapter}.`;
      for (const [key, text] of Object.entries(besidePicks)) {
        if (!key.startsWith(prefix)) continue;
        const [p, s] = key.slice(prefix.length).split('.').map(Number);
        if (Number.isInteger(p) && Number.isInteger(s) && paragraphs[p]?.[s] !== undefined) map.set(bookLineIndex(p, s), text);
      }
    }
    return map;
  }, [sentenceMatches, besideParagraphs, besidePicks, bookId, sourceId, chapter, paired, paragraphs]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const flagsOf = (b?: typeof book) => (b?.languages ?? []).map((l) => getFlagForLanguage(l)).join(' ');
  const besideFlag = flagsOf(beside);
  const sourceFlag = flagsOf(source);

  // The Book settings (LYR-214): Learn's display settings, the reader's own copy, so the page looks like a song in Learn
  const words = useStoreWhileShown((s) => s.words);
  const loadBookSettings = useBookSettings((s) => s.load);
  useEffect(() => void loadBookSettings(), [loadBookSettings]);
  const fontSize = useBookSettings((s) => s.fontSize);
  const { bookFamily, versionFamily } = useReadingFonts(languages[0], beside?.languages[0], () => listRef.current?.keepPlace());
  const justifyText = useBookSettings((s) => s.justifyText);
  const blurTranslation = useBookSettings((s) => s.blurTranslation);
  const lineSpacing = useBookSettings((s) => s.lineSpacing);
  const pageWidth = useBookSettings((s) => s.pageWidth);
  const marginTop = useBookSettings((s) => s.marginTop);
  const marginBottom = useBookSettings((s) => s.marginBottom);
  const marginLeft = useBookSettings((s) => s.marginLeft);
  const marginRight = useBookSettings((s) => s.marginRight);
  const showIpa = useBookSettings((s) => s.showIpa);
  const showIpaBrackets = useBookSettings((s) => s.showIpaBrackets);
  const showEmoji = useBookSettings((s) => s.showEmoji);
  const showMeaning = useBookSettings((s) => s.showMeaning);
  const showMasteryLevelColors = useBookSettings((s) => s.showMasteryLevelColors);
  const quietKnownWords = useBookSettings((s) => s.quietKnownWords);
  const highlightNewWords = useBookSettings((s) => s.highlightNewWords);
  const wideWordSpacing = useBookSettings((s) => s.wideWordSpacing);
  const annotationGap = useBookSettings((s) => s.annotationGap);
  const framePadding = useBookSettings((s) => s.framePadding);
  const splitRatio = useBookSettings((s) => s.splitRatio);
  const setBookSettings = useBookSettings((s) => s.set);
  const topShare = useSharedValue(splitRatio);
  useEffect(() => {
    topShare.value = splitRatio;
  }, [splitRatio, topShare]);
  const topPaneStyle = useAnimatedStyle(() => ({ flex: topShare.value }));
  const bottomPaneStyle = useAnimatedStyle(() => ({ flex: 1 - topShare.value }));
  const saveSplitRatio = useCallback((ratio: number) => setBookSettings({ splitRatio: ratio }), [setBookSettings]);
  const setPickedWordsSkills = useStore((s) => s.setPickedWordsSkills);
  const ignoreWords = useStore((s) => s.ignoreWords);
  const focused = useIsFocused();
  // A book or snippet read, not a look from a saved context, is the text opened last (LYR-494)
  const readKind = snippetId ? 'snippet' : 'book';
  const readId = snippetId ? snippet?.id : book?.id;
  useEffect(() => {
    if (focused && readId && !route.params?.peek) useLastTexts.getState().record(readKind, readId);
  }, [focused, readId, route.params?.peek]);
  // The reader shows Learn's switch: Review and Write are Learn's (LYR-494)
  const changeMode = (next: LearnMode) => {
    if (next === 'write') (navigation.navigate as any)('Learn', { write: Date.now() }, { merge: true });
    else if (next === 'quiz' && !resumeHostedReview()) startDueReview();
  };
  // Reading counts towards the book's language (LYR-221)
  const bookLanguage = book?.languages?.[0];
  useEffect(() => {
    if (focused) setStudyLanguage(bookLanguage);
  }, [focused, bookLanguage]);
  // Opening the reader starts the reading session, or goes on with it (LYR-357). The time read goes to
  // the other devices on leaving it, and theirs is looked for on opening it (LYR-556)
  useEffect(() => {
    if (!focused) return;
    markReading();
    lookForTimerElsewhere();
    return shareTime;
  }, [focused]);
  const timerWhenHidden = useBookSettings((s) => s.timerWhenHidden);
  const ignoredWords = useStoreWhileShown((s) => s.ignoredWords);
  const knownLists = useStoreWhileShown((s) => s.knownLists);
  const compoundSplits = useStoreWhileShown((s) => s.compoundSplits);

  const [cacheLoaded, setCacheLoaded] = useState(isPreloadedIpaLoaded);
  useEffect(() => {
    void loadPreloadedIpa().then(() => setCacheLoaded(true));
  }, []);

  // Built once for the screen, not once per sentence: a chapter has hundreds
  const ctxFor = useMemo(() => ctxForWords(words), [words]);
  const ctx = useMemo(() => ctxFor(languages), [ctxFor, languages]);
  const isIgnored = useMemo(() => makeIgnoredWordChecker(ignoredWords), [ignoredWords]);
  const isListed = useMemo(() => makeKnownListChecker(knownLists), [knownLists]);
  const lookups = useMemo((): WordLookups => {
    const language = languages[0] || 'unknown';
    const knownGermanWords = buildKnownGermanWords(words);
    return keptLookups({
      saved: ctx.findSavedEntry,
      entry: ctx.findWordEntry,
      ignored: (candidate) => isIgnored(candidate, language, { languages }),
      listed: (candidate) => isListed(candidate, language),
      gap: () => undefined,
      compound: (candidate) => getCompoundParts(candidate, compoundSplits, knownGermanWords),
      splits: () => ctx.savedSplitPhrases,
    });
  }, [ctx, languages, words, isIgnored, isListed, compoundSplits]);
  const { drawn: drawnLookups, changePicked } = usePickedChange(picks, lookups);

  const [nativeLanguages] = useNativeLanguages();
  // LYR-473: the right panel stays open, listing the page's new words while nothing else is in it
  const keepPanel = useBookSettings((s) => s.keepPanel);
  const keptPanel = panelKept({ keep: keepPanel, isWide, layout: readerLayout({ paired: shownPaired, isWide }) });
  const newWords =
    keptPanel && visible
      ? newWordsOnPage(
          paragraphs,
          visible,
          languages[0] ?? '',
          (word) => !!ctx.findSavedEntry(word),
          (word) => isIgnored(word, languages[0] ?? 'unknown', { languages }) || isListed(word, languages[0] ?? ''),
        )
      : [];
  const noteWords = openNote
    ? wordsToPreload(
        notePages.paragraphsOf.get(openNote)!.map(sentencesAt),
        (word) => !!ctx.findSavedEntry(word),
        (word) => quietKnownWords && isListed(word, languages[0] ?? ''),
      )
    : [];
  const preload = useBookPreload({
    also: [...newWords.map((w) => w.word), ...noteWords],
    nativeLanguages,
    paragraphs,
    visible,
    languages,
    enabled: cacheLoaded && (showIpa || showMeaning || keptPanel) && navigation.isFocused(),
    isSaved: (word) => !!ctx.findSavedEntry(word),
    isQuiet: (word) => quietKnownWords && isListed(word, languages[0] ?? ''),
    isKnown: (word) => isListed(word, languages[0] ?? ''),
  });

  // Wide: Word Details opens in a panel on the right, as in Words (openWordDetails picks it)
  const lookupParams = useEmbeddedLookup((s) => s.params);
  // LYR-247: on wide web screens Book Display Settings can put it in a popover by the word, or on the left in
  // the sidebar's place, instead of the right panel
  const place = wordDetailsPlaceIn({ place: useBookSettings((s) => s.wordDetailsPlace), isWide, isWeb: Platform.OS === 'web' });
  const popoverOpen = place === 'popover' && !!lookupParams;
  // LYR-288: Word Details' header can move it, where the setting applies
  const placeSwitch = isWide && Platform.OS === 'web';
  const leftOpen = place === 'left' && !!lookupParams;
  const closeLookup = useCallback(() => useEmbeddedLookup.getState().dismiss(), []);
  // Closing Word Details (panel or popover) unselects the word on the page
  useEffect(() => onLookupDismissed(() => setSelected(null)), []);
  useEffect(() => {
    useReadingFocus.getState().setLookupOnLeft(leftOpen);
    return () => useReadingFocus.getState().setLookupOnLeft(false);
  }, [leftOpen]);
  // The popover points at the word: the element last pressed on the page (or focused, from the keyboard) is the word
  const pageAreaRef = useRef<View>(null);
  const mainRef = useRef<View>(null);
  const lastPressed = useRef<unknown>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<any>(null);
  // The quiz's popover is as tall as the quiz; about this tall until it's measured (LYR-444)
  const [quizHeight, setQuizHeight] = useState(380);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onDown = (e: Event) => {
      lastPressed.current = e.target;
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);
  useEffect(() => {
    let release = hostLookupWhile('Read', isWide && navigation.isFocused());
    const host = (hosting: boolean) => {
      release();
      release = hostLookupWhile('Read', isWide && hosting);
    };
    const offFocus = navigation.addListener('focus', () => host(true));
    const offBlur = navigation.addListener('blur', () => host(false));
    return () => {
      offFocus();
      offBlur();
      release();
    };
  }, [isWide, navigation]);

  // The sheet over the bottom of the reader, narrow only; closing slides it down before the word is let go of
  const [closingCard, setClosingCard] = useState(false);
  // A word just removed from its card, offered back with Undo for a few seconds
  const [removedWord, setRemovedWord] = useState<WordEntry | null>(null);
  const restoreWord = useStore((s) => s.restoreWord);
  useEffect(() => {
    if (!removedWord) return;
    const timer = setTimeout(() => setRemovedWord(null), 5000);
    return () => clearTimeout(timer);
  }, [removedWord]);
  const selectedEntry = selected ? findSavedWord(words, selected.word, languages[0] ?? '') : undefined;
  useAutoBaseForm(selectedEntry);
  const selectedSentence = selected ? lineText(selected.line) : undefined;
  const noteSelected = !!selected && isNoteParagraph(Math.floor(selected.line / 1000));
  const cardBook = book && selected ? { bookId: book.id, bookTitle: savedTitle, bookAt: placeOf(Math.floor(selected.line / 1000), selected.line % 1000) } : undefined;

  const [loadingWords, setLoadingWords] = useState<ReadonlySet<string>>(() => new Set());
  // A new word's card asks for its meaning before showing it (LYR-335)
  const selectedTap = selected ? tapKey(selected.word, selected.line, selected.occurrence) : null;
  const guessMeaningOf = selectedEntry ? guessSense(selectedEntry, selectedSentence, selected?.occurrence) : null;
  // A word saved within the hour isn't quizzed (LYR-348)
  const quizCooling = useQuizCooldown(selectedTap, selectedEntry, navigation);
  // No meaning quiz while the answer is in sight: the meanings above the words, or the version beside,
  // whose matching sentence is readable once a word is tapped, blurred or not
  // A word opened from the new words list, where it was blurred, is asked whatever the page shows (LYR-509)
  const quizGivenAway =
    (!!selected && shownMeanings.has(selected.word.toLowerCase())) ||
    (!selected?.fromNewWords && meaningQuizHidden(showMeaning, shownPaired && !!selected && !!pairedSentence.get(selected.line), false));
  // Wide: the quiz comes before the Word Editor, in its place (LYR-444)
  const guess = useLookupQuiz({
    entry: selectedEntry,
    sense: guessMeaningOf,
    tap: selectedTap,
    isWide,
    enabled: !markMode,
    coolingDown: quizCooling || quizGivenAway,
    givenAway: quizGivenAway,
    unsavable: !!selected && (isWordIgnored(ignoredWords, selected.word, languages[0] || 'unknown', { languages }) || isListed(selected.word, languages[0] ?? '')),
    loading: !!selected && loadingWords.has(tapKey(selected.word, selected.line, selected.occurrence)),
  });
  // Its meaning and emoji stay off the page until then, and while it's first looked up
  const guessHidden = !markMode && selected && ((isWide ? guess.step === 'loading' : !selectedEntry && !quizGivenAway) || guess.pending) ? selected.word : null;

  // Word Details reads what the linked version says for the tapped sentence, and what to pick another from (LYR-237)
  const setBesideLookup = useBesideSentences((s) => s.setLookup);
  useEffect(() => {
    // Kept after the word's sheet closes, since Word Details can still be open for it; Word Details checks the place
    if (!book || !source || !paired) {
      setBesideLookup(null);
      return;
    }
    if (!selected || !selectedSentence) return;
    // A footnote's sentence has no match beside it
    if (noteSelected) return setBesideLookup(null);
    const paragraph = Math.floor(selected.line / 1000);
    setBesideLookup({
      bookId: book.id,
      versionId: source.id,
      versionTitle: source.title,
      versionFlag: sourceFlag,
      at: sentencePlace(chapter, paragraph, selected.line % 1000),
      sentence: selectedSentence,
      matched: sentenceMatches.get(selected.line) ?? [],
      choices: besideChoices(matchRows, paragraph, besideParagraphs),
    });
  }, [selected?.line, selectedSentence, book?.id, source?.id, source?.title, sourceFlag, paired, chapter, sentenceMatches, matchRows, besideParagraphs]); // eslint-disable-line react-hooks/exhaustive-deps

  // The version's sentences that say a sentence of the book: the match, or the sentences a pick is made of
  const besideRefsOf = useCallback(
    (line: number) => {
      const matched = sentenceMatches.get(line) ?? [];
      const text = pairedSentence.get(line);
      if (!text || text === besideSentenceText(matched, besideParagraphs)) return matched;
      return refsOfText(text, besideChoices(matchRows, Math.floor(line / 1000), besideParagraphs));
    },
    [sentenceMatches, pairedSentence, besideParagraphs, matchRows],
  );
  // The version's sentence beside the tapped one, marked at a synonym when it has none of the meanings (LYR-561)
  useTappedSynonyms(selectedEntry, selected && paired ? besideSentenceText(besideRefsOf(selected.line), besideParagraphs) || undefined : undefined);
  // The selected word's meaning, marked where the version says the selected sentence, as Learn marks it in a
  // line's translation (LYR-237)
  const besideMeaning = useMemo(() => {
    if (!selected || !selectedEntry || !selectedSentence || !paired || guess.pending) return null;
    const refs = besideRefsOf(selected.line);
    const text = besideSentenceText(refs, besideParagraphs);
    if (!text) return null;
    const wordCtx = pickWordContext(selectedEntry.contexts, undefined, selectedSentence, selected.occurrence);
    const definitions = withWordForms(withSynonymsOf(
      meaningsToMark(
        [
          fittingMeaning(selectedEntry, wordCtx, text, peekWiktionaryDefinitions(selectedEntry.word, selectedEntry.language) ?? []),
          wordCtx?.definition,
        ],
        (selectedEntry.definitions ?? []).map((d) => d.text),
      ),
      selectedEntry.language,
    ));
    const ranges = findPickedHighlight(text, wordCtx) ?? (definitions.length ? findDefinitionHighlights(text, [definitions]) : null);
    return ranges?.length ? spreadRanges(refs, besideParagraphs, ranges) : null;
  }, [selected, selectedEntry, selectedSentence, paired, besideRefsOf, besideParagraphs, guess.pending]);
  // Web: the mouse over a sentence of the book marks the version's sentences that say it (LYR-237)
  const [hoveredLine, setHoveredLine] = useState<number | null>(null);
  const hoveredBeside = useMemo(() => new Set(hoveredLine === null || !paired ? [] : besideRefsOf(hoveredLine).map(refKey)), [hoveredLine, paired, besideRefsOf]);
  useEffect(() => setHoveredLine(null), [chapter, besideId]);
  // Blurred translation (LYR-287): only what says the selected word's sentence can be read
  const revealed = useMemo(
    () => revealedSentences(selected?.line ?? null, selected ? besideRefsOf(selected.line) : [], matchRows, besideParagraphs),
    [selected?.line, besideRefsOf, matchRows, besideParagraphs], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // The version's footnotes by sentence (LYR-314): its sentences are plain text, so their marks are raised characters
  const versionNotes = useMemo(() => {
    const byKey = new Map<string, BookNote[]>();
    for (const note of (besideChapter !== null ? versionText?.chapters[besideChapter]?.notes : undefined) ?? []) {
      const key = `${note.paragraph}.${note.sentence}`;
      byKey.set(key, [...(byKey.get(key) ?? []), note]);
    }
    return byKey;
  }, [versionText, besideChapter]);
  const besideLooks = useMemo(() => stylesByParagraph(besideChapter !== null ? versionText?.chapters[besideChapter] : undefined), [versionText, besideChapter]);
  // The voice that reads the book aloud (LYR-419). Its sentence is lit, and so is what the version beside says for it
  const sentenceLayouts = useRef<Record<string, { text: string; layout: LyricLineLayout }>>({});
  const toChapterRef = useRef<(next: number, at?: number) => void>(() => {});
  const listening = useBookListening({
    opening: openedFor && `${openedFor}@${textAt ?? ''}`,
    text: openedFor ? text : null,
    chapter,
    language: bookLanguage,
    versionLanguage: shownPaired ? beside?.languages[0] : undefined,
    versionOf: (line) => (shownPaired ? pairedSentence.get(line) ?? null : null),
    focused,
    openChapter: (next) => toChapterRef.current(next, 0),
    picks,
    layoutOf: (line) => sentenceLayouts.current[`${Math.floor(line / 1000)}:${line % 1000}`]?.layout,
    listRef,
    rows,
    rowOf,
    topParagraph: visible?.from ?? 0,
    onNoVoice: () => openListenSettings.current(),
    onFail: () => setToast('The voice stopped. Press Play to try again.'),
  });
  const { listener } = listening;
  useEffect(() => {
    listeningOn.current = listening.on;
    if (useReadingFocus.getState().hidden) wakeCornerButton();
  }, [listening.on, wakeCornerButton]);
  const openListenSettings = useRef(() => {});
  const [speedOpen, setSpeedOpen] = useState(false);
  useListenKeys(listener, !speedOpen && listening.on && focused && !chapterListOpen && !versionsOpen && !versionChaptersOpen && !editOpen && !footnote && !versionFootnote && !listenPopover.anchor && !timerPopover.anchor);
  const saidBeside = useMemo(() => new Set(listening.line === null || !shownPaired ? [] : besideRefsOf(listening.line).map(refKey)), [listening.line, shownPaired, besideRefsOf]);
  // A tapped word quiets the voice, and it goes on once the word is closed
  useEffect(() => {
    if (!selected) listener.release();
  }, [!selected, listener]); // eslint-disable-line react-hooks/exhaustive-deps
  const { onScroll: onListenScroll, isOwnScroll } = listening;
  const onPageScroll = useCallback(() => {
    onListenScroll();
    // The page moving along with the voice doesn't bring the corner's buttons back
    if (uiHidden && !isOwnScroll()) wakeCornerButton();
  }, [onListenScroll, uiHidden, wakeCornerButton]); // eslint-disable-line react-hooks/exhaustive-deps
  // A sentence of the version as the reader draws it: the hovered match lit, the selected word's meaning marked
  const versionSentence = (p: number, s: number, lead = '') => {
    const sentence = besideParagraphs[p]?.[s];
    if (!sentence) return null;
    const key = `${p}.${s}`;
    // Blurred in place, so nothing moves when it is revealed
    if (blurTranslation && !revealed.has(key) && !saidBeside.has(key)) return <React.Fragment key={key}>{lead}<Text style={[styles.blurred, versionFamily ? bookFontStyle(versionFamily) : undefined]}>{sentence}</Text></React.Fragment>;
    const spans = besideLooks.get(p)?.spans?.filter((span) => span.sentence === s);
    const pieces = splitBySpans(markedPieces(sentence, besideMeaning?.get(key)), spans);
    const hovered = hoveredBeside.has(key) || saidBeside.has(key);
    const notes = versionNotes.get(key);
    if (!hovered && !notes && !spans?.length && pieces.length === 1) return lead + sentence;
    return (
      <React.Fragment key={key}>
        {lead}
        {/* Plain spans: the app's Text sets its own size on a nested one, which would shrink the sentence on hover */}
        <SpanText style={hovered ? styles.besideHovered : undefined}>
          {insertMarks(pieces, notes ?? []).map((piece, i) =>
            'note' in piece ? (
              <SpanText key={i} style={styles.besideMark} onPress={() => setVersionFootnote(piece.note)} accessibilityRole="button" accessibilityLabel={`Footnote ${piece.note.label}`}>
                {raisedMark(piece.note.label)}
              </SpanText>
            ) : piece.marked || piece.span ? <SpanText key={i} style={[bookSpanFont(piece.span, besideLooks.get(p)?.bold, versionFamily), piece.marked && styles.besideMeaning]}>{piece.text}</SpanText> : piece.text,
          )}
        </SpanText>
      </React.Fragment>
    );
  };
  const versionParagraph = (p: number) => (besideParagraphs[p] ?? []).map((_, s) => versionSentence(p, s, s > 0 ? ' ' : ''));
  const versionLine = (line: number) => {
    const refs = besideRefsOf(line);
    if (refs.length) return refs.map((r, k) => versionSentence(r.p, r.s, k > 0 ? ' ' : ''));
    const text = pairedSentence.get(line) ?? '';
    return blurTranslation && selected?.line !== line && listening.line !== line ? <Text style={[styles.blurred, versionFamily ? bookFontStyle(versionFamily) : undefined]}>{text}</Text> : text;
  };

  // A tapped word is looked up and saved at Seen with its sentence, once per tap, as in a song's Learn (LYR-224),
  // so the sheet shows the same saved word's card: score, skills, Delete, Look up and Also in
  const selectedWordRef = useRef<string | null>(null);
  selectedWordRef.current = selected?.word ?? null;
  const autoSavedWordRef = useRef<string | null>(null);
  const { fetchingWord, justSavedWord } = useTapAutoSave({
    word: selected?.word ?? null,
    line: selectedSentence,
    lineIndex: selected?.line ?? null,
    occurrence: selected?.occurrence ?? 1,
    translationLine: selected ? pairedSentence.get(selected.line) : undefined,
    languages,
    saved: !!selectedEntry,
    ignored: !!selected && isWordIgnored(ignoredWords, selected.word, languages[0] || 'unknown', { languages }),
    source: cardBook ?? null,
    isKorean: ctx.isKoreanSong,
    elidedStartsOf: ctx.elidedStartsOf,
    selectedWordRef,
    autoSavedWordRef,
    onLowercased: (word) => setSelected((prev) => (prev ? { ...prev, word } : prev)),
    onLoading: (key, loading) => setLoadingWords((keys) => {
      if (keys.has(key) === loading) return keys;
      const next = new Set(keys);
      if (loading) next.add(key);
      else next.delete(key);
      return next;
    }),
  });

  const pressWord = useCallback(
    (paragraph: number, sentence: number, tapped: string, occurrence: number, fromNewWords?: boolean) => {
      if (!book) return;
      // Words apart, e.g. hört … auf, keep the … between them, which cleaning a single word takes out
      const cleaned = isSplitPhrase(tapped) ? tapped : cleanLyricWord(tapped);
      if (!cleaned || !isTappableLyric(cleaned)) return;
      const line = bookLineIndex(paragraph, sentence);
      // Pick mode: a tap picks the word (or lets it go), every time it comes up
      if (picks.isActive()) {
        picks.toggle(cleaned, { word: cleaned, line, occurrence });
        return;
      }
      listener.hold();
      // A word takes the settings' place: the sheet on phones, the right panel on wide layouts
      if (settingsOpen) {
        if (isWide) setSettingsOpen(false);
        else setSettingsClosing(true);
      }
      setTimerSheet((shown) => shown && 'closing');
      setListenSheet((shown) => shown && 'closing');
      autoSavedWordRef.current = null;
      clearAutoSaved();
      setSelected({ word: cleaned, line: bookLineIndex(paragraph, sentence), occurrence, fromNewWords });
      const saved = findSavedWord(useStore.getState().words, cleaned, languages[0] ?? '');
      // Narrow: the word opens in the sheet (as in a song's Learn), whose Look up button opens Word Details.
      // Wide: Word Details opens in the right panel at once
      if (!isWide) {
        setClosingCard(false);
        return;
      }
      // Kept in every place: switching to Popover from Word Details' header points at the same word (LYR-288)
      if (typeof document !== 'undefined') {
        const pressed = lastPressed.current as { isConnected?: boolean } | null;
        setPopoverAnchor(pressed?.isConnected ? pressed : document.activeElement);
      }
      openWordDetails(
        {
          word: cleaned,
          wordId: saved?.id,
          lyricsLine: sentencesAt(paragraph)[sentence],
          translationLine: pairedSentence.get(line),
          originalLanguages: languages,
          source: 'Learn',
          occurrence,
          bookId: book.id,
          bookTitle: savedTitle,
          bookAt: placeOf(paragraph, sentence),
        },
        { navigation },
      );
    },
    [book, chapter, isWide, languages, navigation, paragraphs, notePages, picks, settingsOpen, pairedSentence, place, listener],
  );

  // The rows call the latest press handlers, since a row kept from an earlier render holds its own (LYR-305)
  const pressWordRef = useRef(pressWord);
  pressWordRef.current = pressWord;
  const pageTapRef = useRef(() => {});

  const settings = { fontSize, showIpa, showIpaBrackets, showEmoji, showMeaning, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing, annotationGap, framePadding };

  const lineHeightRatio = LINE_HEIGHT_RATIO[lineSpacing];
  // Dragging across words selects them as a phrase, as in Learn (LYR-222): where each sentence's words are laid
  // out (in the paragraph) and how they were split; the words the finger is over light up by themselves (picks.drag)
  const wordRects = useRef<Record<string, (MeasuredRect | undefined)[]>>({});
  const dragStart = useRef<{ sentence: number; token: number } | null>(null);
  const fromEmpty = useRef(false);
  const swipeBack = useSwipeBack();
  // Web clicks the word a drag started on as it ends, which would take a long phrase's place with that word
  const justDragged = useRef(false);

  // The phrase last dragged across, to leave words out of it
  const [dragSelection, setDragSelection] = useState<(TrimPhrase & { paragraph: number; sentence: number; text: string }) | null>(null);
  const holdWord = (paragraph: number, sentence: number, at: number) => {
    const held = dragSelection;
    if (picks.isActive() || !held || held.paragraph !== paragraph || held.sentence !== sentence) return false;
    // Another word tapped since, or the sentence is another chapter's: the drag is over
    if (selected?.line !== bookLineIndex(paragraph, sentence) || held.text !== sentencesAt(paragraph)[sentence] || !isSelectedPhrase(held, selected.word)) return false;
    const index = phraseWordAt(held, at);
    if (index < 0) return false;
    const next = toggleWord(held, index);
    if (next) {
      const phrase = joinLineWords(next.kept);
      setDragSelection({ ...held, dropped: next.dropped });
      pressWordRef.current(paragraph, sentence, phrase, phraseOccurrenceAt(held.text, phrase, held.spans[next.kept[0].index][0]));
    }
    return true;
  };
  const holdWordRef = useRef(holdWord);
  holdWordRef.current = holdWord;

  const paragraphDrag = (index: number, sentences: string[]) => {
    const rectsOf = (s: number) => sentences[s] ? (wordRects.current[`${index}:${s}`] ?? []) : [];
    type At = Parameters<typeof liveRects>[1];
    const usable = (s: number, at: At) => {
      const layout = sentenceLayouts.current[`${index}:${s}`]?.layout;
      return liveRects(rectsOf(s), at).map((r, i) => (layout && layout.textWords[i]?.trim() && cleanLyricWord(layout.textWords[i]) ? r : undefined));
    };
    // `at` is the gesture event, which places the view its x and y are in; x and y may be where the drag began
    const wordAt = (x: number, y: number, at: At) => {
      let best: { sentence: number; token: number; dist: number } | null = null;
      sentences.forEach((_, s) => {
        const rects = usable(s, at);
        const token = findWordIndex(rects, x, y);
        const r = token >= 0 ? rects[token] : undefined;
        if (!r) return;
        const dy = y < r.y ? r.y - y : y > r.y + r.height ? y - r.y - r.height : 0;
        const dx = x < r.x ? r.x - x : x > r.x + r.width ? x - r.x - r.width : 0;
        const dist = dy * 10 + dx;
        if (!best || dist < best.dist) best = { sentence: s, token, dist };
      });
      return best as { sentence: number; token: number; dist: number } | null;
    };
    const rangeTo = (at: At) => {
      const start = dragStart.current;
      const sentenceLayout = start && sentenceLayouts.current[`${index}:${start.sentence}`];
      if (!start || !sentenceLayout) return null;
      // A drag stays in the sentence it started in
      const end = findWordIndex(usable(start.sentence, at), at.x, at.y);
      if (end < 0) return null;
      return { sentence: start.sentence, ...sentenceLayout, end };
    };
    return sidebarFirst(Gesture.Pan())
      .runOnJS(true)
      .activeOffsetX([-8, 8])
      .failOffsetY([-12, 12])
      .onStart((event) => {
        const x = event.x - event.translationX;
        const y = event.y - event.translationY;
        fromEmpty.current = Platform.OS === 'ios' && !sentences.some((_, s) => isOnWords(usable(s, event), x, y));
        const hit = fromEmpty.current ? null : wordAt(x, y, event);
        dragStart.current = hit ? { sentence: hit.sentence, token: hit.token } : null;
        const r = rangeTo(event);
        if (r && dragStart.current) {
          const p = draggedPhrase(r.layout.textWords, dragStart.current.token, r.end);
          picks.drag({ line: bookLineIndex(index, r.sentence), from: p.from, to: p.to });
        }
      })
      .onUpdate((event) => {
        const r = rangeTo(event);
        if (!r || !dragStart.current) return;
        const p = draggedPhrase(r.layout.textWords, dragStart.current.token, r.end);
        picks.drag({ line: bookLineIndex(index, r.sentence), from: p.from, to: p.to });
      })
      .onEnd((event) => {
        if (fromEmpty.current && isSwipeBack(event.translationX, event.velocityX)) swipeBack();
        const start = dragStart.current;
        const r = rangeTo(event);
        if (!start) return;
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 50);
        const info = sentenceLayouts.current[`${index}:${start.sentence}`];
        if (!info) return;
        const end = r ? r.end : start.token;
        const { textWords, tokenEnds, occurrenceMap } = info.layout;
        if (start.token === end) {
          pressWordRef.current(index, start.sentence, picks.isActive() ? ctx.pickTargetOf(textWords[end]) : textWords[end], occurrenceMap[end] || 1);
          return;
        }
        const phrase = bookDraggedPhrase(info.text, textWords, tokenEnds, start.token, end);
        if (!phrase) return;
        if (phrase.from === phrase.to) {
          const token = textWords[phrase.from];
          pressWordRef.current(index, start.sentence, picks.isActive() ? ctx.pickTargetOf(token) : token, occurrenceMap[phrase.from] || 1);
        } else if (picks.isActive()) {
          for (let j = phrase.from; j <= phrase.to; j++) {
            const token = ctx.pickTargetOf(textWords[j]);
            if (!picks.has(cleanLyricWord(token))) pressWordRef.current(index, start.sentence, token, occurrenceMap[j] || 1);
          }
        } else {
          pressWordRef.current(index, start.sentence, phrase.word, phrase.occurrence);
          // Three or more words dragged across can leave some out by holding them, as in Learn (LYR-471)
          const trim = trimPhrase(textWords.slice(phrase.from, phrase.to + 1), tokenEnds.slice(phrase.from, phrase.to + 1));
          setDragSelection(trim.words.length >= TRIM_WORDS ? { ...trim, paragraph: index, sentence: start.sentence, text: info.text } : null);
        }
      })
      .onFinalize(() => {
        dragStart.current = null;
        picks.drag(null);
      });
  };

  const paragraphGap = fontSize * PARAGRAPH_GAP_RATIO[lineSpacing];
  // Justified text (LYR-274): the words' spaces become the paragraph's columnGap; null lays it out as before
  const gapOf = (p: number) => (justifyText && canJustifyStyled(looks.get(p)) && canJustify(sentencesAt(p)) ? justifiedWordGap(fontSize, wideWordSpacing) : undefined);
  const justifiedStyle = (p: number) => {
    const gap = gapOf(p);
    return gap === undefined ? wordsAlign(looks.get(p)) : [styles.justified, { columnGap: gap }];
  };
  // Fills the last line, which stays at the left
  const lastLineFill = (p: number) => (gapOf(p) === undefined ? null : <View style={styles.lastLineFill} />);
  const renderSentence = (paragraph: number, s: number, sentence: string, looked: WordLookups) => {
    const translation = pairedSentence.get(bookLineIndex(paragraph, s));
    return renderLyricLine({
      text: sentence,
      lineIndex: bookLineIndex(paragraph, s),
      notes: notesByLine.get(bookLineIndex(paragraph, s)),
      isLoadingWord: (word, occurrence) => loadingWords.has(tapKey(word, bookLineIndex(paragraph, s), occurrence)),
      lineLanguages: languages,
      wordLanguagesOf: () => languages,
      ctx,
      lookups: looked,
      findWordContext: (entry, line, at) => pickWordContext(entry.contexts, undefined, line, at),
      fittingMeaning: (entry, wordCtx) => fittingMeaning(entry, wordCtx, translation, peekWiktionaryDefinitions(entry.word, entry.language) ?? []),
      settings: looks.get(paragraph)?.size ? { ...settings, fontSize: styledFontSize(looks.get(paragraph), fontSize) } : settings,
      spans: looks.get(paragraph)?.spans?.filter((span) => span.sentence === s),
      fontFamily: bookFamily,
      bold: looks.get(paragraph)?.bold,
      flagsOn: false,
      said: listening.line === bookLineIndex(paragraph, s),
      selectedWord: selected?.word ?? null,
      selectedLineIndex: selected?.line ?? null,
      selectedOccurrence: selected?.occurrence ?? 1,
      hideMeaningOf: guessHidden,
      isPreloadPending: preload.isPending,
      picks,
      onWordPress: (word, occurrence) => {
        if (!justDragged.current) pressWordRef.current(paragraph, s, word, occurrence);
      },
      onWordHold: (at) => holdWordRef.current(paragraph, s, at),
      inline: true,
      justifyGap: gapOf(paragraph),
      lineHeightRatio: styledLineRatio(looks.get(paragraph), lineHeightRatio),
      onWordLayout: (i) => (event) => {
        (wordRects.current[`${paragraph}:${s}`] ??= [])[i] = measuredRect(event);
      },
      wrap: (drawn, layout) => {
        sentenceLayouts.current[`${paragraph}:${s}`] = { text: sentence, layout };
        if (Platform.OS !== 'web' || !shownPaired || isNoteParagraph(paragraph)) return drawn;
        const line = bookLineIndex(paragraph, s);
        return (
          <View style={styles.sentenceHover} {...lineBlockHover((on) => setHoveredLine((prev) => (on ? line : prev === line ? null : prev)))}>
            {drawn}
          </View>
        );
      },
    });
  };
  const paragraphWords = (index: number, looked: WordLookups) =>
    [...sentencesAt(index).map((sentence, s) => (
      <React.Fragment key={s}>
        {s > 0 && gapOf(index) === undefined && <View style={{ width: styledFontSize(looks.get(index), fontSize) * 0.3 }} />}
        {renderSentence(index, s, sentence, looked)}
      </React.Fragment>
    )), <React.Fragment key="fill">{lastLineFill(index)}</React.Fragment>];
  // A paragraph of this book, where a drag across words selects a phrase (LYR-222); `only` keeps the drag to one
  // sentence when each sentence has its own line (line by line), since word places are measured in their own line
  const draggable = (p: number, child: React.ReactNode, only?: number) => {
    const sentences = sentencesAt(p);
    return <GestureDetector gesture={paragraphDrag(p, only === undefined ? sentences : sentences.map((t, i) => (i === only ? t : '')))}>{child}</GestureDetector>;
  };
  // The version's text: plain, but the same font size and line height as the book's own text, so the two columns match (LYR-246)
  const translationStyle = [versionTextStyle(fontSize, lineSpacing, Platform.OS === 'web' ? annotationExtra(showIpa, showMeaning) : 0), justifyText && styles.justifiedText, versionFamily ? bookFontStyle(versionFamily) : undefined];
  // The version's paragraphs keep their own book's look, and the space around them
  const versionStyle = (p: number) => {
    const look = besideLooks.get(p);
    if (!look) return translationStyle;
    const size = styledFontSize(look, fontSize);
    const extra = Platform.OS === 'web' ? annotationExtra(showIpa, showMeaning) : 0;
    return [translationStyle, { fontSize: size, lineHeight: Math.round(size * styledLineRatio(look, lineHeightRatio) + extra) }, look.align && { textAlign: look.align }, look.bold && styles.boldText, look.bold && versionFamily ? bookFontStyle(versionFamily, { bold: true }) : undefined];
  };
  const frameOf = (ps: number[]) => [styles.bookBox, paragraphFrame(looks, ps, paragraphGap, fontSize)];
  const besideFrame = (p: number, gap = paragraphGap) => [styles.bookBox, paragraphFrame(besideLooks, [p], gap, fontSize)];
  const translationOf = (row: ParagraphPair) => row.b.map((p) => (besideParagraphs[p] ?? []).join(' '));
  // Wide and nothing open on the right: the version gets the right column (LYR-217). Otherwise (phones, or Word
  // Details or Book settings on the right) the book takes the top pane and the version its own pane below (LYR-229)
  const layout = readerLayout({ paired: shownPaired, isWide });
  const sideBySide = layout === 'columns';
  // Menus hidden on a wide screen: the page text fills the room the sidebar left (LYR-244)
  const pageWide = pageFillsWidth({ sideBySide, isWide, uiHidden });
  const split = layout === 'split';
  // Wide, side by side: Word Details and Book settings take the version's column in place, so the page does not shift (LYR-240)
  const replacesVersion = panelReplacesVersion({ layout, panelOpen: isWide && (settingsOpen || (!!lookupParams && place === 'right')), bookResultsShown: searchOpen && searchScope === 'book' && !!searchText.trim() });
  // What sits at the side slides in and out (LYR-459; the phone's sheets slide by themselves). Book settings and
  // Word Details share the right one, so one taking the other's place doesn't move. What it pushes aside (the
  // header's buttons, the page) glides over from where it was
  const rightSlide = useSidePanel(
    keptPanel || (isWide && (settingsOpen || (!!lookupParams && place === 'right'))),
    () => ({ room: pageRoom.current, restore: listRef.current?.keepPlace() }),
    ({ restore }) => restore?.(),
  );
  const leftSlide = useSidePanel(leftOpen);
  const sidebarWidth = useSidebarWidth(sidebarWidthOf);
  // Page width and margins from Book settings (LYR-264)
  const margins = pageMarginStyles(
    { pageWidth, marginTop, marginBottom, marginLeft, marginRight },
    { isWide, columnWidth: pageWide ? 1600 : 820, panelOnRight: replacesVersion, bottomInset: sheetBottomInset },
  );
  // Beside the page, the panel narrows it; over the version's column, it moves nothing
  const inColumn = rightSlide.sliding === 'out' ? layout === 'columns' : replacesVersion;
  const pushed = inColumn ? 0 : SIDE_PANEL_WIDTH;
  const bookPage = framedPage(margins);
  const sideRoom = margins.sides.marginLeft + margins.sides.marginRight;
  // The page's room without the panel, as measured before this slide changed it
  const openRoom = (rightSlide.measured?.room ?? 0) + (rightSlide.sliding === 'out' ? pushed : 0) - sideRoom;
  const pageShift = pageCentred(sideBySide) ? columnShift(openRoom, pushed, margins.content.maxWidth) : 0;
  // The left panel takes the sidebar's place, so the page's middle moves half of what the panel is wider by
  const leftShift = (SIDE_PANEL_WIDTH - sidebarWidth) / 2;
  // What each drawn row looked up about its words (LYR-330), so a change to the saved or ignored words draws again
  // only the rows with those words, as Learn does by line, not the whole page
  const rowLookups = useRef(new WeakMap<ParagraphPair, RowLookups>());
  const renderRowContent = ({ item: row }: { item: ParagraphPair; index: number }, notes: LineLookupNotes) => {
    const looked = noteRowLookups(rowLookups.current, row, drawnLookups, notes);
    const found = foundParagraph !== null && row.a.includes(foundParagraph);
    if (!shownPaired) {
      const p = row.a[0];
      return draggable(p, <View style={[styles.paragraph, justifiedStyle(p), frameOf([p]), found && styles.foundParagraph]}>{paragraphWords(p, looked)}</View>);
    }
    // Split: the top pane has only the book; the version is in the lower pane
    if (split) {
      return (
        <View>
          {row.a.map((p) => (
            <React.Fragment key={p}>
              {draggable(p, <View style={[styles.paragraph, justifiedStyle(p), frameOf([p]), found && styles.foundParagraph]}>{paragraphWords(p, looked)}</View>)}
            </React.Fragment>
          ))}
        </View>
      );
    }
    const theirs = translationOf(row);
    if (sideBySide) {
      return (
        <View style={[styles.pairRow, found && styles.foundParagraph]}>
          <View style={styles.pairColumn}>
            {row.a.map((p) => (
              <React.Fragment key={p}>{draggable(p, <View style={[styles.paragraph, justifiedStyle(p), frameOf([p])]}>{paragraphWords(p, looked)}</View>)}</React.Fragment>
            ))}
          </View>
          <View style={styles.pairColumn}>
            {row.b.map((p) => (
              <View key={p} style={besideFrame(p)}>
                <Text style={[styles.translation, versionStyle(p)]}>{versionParagraph(p)}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    }
    // Close translation: each sentence on its own line with its pair under it, like Learn Song
    if (row.lines) {
      return (
        <View style={[frameOf(row.a), found && styles.foundParagraph]}>
          {row.a.flatMap((p) =>
            (paragraphs[p] ?? []).map((sentence, s) => (
              <View key={`${p}:${s}`} style={styles.linePair}>
                {draggable(p, <View style={[styles.paragraph, justifiedStyle(p)]}>{renderSentence(p, s, sentence, looked)}{lastLineFill(p)}</View>, s)}
                <Text style={[styles.translation, translationStyle]}>
                  {`${besideFlag} `}
                  {versionLine(bookLineIndex(p, s))}
                </Text>
              </View>
            )),
          )}
        </View>
      );
    }
    // Otherwise the paragraph, then its translation under it
    return (
      <View style={[row.a.length > 0 ? frameOf(row.a) : { marginBottom: paragraphGap }, found && styles.foundParagraph]}>
        {row.a.map((p, k) => (
          <React.Fragment key={p}>{draggable(p, <View style={[styles.paragraph, justifiedStyle(p), k > 0 && { marginTop: paragraphGap * 0.5 }]}>{paragraphWords(p, looked)}</View>)}</React.Fragment>
        ))}
        {theirs.length > 0 && (
          <View style={[styles.translationBlock, row.a.length > 0 && { marginTop: 6 }]}>
            {row.b.map((p, k) => (
              <Text key={k} style={[styles.translation, versionStyle(p)]}>
                {k === 0 && `${besideFlag} `}
                {versionParagraph(p)}
              </Text>
            ))}
          </View>
        )}
      </View>
    );
  };

  // A tap on the page away from a word hides the menus or brings them back (LYR-214, Book settings can turn it off)
  // The row is not a keyboard stop and has no browser outline, which web showed on Esc, Cmd or Shift after a click (LYR-249)
  // An open popover takes the tap instead: it closes, as a tap away from a popover does (LYR-247)
  // By the setting, not by whether the popover is open: wrapping a row on the click that opens it rebuilds the
  // clicked word, and the popover, left pointing at the old one, wouldn't show until a second click (LYR-292).
  // Nor by pick mode, which would build every word on the page again as it starts and ends (LYR-330): pageTap skips it
  const renderRow = (info: { item: ParagraphPair; index: number }, notes: LineLookupNotes) =>
    tapToHideMenus || place === 'popover' ? (
      <Pressable onPress={() => pageTapRef.current()} accessible={false} tabIndex={-1} style={styles.pageTap}>
        {renderRowContent(info, notes)}
      </Pressable>
    ) : (
      renderRowContent(info, notes)
    );

  // The list's items are rows (a paragraph, or a paragraph pair with a version beside); the place is kept in paragraphs
  const onRowsShown = useCallback((shown: ParagraphPair[]) => {
    const ours = shown.flatMap((row) => row.a);
    if (!ours.length) return;
    const theirs = shown.flatMap((row) => row.b);
    setVisible({ from: Math.min(...ours), to: Math.max(...ours), besideFrom: theirs.length ? Math.min(...theirs) : undefined });
  }, []);

  // The place is saved as the reader scrolls: the first paragraph on screen, and the version's too, so it opens
  // at the same place when read on its own
  const currentBook = useRef(book);
  currentBook.current = book;
  const besidePlace = useRef<{ id?: string; chapter: number | null }>({ chapter: null });
  besidePlace.current = { id: besideId, chapter: besideChapter };
  // Saved once the page stays still (LYR-303): each save changes the books list, which draws the reader, Word
  // Details and Books again, writes the list and syncs, so saving on every scroll step made scrolling slow
  const placeSaver = useMemo(() => createPlaceSaver((id, place) => useBooks.getState().setPosition(id, place)), []);
  useEffect(() => {
    if (!visible || !currentBook.current || scrollTarget.current !== null || peeking.current) return;
    // A snippet is short and opens at its start (LYR-488)
    if (isSnippetBookId(currentBook.current.id)) return;
    placeSaver.note(currentBook.current.id, { chapter, paragraph: visible.from });
    // Each chapter's own place too, for switching back to it (LYR-355)
    noteChapterPlace(currentBook.current.id, currentBook.current.textAt, chapter, visible.from);
    const other = besidePlace.current;
    if (other.id && other.chapter !== null && visible.besideFrom !== undefined) placeSaver.note(other.id, { chapter: other.chapter, paragraph: visible.besideFrom });
  }, [visible, chapter, placeSaver]);
  useEffect(() => void loadChapterPlaces(), []);
  // A place still waiting counts the chapters of the text before it was rebuilt (a reimport ending under the reader)
  useEffect(() => {
    if (bookId) placeSaver.forget(bookId);
  }, [book?.textAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // The place waiting is saved when the reader is left, another book opens, or the app goes to the background
  useEffect(() => () => placeSaver.flush(), [bookId, placeSaver]);
  useEffect(() => {
    const offBlur = navigation.addListener('blur', () => placeSaver.flush());
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && placeSaver.flush());
    return () => {
      offBlur();
      sub.remove();
    };
  }, [navigation, placeSaver]);

  // The headings inside this chapter, for the chapter button to name the one being read (LYR-423)
  const sections = useMemo(() => {
    const open = text?.chapters[chapter];
    return open ? chapterSections(open) : [];
  }, [text, chapter]);

  // The page is drawn from the paragraph the book was left at (ReaderList). A new chapter, place or version beside
  // opens it again: with another version (or none) the rows change, so it opens at the paragraph that was at the top
  const pageKey = `${openedFor}:${chapter}:${shownPaired ? besideId : ''}`;
  const openParagraph = scrollTarget.current ?? visible?.from ?? 0;
  const onPageOpened = useCallback(() => {
    scrollTarget.current = null;
    const to = peekAt.current;
    peekAt.current = null;
    if (!to?.sentence) return;
    // A sentence far down a long paragraph comes into view once the page has settled
    if (peekScroll.current) clearTimeout(peekScroll.current);
    peekScroll.current = setTimeout(() => {
      const share = sentenceShare(paragraphsRef.current[to.paragraph] ?? [], to.sentence!);
      listRef.current?.scrollToRow(rowOfRef.current[to.paragraph] ?? to.paragraph, { offset: (height) => Math.max(0, share * height - PEEK_HEADROOM) });
    }, PEEK_SCROLL_MS);
  }, []);
  const windowSize = useWindowDimensions();
  const rowSizes = useMemo(() => rowLengths(rows, paragraphs), [rows, paragraphs]);
  const pageSize = pageChars(sideBySide ? 410 : Math.min(windowSize.width, 820), split ? windowSize.height / 2 : windowSize.height, fontSize);

  // Without a paragraph asked for, another chapter opens where it was left, and the one on screen at its start
  const goToChapter = (next: number, at?: number) => {
    if (!text || next < 0 || next >= text.chapters.length) return;
    const paragraph = at ?? (next === chapter || !book ? 0 : chapterPlace(book.id, book.textAt, next));
    setChapter(next);
    setSelected(null);
    picks.clear();
    if (next === chapter) listRef.current?.scrollToRow(rowOf[paragraph] ?? 0);
    else {
      setVisible(null);
      scrollTarget.current = paragraph;
    }
    if (book && !peeking.current) {
      placeSaver.forget(book.id);
      setPosition(book.id, { chapter: next, paragraph });
    }
  };
  toChapterRef.current = goToChapter;
  // The reader's own way to another chapter or heading takes the voice along
  const pickChapter = (next: number, at?: number) => {
    goToChapter(next, at);
    if (text && listening.on && next >= 0 && next < text.chapters.length) {
      listener.moveTo(placeAt(text.chapters, next, at ?? (next === chapter || !book ? 0 : chapterPlace(book.id, book.textAt, next))));
    }
  };

  // Search (LYR-214): this chapter steps through its sentences that have the text; the whole book lists them by chapter
  // The whole book is searched a moment after the typing, so a key is drawn first (LYR-305)
  const bookSearchText = useDeferredValue(searchText);
  const chapterMatches = useMemo(() => (searchOpen ? findInChapter(paragraphs, searchText, chapter) : []), [searchOpen, paragraphs, searchText, chapter]);
  const bookMatches = useMemo(
    () => (searchOpen && searchScope === 'book' && text ? findInBook(text.chapters, bookSearchText) : null),
    [searchOpen, searchScope, text, bookSearchText]
  );
  useEffect(() => setSearchPos(0), [searchText, chapter]);
  const found = searchOpen && searchScope === 'chapter' ? chapterMatches[searchPos] : undefined;
  // The paragraph a look opened at is tinted like a search match, so its sentence is easy to find
  const lookedAt = route.params?.peek && route.params.at?.chapter === chapter && openedFor === openingFor ? route.params.at.paragraph : null;
  const foundParagraph = found?.paragraph ?? lookedAt;
  // The found sentence's paragraph comes into view
  useEffect(() => {
    if (!found) return;
    const timer = setTimeout(() => listRef.current?.scrollToRow(rowOf[found.paragraph] ?? found.paragraph, { animated: true, viewPosition: 0.3 }), 60);
    return () => clearTimeout(timer);
  }, [found?.paragraph, found?.sentence]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepSearch = (by: number) => {
    if (chapterMatches.length) setSearchPos((searchPos + by + chapterMatches.length) % chapterMatches.length);
  };
  // A whole-book result opens its chapter at the sentence, then the search steps through that chapter
  const pendingFind = useRef<BookMatch | null>(null);
  const openMatch = (match: BookMatch) => {
    pendingFind.current = match;
    setSearchScope('chapter');
    if (match.chapter !== chapter) pickChapter(match.chapter, match.paragraph);
  };
  useEffect(() => {
    const want = pendingFind.current;
    if (!want || want.chapter !== chapter || !chapterMatches.length) return;
    pendingFind.current = null;
    const at = chapterMatches.findIndex((m) => m.paragraph === want.paragraph && m.sentence === want.sentence);
    if (at >= 0) setSearchPos(at);
  }, [chapterMatches, chapter]);
  const closeSearch = () => {
    setSearchOpen(false);
    setSearchText('');
    setSearchScope('chapter');
  };
  const searchInputRef = useRef<TextInput>(null);

  // The split's lower pane (LYR-229) follows the book: it scrolls to the version's paragraphs paired with the first
  // paragraph on screen, and marks them. Its own search, while open, moves it instead.
  const hitBeside = useMemo(() => (split && visible ? pairedBeside(rows, visible.from) : []), [split, visible, rows]);
  useEffect(() => {
    if (!split || vSearchOpen || !hitBeside.length) return;
    const timer = setTimeout(() => besideListRef.current?.scrollToIndex({ index: hitBeside[0], animated: true, viewPosition: 0 }), 60);
    return () => clearTimeout(timer);
  }, [split, vSearchOpen, hitBeside[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  // The lower pane's search finds text in the version's chapter; the book above follows to the paired paragraph
  const vMatches = useMemo(
    () => (split && vSearchOpen && besideChapter !== null ? findInChapter(besideParagraphs, vSearchText, besideChapter) : []),
    [split, vSearchOpen, besideParagraphs, vSearchText, besideChapter],
  );
  useEffect(() => setVSearchPos(0), [vSearchText, besideChapter]);
  const vFound = vMatches[vSearchPos];
  useEffect(() => {
    if (!vFound) return;
    const timer = setTimeout(() => {
      besideListRef.current?.scrollToIndex({ index: vFound.paragraph, animated: true, viewPosition: 0.2 });
      listRef.current?.scrollToRow(rowOfBeside(rows, vFound.paragraph), { animated: true, viewPosition: 0 });
    }, 60);
    return () => clearTimeout(timer);
  }, [vFound?.paragraph, vFound?.sentence]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepVSearch = (by: number) => {
    if (vMatches.length) setVSearchPos((vSearchPos + by + vMatches.length) % vMatches.length);
  };
  const closeVSearch = () => {
    setVSearchOpen(false);
    setVSearchText('');
  };
  useEffect(() => {
    if (!split) closeVSearch();
  }, [split]);
  // A chapter picked from the version's list: the book goes to the chapter paired with it, and for a heading to the
  // paragraph paired with that (LYR-415)
  const pickVersionChapter = (versionChapter: number, paragraph?: number) => {
    setVersionChaptersOpen(false);
    if (!text || !versionText || !chapterPairs) return;
    const next = bookChapterFor(chapterPairs, versionChapter);
    if (paragraph !== undefined && chapterPairs[next] === versionChapter) {
      const pairs = pairedRows(text.chapters[next].paragraphs, versionText.chapters[versionChapter].paragraphs, ratio);
      pickChapter(next, bookParagraphFor(pairs, paragraph));
      return;
    }
    if (next !== chapter) pickChapter(next);
  };
  // Dragging the bar between the panes resizes them; the size is kept in Book settings
  const splitDrag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-4, 4])
        .onStart(() => {
          dragFrom.value = topShare.value;
        })
        .onUpdate((e) => {
          topShare.value = draggedSplitRatio(dragFrom.value, e.translationY, splitHeight.value);
        })
        .onEnd(() => {
          scheduleOnRN(saveSplitRatio, topShare.value);
        }),
    [dragFrom, topShare, splitHeight, saveSplitRatio],
  );
  const barParts = splitBarParts({ uiHidden, searchOpen: vSearchOpen });
  useFindShortcut({
    isFocused: () => focused,
    onFind: () => (searchOpen ? searchInputRef.current?.focus() : setSearchOpen(true)),
    searchOpen,
    onClose: closeSearch,
    canFind: !!text,
  });

  // Pick words (LYR-214), as Learn's check-all pill: tapped words are picked, then set to a level or ignored
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toastUndo?.toast === toast ? UNDO_MS : 3000);
    return () => clearTimeout(timer);
  }, [toast, toastUndo]);
  const closeTimer = () => setTimerSheet((shown) => shown && 'closing');
  const closeListen = () => {
    listenPopover.close();
    noVoicePopover.close();
    setListenSheet((shown) => shown && 'closing');
  };
  const startMarkMode = () => {
    setSelected(null);
    setSettingsOpen(false);
    closeTimer();
    picks.start();
    setMarkMode(true);
  };
  // A chapter just opened offers its due words first (LYR-370), while only its page shows
  const warmUp = useWarmUp(
    book && `book:${book.id}:${chapter}`,
    focused && !snippetId && !!text && !!openedFor && !uiHidden && !selected && !lookupParams && !searchOpen && !vSearchOpen && !settingsOpen && !timerSheet && !listening.on && !listenSheet && !markMode && !chapterListOpen && !versionsOpen,
    () => {
      const { words: all, excludedLanguages } = useStore.getState();
      if (!book) return [];
      const due = dueWords(chapterWords(all, book.id, chapter), Date.now(), all);
      return due.filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language));
    }
  );
  const startWarmUp = () => {
    warmUp.dismiss();
    if (!book) return;
    const bookId = book.id;
    const { words: all, songs } = useStore.getState();
    const due = dueWords(chapterWords(all, bookId, chapter), Date.now(), all).filter(canReview);
    const items = buildDueReview(due, all, songs, WARM_UP_SIZE);
    const onDone = () => {
      endReview();
      openBookInReader(bookId);
    };
    if (items.length) startReview({ dueItems: items, startSize: items.length, onDone });
  };
  const exitMarkMode = () => {
    picks.stop();
    setMarkMode(false);
  };
  const sentenceOf = (line: number) => lineText(line) ?? '';
  const setPicked = (change: PickedChange) => {
    if (!book || picks.size() === 0) return;
    const language = languages[0];
    if (!language) return;
    const picked = picks.values().map((item) => {
      const saved = ctx.findSavedEntry(item.word);
      if (saved) return { word: item.word, savedId: saved.id, context: { context: sentenceOf(item.line) } };
      const cached = getPreloadedWord(language, item.word);
      const definition = getFreshPreloadedWord(language, item.word)?.definitions?.[0];
      return {
        word: item.word,
        pronunciation: cached?.ipa || undefined,
        context: {
          context: sentenceOf(item.line),
          definition: definition?.text,
          partOfSpeech: definition ? normalizePartOfSpeech(definition.partOfSpeech) : undefined,
          fromSong: true,
          occurrence: item.occurrence,
          bookId: book.id,
          bookTitle: savedTitle,
          bookAt: placeOf(Math.floor(item.line / 1000), item.line % 1000),
        },
      };
    });
    // The menu closes and the toast shows first, and the words change right after
    const done = pickedChangeText(picked.length, change);
    setToast(done);
    setToastUndo(null);
    changePicked(() => void setPickedWordsSkills(picked, language, change).then((undo) => undo && setToastUndo({ toast: done, run: undo })));
  };
  // Ignores the picked words that aren't saved; saved ones are left as they are
  const pickedWords = (): SkillWord[] =>
    picks.values().map((item) => ctx.findSavedEntry(item.word) ?? { word: item.word, language: languages[0] ?? 'unknown', contexts: [] });

  const ignorePicked = () => {
    if (picks.size() === 0) return;
    const language = languages[0] || 'unknown';
    let skipped = 0;
    const toIgnore: string[] = [];
    for (const item of picks.values()) {
      if (ctx.findSavedEntry(item.word)) skipped++;
      else if (!isWordIgnored(ignoredWords, item.word, language, { languages })) toIgnore.push(item.word);
    }
    const done = `Ignored ${toIgnore.length} ${toIgnore.length === 1 ? 'word' : 'words'}`;
    setToast(skipped ? `${done}, ${skipped} saved left as is` : done);
    changePicked(() => {
      if (toIgnore.length) void ignoreWords(toIgnore, language);
    });
  };

  // Book settings (LYR-214): a sheet over the page on phones, the right panel on wide layouts
  const openSettings = () => {
    if (settingsOpen) {
      if (isWide) setSettingsOpen(false);
      else setSettingsClosing(true);
      return;
    }
    exitMarkMode();
    closeTimer();
    closeListen();
    if (!isWide && selected) setClosingCard(true);
    setSettingsClosing(false);
    setSettingsOpen(true);
  };
  const toggleTimer = () => {
    if (isWide) return timerPopover.open();
    if (timerSheet === 'open') return closeTimer();
    exitMarkMode();
    if (settingsOpen) closeSettings();
    closeListen();
    if (selected) setClosingCard(true);
    setTimerSheet('open');
  };
  const toggleListenSettings = () => {
    if (isWide) return listening.on ? listenPopover.open() : noVoicePopover.open();
    if (listenSheet === 'open') return closeListen();
    exitMarkMode();
    if (settingsOpen) closeSettings();
    closeTimer();
    if (selected) setClosingCard(true);
    setListenSheet('open');
  };
  openListenSettings.current = toggleListenSettings;
  const toggleListening = () => {
    if (listening.on) return listener.stop();
    // A word's own sentence, else where the voice was stopped, else the first sentence on screen
    void listening.start(noteSelected ? undefined : selected?.line);
    if (!isWide && selected) setClosingCard(true);
    // Space then plays and pauses instead of pressing this button again
    if (typeof document !== 'undefined') (document.activeElement as HTMLElement | null)?.blur?.();
  };
  const listenFromWord = () => {
    if (!selected) return;
    // Closed once the voice is there, or closing would first send it on from where it was
    if (isWide) void listening.start(selected.line).then(closeLookup);
    else {
      void listening.start(selected.line);
      setClosingCard(true);
    }
  };
  const closeSettings = () => (isWide ? setSettingsOpen(false) : setSettingsClosing(true));
  // Offered only while Listen is on (LYR-501). The voice reads the page, so a footnote's word has nothing to listen from
  const listenHere = noteSelected || !listening.on ? undefined : listenFromWord;
  const closeFootnote = () => {
    if (noteSelected) {
      setSelected(null);
      if (lookupParams) closeLookup();
    }
    setFootnote(null);
  };
  // Escape or a tap beside the footnote closes its word first, then the footnote
  const dismissFootnote = () => {
    if (noteSelected && !isWide) setClosingCard(true);
    else if (noteSelected && popoverOpen) closeLookup();
    else closeFootnote();
  };
  // How much of the screen the word's sheet covers, so the footnote stays above it
  const [sheetHeight, setSheetHeight] = useState(0);

  // Hide reading UI (LYR-214): the header, pills and tab bar go; what's open over the page closes first
  const hideUi = () => {
    if (settingsOpen) closeSettings();
    closeTimer();
    closeListen();
    if (searchOpen) closeSearch();
    closeVSearch();
    if (markMode) exitMarkMode();
    setUiHidden(true);
    void AsyncStorage.getItem(FOCUS_HINT_KEY).then((seen) => {
      if (seen) return;
      setToast('Tap the page or the corner button to show the menus');
      void AsyncStorage.setItem(FOCUS_HINT_KEY, '1');
    });
  };
  const pageTap = () => {
    if (picks.isActive()) return;
    if (popoverOpen) closeLookup();
    else if (!tapToHideMenus) return;
    else if (!isWide && selected) setClosingCard(true);
    else if (settingsOpen && !settingsClosing) closeSettings();
    else if (timerSheet === 'open') closeTimer();
    else if (listenSheet === 'open') closeListen();
    else if (uiHidden) setUiHidden(false);
    else hideUi();
  };
  pageTapRef.current = pageTap;
  // The menus come back when the reader is left, so the tab bar is never gone elsewhere
  useFocusEffect(useCallback(() => () => useReadingFocus.getState().setHidden(false), []));

  // Android Back (LYR-214): closes what's open over the page first (settings, the word, pick mode, search),
  // then goes back to the Books list
  const backState = { listenOpen: listenSheet === 'open', timerOpen: timerSheet === 'open', settingsOpen, settingsClosing, selected: !isWide && !!selected, footnote: !!openNote || !!versionFootnote, uiHidden, markMode, searchOpen: searchOpen || vSearchOpen };
  const backStateRef = useRef(backState);
  backStateRef.current = backState;
  const closeBothSearches = () => {
    closeSearch();
    closeVSearch();
  };
  const backActions = useRef({ closeFootnote: () => {}, closeListen, closeTimer, closeSettings, closeCard: () => setClosingCard(true), exitMarkMode, closeSearch: closeBothSearches });
  backActions.current = { closeFootnote: () => {
    setFootnote(null);
    setVersionFootnote(null);
  }, closeListen, closeTimer, closeSettings, closeCard: () => setClosingCard(true), exitMarkMode, closeSearch: closeBothSearches };
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      const sub = appBack.addEventListener('hardwareBackPress', () => {
        const step = readerBackStep(backStateRef.current);
        if (step === 'listen') backActions.current.closeListen();
        else if (step === 'timer') backActions.current.closeTimer();
        else if (step === 'settings') backActions.current.closeSettings();
        else if (step === 'word') backActions.current.closeCard();
        else if (step === 'footnote') backActions.current.closeFootnote();
        else if (step === 'menus') useReadingFocus.getState().setHidden(false);
        else if (step === 'pick') backActions.current.exitMarkMode();
        else if (step === 'search') backActions.current.closeSearch();
        // A look from a saved context goes back to where it started, or to the reading place
        else if (peekRoute.current?.peek) {
          const from = peekRoute.current.from;
          if (from) {
            // Back on the Look Up page a review stepped aside for, closing it brings the review back as before
            if (from.name === 'WordLookup') releaseReviewFromLook();
            navigation.navigate(from.name, from.params);
          } else navigation.navigate('Read');
        } else if (isSnippetBookId(currentBook.current?.id)) {
          // Back to where the snippet was opened from: its song, or the Snippets tab
          const from = peekRoute.current?.from;
          if (from) {
            if (from.name === 'WordLookup') releaseReviewFromLook();
            navigation.navigate(from.name, from.params);
          } else {
            navigation.navigate('Snippets');
          }
        } else navigation.navigate('Books');
        return true;
      });
      return () => sub.remove();
    }, [navigation])
  );

  // LYR-305: a change draws again only the rows it touches. The rows are drawn from the latest render through refs,
  // and each row is kept while what the page draws with (drawKey), what its words look up (rowLookupsVersion, rowPreloadsVersion) and its
  // own part of the selection, search match and words loading (rowSig) stay the same, so scrolling, search typing or a tap don't build every row again
  const drawKey = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paragraphs, looks, notesByLine, besideParagraphs, besideLooks, pairedSentence, sentenceMatches, matchRows, languages, cacheLoaded, fontSize, lineSpacing, justifyText, blurTranslation, showIpa, showIpaBrackets, showMeaning, showEmoji, showMasteryLevelColors, highlightNewWords, quietKnownWords, wideWordSpacing, annotationGap, framePadding, shownPaired, split, sideBySide, besideFlag, tapToHideMenus, place, chapter, isWide, setKey(revealed), mapKey(besideMeaning), setKey(hoveredBeside), bookFamily, versionFamily],
  );
  const rowSig = (row: ParagraphPair) => readRowSig(row, paragraphs, { selected, foundParagraph, loadingWords, hidden: guessHidden, saidLine: listening.line, saidBeside });
  const cellsKey = useMemo(() => ({}), [drawKey, drawnLookups, preload.version, selected, foundParagraph, loadingWords, guessHidden, listening.line, saidBeside]);
  const rowPreloads = useRef(new WeakMap<ParagraphPair, RowPreloads>());
  const preloadBatches = useRef(preload.batches);
  preloadBatches.current = preload.batches;
  const lookupsRef = useRef(drawnLookups);
  lookupsRef.current = drawnLookups;
  const drawRowRef = useRef(renderRow);
  drawRowRef.current = renderRow;
  const drawKeyRef = useRef(drawKey);
  drawKeyRef.current = drawKey;
  const rowSigRef = useRef(rowSig);
  rowSigRef.current = rowSig;
  // The end of the chapter is drawn with its last paragraph, never as the list's footer: that sits under the rows drawn
  // so far, so a chapter still being drawn showed "Next chapter" in its middle (LYR-338)
  const chapterCount = text?.chapters.length ?? book?.chapters.length ?? 0;
  // Another snippet of the language, keeping where Back goes. No openKey: closing Word Details would then jump to the top
  const goToSnippet = (next: { id: string }) => {
    setSnippetPickerOpen(false);
    setSelected(null);
    picks.clear();
    closeSearch();
    navigation.navigate('Read', { bookId: snippetBookId(next.id), from: route.params?.from });
  };
  const endLink = snippet ? <SnippetEndLink next={snippetNav.next} onNext={goToSnippet} /> : <ChapterEndLink chapter={chapter} chapterCount={chapterCount} nextTitle={text?.chapters[chapter + 1]?.title} onNext={() => pickChapter(chapter + 1, 0)} />;
  const endLinkRef = useRef(endLink);
  endLinkRef.current = endLink;
  const renderRowItem = useCallback(
    (info: { item: ParagraphPair; index: number }) => (
      <>
        <ReadRow draw={drawRowRef} info={info} drawKey={drawKeyRef.current} sig={rowSigRef.current(info.item)} words={rowLookupsVersion(rowLookups.current, info.item, lookupsRef.current)} preloads={rowPreloadsVersion(rowPreloads.current, info.item, paragraphsRef.current, preloadBatches.current)} />
        {info.index === rowsRef.current.length - 1 && endLinkRef.current}
      </>
    ),
    [],
  );

  // iPhone and Android: the page runs behind the header's glass or solid bar (LYR-566). The rows under the glass stay while something in
  // the header is in use, or where it's not one page of the book that scrolls
  const glass = useGlassHeader('read', {
    on: !isWide && !uiHidden,
    pinned: searchOpen || markMode || settingsOpen || !!timerSheet || split || !text || !!loadError,
    resetKey: pageKey,
  });
  const glassOn = !!glass?.on;

  const showSnippets = () => {
    navigation.navigate('Snippets');
  };
  if (!book && snippetId) {
    return (
      <ScreenWrapper>
        <View style={styles.center}>
          {snippetsLoaded ? (
            <>
              <Ionicons name="chatbubble-ellipses-outline" size={40} color={Colors.textMuted} />
              <Text style={styles.emptyText}>This snippet was deleted.</Text>
              <TouchableOpacity style={styles.primaryButton} onPress={showSnippets}>
                <Text style={styles.primaryText}>Go to Snippets</Text>
              </TouchableOpacity>
            </>
          ) : (
            <ActivityIndicator color={Colors.primary} />
          )}
        </View>
      </ScreenWrapper>
    );
  }

  if (!book) {
    return (
      <ScreenWrapper>
        <View style={styles.center}>
          <Ionicons name="library-outline" size={40} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No book open. Pick one in Books.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.navigate('Books')}>
            <Text style={styles.primaryText}>Go to Books</Text>
          </TouchableOpacity>
        </View>
      </ScreenWrapper>
    );
  }

  if (reimporting) {
    return (
      <ScreenWrapper>
        <View style={styles.center}>
          <TimedSpinner label="Reimporting a book" color={Colors.primary} />
          <Text style={styles.emptyText}>{`Reimporting ${book.title}… ${Math.round(reimportPart * 100)}%\nIt opens here when it's done.`}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.navigate('Books')}>
            <Text style={styles.primaryText}>Go to Books</Text>
          </TouchableOpacity>
        </View>
      </ScreenWrapper>
    );
  }

  const chapterTitle = text?.chapters[chapter]?.title ?? book.chapters[chapter]?.title ?? `Chapter ${chapter + 1}`;

  // Scrolled into a heading of the chapter, the button names it instead of the chapter (LYR-423)
  const readingTitle = sectionAt(sections, openParagraph)?.title ?? chapterTitle;

  // Quick switch (LYR-229): a book read alone that has versions gets a pill to show one beside it in one tap
  const quick = quickToggle(books, book.id, beside);
  // Long names show their main part (LYR-517); a snippet's title is left as it is
  const fontScale = PixelRatio.getFontScale();
  const nameRoom = readerNameRoom({ width: headerWidth, wide: isWide, mini: coverMini, versions: versions.length > 0, quick: !!quick, pickAbove: glassOn, fontScale });
  const shownTitle = snippet ? { text: book.title, cut: false, long: false } : shortName(book.title, nameRoom.title, 20, fontScale);
  const shownChapter = shortName(readingTitle, nameRoom.chapter, 14, fontScale);
  const namesCut = shownTitle.cut || shownChapter.cut;

  // The chapter select under the title, the pills at the right of both; a title too long for that takes the row (LYR-443)
  const headerParts = readerHeaderLayout({ width: headerWidth, title: shownTitle.text, icons: versions.length ? 6 : 5, quick: !!quick, mini: coverMini, fontScale: PixelRatio.getFontScale() });
  const timerButton = <SessionTimerButton ref={timerPopover.ref} on={timerSheet === 'open' || !!timerPopover.anchor} onPress={toggleTimer} />;
  // A phone has the timer beside the title, and the pills in two rows (LYR-494)
  const timerInChapter = isWide && headerParts.timer === 'chapter';
  const phonePills = phoneReaderPills({ width: headerWidth, versions: versions.length > 0, quick: !!quick, pickAbove: glassOn, fontScale: PixelRatio.getFontScale() });
  const narrowPill = !isWide && { width: phonePills.pill };
  // An arrow on each side of the name, which fills the room between them, so neither moves when it changes (LYR-517)
  const chapterRow = (
    <Animated.View style={styles.chapterRow} layout={rightSlide.sliding ? undefined : LinearTransition.duration(220)}>
      <View style={styles.chapterNav}>
        <TouchableOpacity {...shortcut('J')} style={styles.chapterArrow} hitSlop={CHAPTER_ARROW_SLOP} onPress={() => pickChapter(chapter - 1)} disabled={chapter === 0} accessibilityRole="button" accessibilityLabel="Previous chapter">
          <Ionicons name="chevron-back" size={18} color={chapter === 0 ? Colors.textMuted : Colors.text} />
        </TouchableOpacity>
        <ChapterSelectButton header shortcutKey="C" label={shownChapter.text} accessibilityLabel="Chapters" onPress={() => setChapterListOpen(true)} />
        <TouchableOpacity {...shortcut('K')} style={styles.chapterArrow} hitSlop={CHAPTER_ARROW_SLOP} onPress={() => pickChapter(chapter + 1)} disabled={chapter >= chapterCount - 1} accessibilityRole="button" accessibilityLabel="Next chapter">
          <Ionicons name="chevron-forward" size={18} color={chapter >= chapterCount - 1 ? Colors.textMuted : Colors.text} />
        </TouchableOpacity>
      </View>
      {timerInChapter && <SlideAnimated.View style={rightSlide.pushedStyle(pushed)}>{timerButton}</SlideAnimated.View>}
    </Animated.View>
  );
  const snippetRow = !!snippet && (
    <Animated.View style={styles.chapterRow} layout={rightSlide.sliding ? undefined : LinearTransition.duration(220)}>
      <View style={styles.chapterNav}>
        <TouchableOpacity {...shortcut('J')} style={styles.chapterArrow} hitSlop={CHAPTER_ARROW_SLOP} onPress={() => snippetNav.prev && goToSnippet(snippetNav.prev)} disabled={!snippetNav.prev} accessibilityRole="button" accessibilityLabel="Previous snippet">
          <Ionicons name="chevron-back" size={18} color={snippetNav.prev ? Colors.text : Colors.textMuted} />
        </TouchableOpacity>
        <ChapterSelectButton header shortcutKey="C" label={`${snippetNav.index + 1} of ${snippetNav.list.length} ${getFlagForLanguage(snippet.language)}`} accessibilityLabel="Snippets" onPress={() => setSnippetPickerOpen(true)} />
        <TouchableOpacity {...shortcut('K')} style={styles.chapterArrow} hitSlop={CHAPTER_ARROW_SLOP} onPress={() => snippetNav.next && goToSnippet(snippetNav.next)} disabled={!snippetNav.next} accessibilityRole="button" accessibilityLabel="Next snippet">
          <Ionicons name="chevron-forward" size={18} color={snippetNav.next ? Colors.text : Colors.textMuted} />
        </TouchableOpacity>
      </View>
      {timerInChapter && <SlideAnimated.View style={rightSlide.pushedStyle(pushed)}>{timerButton}</SlideAnimated.View>}
    </Animated.View>
  );
  const navRow = snippet ? snippetRow : chapterRow;
  const listenPill = (
    <>
      <View ref={noVoicePopover.ref} collapsable={false} style={styles.headerPill}>
      <TouchableOpacity
        {...shortcut('H')}
        style={[styles.pill, styles.listenPill, listening.on && styles.pillOn]}
        hitSlop={6}
        onPress={toggleListening}
        accessibilityRole="button"
        accessibilityLabel={listening.on ? 'Stop listening' : 'Listen to the book'}
      >
        <Ionicons name="headset-outline" size={17} color={listening.on ? Colors.white : Colors.textSecondary} />
      </TouchableOpacity>
      </View>
    </>
  );
  const versionsPill = (
    <>
      {versions.length > 0 && (
        <TouchableOpacity
          {...shortcut('V')}
          style={[styles.pill, styles.headerPill, narrowPill, !!beside && styles.pillOn]}
          hitSlop={6}
          onPress={() => setVersionsOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={beside ? `Versions, showing ${beside.title} beside` : 'Versions'}
        >
          <Ionicons name="language-outline" size={16} color={beside ? Colors.white : Colors.textSecondary} />
        </TouchableOpacity>
      )}
    </>
  );
  const quickPill = (
    <>
      {quick && (
        <TouchableOpacity
          {...shortcut('U')}
          style={[styles.pill, styles.quickPill, styles.headerQuickPill, quick.on && styles.pillOn]}
          hitSlop={6}
          onPress={() => updateBook(book.id, quick.on ? versionPickChanges(quick.version.id, NO_VERSION) : besideChanges(quick.version.id))}
          accessibilityRole="button"
          accessibilityLabel={quick.on ? `Show the book alone, without ${quick.version.title} beside it` : `Show ${quick.version.title} side by side`}
        >
          {quick.version.languages.length > 0 && <Text style={styles.quickFlag}>{quick.version.languages.map((l) => getFlagForLanguage(l)).join(' ')}</Text>}
          <Ionicons name="reorder-two-outline" size={18} color={quick.on ? Colors.white : Colors.primaryLight} />
        </TouchableOpacity>
      )}
    </>
  );
  const searchPill = (
    <>
      <TouchableOpacity
        {...shortcut(searchOpen ? 'Esc' : 'Find')}
        style={[styles.pill, styles.headerPill, searchOpen && styles.pillOn]}
        hitSlop={6}
        onPress={searchOpen ? closeSearch : () => setSearchOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={searchOpen ? 'Close search' : 'Search the book'}
      >
        <Ionicons name="search-outline" size={16} color={searchOpen ? Colors.white : Colors.textSecondary} />
      </TouchableOpacity>
    </>
  );
  const pickPill = (
    <>
      <TouchableOpacity
        {...shortcut('P')}
        style={[styles.pill, styles.headerPill, narrowPill, markMode && styles.pillOn]}
        hitSlop={6}
        onPress={markMode ? exitMarkMode : startMarkMode}
        accessibilityRole="button"
        accessibilityLabel={markMode ? 'Stop picking words' : 'Pick words to set their score'}
      >
        <Ionicons name="checkmark-done-outline" size={16} color={markMode ? Colors.white : Colors.textSecondary} />
      </TouchableOpacity>
    </>
  );
  const settingsPill = (
    <>
      <TouchableOpacity
        {...shortcut('O')}
        style={[styles.pill, styles.headerPill, settingsOpen && !settingsClosing && styles.pillOn]}
        hitSlop={6}
        onPress={openSettings}
        accessibilityRole="button"
        accessibilityLabel="Book display settings"
      >
        <Ionicons name="settings-outline" size={16} color={settingsOpen && !settingsClosing ? Colors.white : Colors.textSecondary} />
      </TouchableOpacity>
    </>
  );
  const hidePill = (
    <>
      <TouchableOpacity {...shortcut('Z')} style={[styles.pill, styles.headerPill, narrowPill]} hitSlop={6} onPress={hideUi} accessibilityRole="button" accessibilityLabel="Hide the menus">
        <Ionicons name="expand-outline" size={16} color={Colors.textSecondary} />
      </TouchableOpacity>
    </>
  );
  // Wide: one set of pills beside or under the title
  const pills = (
    <SlideAnimated.View style={[styles.pills, !headerParts.beside && styles.pillsRow, rightSlide.pushedStyle(pushed)]}>
      {listenPill}
      {versionsPill}
      {quickPill}
      {searchPill}
      {pickPill}
      {settingsPill}
      {hidePill}
      {headerParts.timer === 'pills' && timerButton}
    </SlideAnimated.View>
  );
  const phoneChapterPills = (
    <View style={[styles.pills, !phonePills.beside && styles.pillsRow]}>
      {versionsPill}
      {quickPill}
      {!glassOn && pickPill}
      {hidePill}
    </View>
  );
  // Liquid Glass (LYR-566): the switch and these stay at the top, over the text, and the rows under them slide away
  const glassActions: GlassAction[] = [
    { key: 'listen', icon: 'headset-outline', label: listening.on ? 'Stop listening' : 'Listen to the book', on: listening.on, onPress: toggleListening, anchor: noVoicePopover.ref },
    { key: 'search', icon: 'search-outline', label: searchOpen ? 'Close search' : 'Search the book', on: searchOpen, onPress: searchOpen ? closeSearch : () => setSearchOpen(true) },
    { key: 'pick', icon: 'checkmark-done-outline', label: markMode ? 'Stop picking words' : 'Pick words to set their score', on: markMode, onPress: markMode ? exitMarkMode : startMarkMode },
    { key: 'settings', icon: 'settings-outline', label: 'Book display settings', on: settingsOpen && !settingsClosing, onPress: openSettings },
  ];
  const switchRow = glassOn ? (
    <GlassGap />
  ) : (
    <View style={styles.switchRow}>
      <LearnModeSwitch mode="song" reading={readKind} short={!isWide} onModeChange={changeMode} />
      {!isWide && (
        <View style={[styles.pills, styles.topPills]}>
          {listenPill}
          {searchPill}
          {settingsPill}
        </View>
      )}
    </View>
  );

  const listenSettings = { language: bookLanguage, hasVersion: shownPaired, noVoice: listening.noVoice, onSpeed: () => setSpeedOpen(true) };

  const meaningGuess = guess.active && guessMeaningOf && selectedEntry ? (
    <MeaningGuess
      key={`${selectedEntry.id}-${selectedTap}`}
      entry={selectedEntry}
      sense={guessMeaningOf}
      result={guess.result}
      onAnswer={guess.answer}
      onOpenEditor={isWide ? guess.openEditor : undefined}
      onSkip={isWide ? undefined : () => {
        guess.skip();
        // Like the card's Look up (and Skip on wide screens)
        openWordDetails({
          word: selectedEntry.word,
          wordId: selectedEntry.id,
          lyricsLine: selectedSentence,
          translationLine: selected ? pairedSentence.get(selected.line) : undefined,
          originalLanguages: languages,
          source: 'Learn',
          ...cardBook,
          occurrence: selected?.occurrence,
        });
      }}
      ignoreLanguage={languages[0] || 'unknown'}
    />
  ) : undefined;
  // Wide: in the right panel, on the left or in the popover
  const wordEditor = guess.step === 'editor' || !selected ? (
    <WordLookupScreen embedded placeSwitch={placeSwitch} onListen={listenHere} />
  ) : (
    <LookupQuizPanel
      word={selected.word}
      entry={selectedEntry}
      language={languages[0] || 'unknown'}
      quiz={meaningGuess}
      onSkip={guess.openEditor}
      onRemoved={setRemovedWord}
      placeSwitch={placeSwitch}
      onListen={listenHere}
      onHeight={setQuizHeight}
    />
  );

  // By the word on the page, or by the word in the footnote over it
  const wordPopover = popoverOpen && (
    <WordDetailsPopover key={lookupParams?.word} area={openNote ? mainRef : pageAreaRef} anchor={popoverAnchor} onClose={closeLookup} fitHeight={guess.step === 'editor' ? undefined : quizHeight}>
      {wordEditor}
    </WordDetailsPopover>
  );

  const rightContent = settingsOpen ? (
    <View style={styles.settingsColumn}>
      <ScrollView contentContainerStyle={styles.settingsPanelContent}>
        <BookSettingsPanel book={book} onClose={closeSettings} onEditBook={() => setEditOpen(true)} {...snippetSettings} />
      </ScrollView>
      <FontTryBar />
    </View>
  ) : keptPanel && !(lookupParams && place === 'right') ? (
    <NewWordsPanel
      words={newWords}
      language={languages[0]}
      translationOf={(line) => pairedSentence.get(line)}
      isPending={preload.isPending}
      shown={shownMeanings}
      onShow={(word) => setShownMeanings((set) => new Set(set).add(word))}
      onPress={(item) => pressWord(item.paragraph, item.sentence, item.word, 1, true)}
    />
  ) : lookupParams ? (
    // Not without a word: the kept list leaving for the version's column drew an empty Word Editor there (LYR-535)
    wordEditor
  ) : null;

  // iPhone: the text runs behind the glass tab bar, unless something sits at the screen's bottom (LYR-527)
  const underBar = barSpace > 0 && !uiHidden && !(selected && !markMode) && !listening.on && !listenSheet && !timerSheet && !settingsOpen && !openNote && warmUp.due === null;
  const barRoom = underBar ? barSpace : 0;

  return (
    <ScreenWrapper row sidebarHidden={uiHidden || leftOpen}>
      {underBar && <RunsUnderBar name="Read" />}
      <SidePanelView slide={leftSlide} side="left" style={styles.leftPanel}>
        {wordEditor}
      </SidePanelView>
      <View ref={mainRef} style={styles.main} onLayout={(e) => setMainTop(e.nativeEvent.layout.y)}>
        {uiHidden ? (
          // Hide reading UI (LYR-214): only the book, with a small button in the corner to bring the menus back
          <Animated.View style={[styles.corner, { bottom: sheetBottomInset + 8 }, cornerStyle]} pointerEvents={cornerFaded ? 'none' : 'box-none'}>
            {listening.on && <ListenCorner listener={listener} playing={listening.playing} />}
            {timerWhenHidden && <SessionTimerCorner onPress={() => setUiHidden(false)} />}
            <TouchableOpacity {...shortcut('Z')} style={styles.showUiButton} onPress={() => setUiHidden(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Show the menus">
              <Ionicons name="contract-outline" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </Animated.View>
        ) : (
        <View style={styles.header} pointerEvents={glassOn ? 'box-none' : 'auto'} onLayout={(e) => setHeaderTop(e.nativeEvent.layout.y)}>
          <GlassRows glass={glass} first bleed={SCREEN_PADDING} style={styles.headerRows}>
          <View style={styles.headerTop} onLayout={(e) => setControlsEnd(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
            {switchRow}
            <View style={[styles.titleRow, coverMini && styles.titleRowMini]} onLayout={(e) => setHeaderWidth(e.nativeEvent.layout.width)}>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setCoverMini(!coverMini)}
                accessibilityRole="button"
                accessibilityLabel={coverMini ? 'Show the title and cover' : 'Shrink the cover and title'}
              >
                <Animated.View style={[styles.coverBox, coverBoxStyle]}>
                  <Animated.View style={[styles.coverScale, coverScaleStyle]}>
                    <BookCover book={book} width={COVER_FULL_WIDTH} />
                  </Animated.View>
                </Animated.View>
              </TouchableOpacity>
              <View style={styles.titleColumn}>
                {!coverMini && (
                  <Animated.View style={styles.titleLine} entering={FadeIn.duration(180)}>
                    <TouchableOpacity style={styles.titleText} activeOpacity={0.7} onPress={() => (namesCut ? setFullNamesOpen(true) : setCoverMini(true))} accessibilityRole="button" accessibilityLabel={namesCut ? 'Show the full names' : 'Shrink the cover and title'}>
                      <Text style={[styles.title, shownTitle.long && styles.titleLong]}>{shownTitle.text}</Text>
                      {!!book.author && <Text style={styles.author}>{book.author}</Text>}
                      {!!snippet && <Text style={styles.author}>{[snippet.sourceName ? snippetSource({ ...snippet, sourceName: undefined }) : '', snippetDate(snippet.createdAt)].filter((part) => part && part !== 'Snippet').join(' · ')}</Text>}
                    </TouchableOpacity>
                    {isWide && headerParts.beside && headerParts.timer === 'chapter' && pills}
                  </Animated.View>
                )}
                {!coverMini && !!snippetSongName && (
                  <TouchableOpacity onPress={() => snippetSong && openSong(snippetSong.id)} disabled={!snippetSong} accessibilityRole="link">
                    <Text style={styles.snippetSong}>{`♫ ${snippetSongName}`}</Text>
                  </TouchableOpacity>
                )}
                {(isWide ? headerParts.beside || coverMini : coverMini) && navRow}
              </View>
              {isWide ? headerParts.beside && headerParts.timer === 'pills' && pills : timerButton}
            </View>
            {isWide && !headerParts.beside && !coverMini && navRow}
            {isWide && !headerParts.beside && pills}
            {!isWide &&
              (coverMini ? (
                <View style={styles.pillsLine}>{phoneChapterPills}</View>
              ) : phonePills.beside ? (
                <View style={styles.chapterAndPills}>
                  <View style={styles.chapterSide}>{navRow}</View>
                  {phoneChapterPills}
                </View>
              ) : (
                <>
                  {navRow}
                  {phoneChapterPills}
                </>
              ))}
          </View>
          {!!beside && !besideLoading && !split && (
            <View style={[styles.besideRow, sideBySide && { maxWidth: margins.content.maxWidth }, sideBySide && margins.sides]}>
              {sideBySide ? (
                <>
                  <Text style={[styles.besideLabel, styles.pairColumn]}>{`${languages.map((l) => getFlagForLanguage(l)).join(' ')} ${book.title}`}</Text>
                  {/* Word Details or Book settings in the version's column: its title goes too (LYR-247) */}
                  {replacesVersion ? <View style={styles.pairColumn} /> : <Text style={[styles.besideLabel, styles.pairColumn]}>{`${besideFlag} ${beside.title}`}</Text>}
                </>
              ) : (
                <Text style={styles.besideLabel}>
                  {!versionText
                    ? `${beside.title} can't be opened on this device.`
                    : paired
                    ? `With ${besideFlag} ${beside.title}`
                    : `${beside.title} has no chapter that pairs with this one.`}
                </Text>
              )}
            </View>
          )}
          {!!beside?.notHere && !!versionText && (
            // The version was imported again on another device (LYR-442): its old text shows until this is tapped
            <View style={styles.besideUpdate}>
              <Text style={[styles.besideLabel, styles.besideUpdateText]}>{driveError ?? `${beside.title} has new text in Drive.`}</Text>
              <TouchableOpacity style={styles.besideUpdateButton} disabled={downloadingBeside} onPress={() => void downloadBook(beside.id)} accessibilityRole="button">
                {downloadingBeside ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.downloadText}>Download</Text>}
              </TouchableOpacity>
            </View>
          )}
          <Collapse open={searchOpen}>
            <View>
              <FindBar
                inputRef={searchInputRef}
                value={searchText}
                onChangeText={setSearchText}
                placeholder={snippet ? 'Search the snippet' : 'Search the book'}
                position={searchPos}
                total={chapterMatches.length}
                countText={searchScope === 'book' ? `${bookMatches?.total ?? 0} in ${bookMatches?.chapters ?? 0} ${bookMatches?.chapters === 1 ? 'chapter' : 'chapters'}` : undefined}
                onStep={searchScope === 'chapter' ? stepSearch : undefined}
                onClose={closeSearch}
              />
              <View style={[styles.scopeRow, !!snippet && styles.hidden]}>
                {(['chapter', 'book'] as const).map((scope) => (
                  <TouchableOpacity
                    key={scope}
                    style={[styles.scopeChip, searchScope === scope && styles.pillOn]}
                    onPress={() => setSearchScope(scope)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: searchScope === scope }}
                  >
                    <Text style={[styles.scopeText, searchScope === scope && styles.scopeTextOn]}>{scope === 'chapter' ? 'This chapter' : 'Whole book'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </Collapse>
          {markMode && <PickWordsBar picks={picks} getWords={pickedWords} onClose={exitMarkMode} onSet={setPicked} onIgnore={ignorePicked} />}
          </GlassRows>
          {glass && glassOn && (
            <GlassBar glass={glass} side={0}>
              <GlassPill>
                <LearnModeSwitch mode="song" reading={readKind} short glass onModeChange={changeMode} />
              </GlassPill>
              <GlassActions actions={glassActions} />
            </GlassBar>
          )}
        </View>
        )}
        <GlassPlace glass={glass} />

        {searchOpen && searchScope === 'book' && searchText.trim() ? (
          <PageList
            key="results"
            data={bookMatches?.matches ?? []}
            keyExtractor={(m) => `${m.chapter}:${m.paragraph}:${m.sentence}`}
            style={margins.sides}
            contentContainerStyle={[margins.content, pageCentred(sideBySide) && styles.listContentCentred, barRoom > 0 && { paddingBottom: margins.content.paddingBottom + barRoom }]}
            ListEmptyComponent={<Text style={styles.emptyText}>Not found in this book.</Text>}
            ListFooterComponent={
              bookMatches && bookMatches.total > bookMatches.matches.length ? (
                <Text style={styles.endText}>{`The first ${bookMatches.matches.length} of ${bookMatches.total} are listed. Type more to narrow it down.`}</Text>
              ) : null
            }
            renderItem={({ item }) => {
              const parts = matchParts(item.text, searchText);
              return (
                <TouchableOpacity style={styles.result} onPress={() => openMatch(item)} accessibilityRole="button">
                  <Text style={styles.resultChapter}>{text?.chapters[item.chapter]?.title ?? `Chapter ${item.chapter + 1}`}</Text>
                  <Text style={styles.resultText}>
                    {parts.before}
                    <Text style={[styles.resultText, styles.resultMatch]}>{parts.match}</Text>
                    {parts.after}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        ) : loadError ? (
          <View style={styles.center}>
            <Text style={styles.emptyText}>{loadError}</Text>
            {book?.notHere && !!driveError && <Text style={styles.emptyText}>{driveError}</Text>}
            {book?.notHere && (
              <TouchableOpacity
                style={styles.downloadButton}
                disabled={downloadingHere}
                onPress={() => void downloadBook(book.id)}
                accessibilityRole="button"
              >
                {downloadingHere ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.downloadText}>Download from Drive</Text>}
              </TouchableOpacity>
            )}
          </View>
        ) : !text || besideLoading || !openedFor ? (
          <View style={styles.center}>
            <TimedSpinner label="Opening a book" color={Colors.primary} />
          </View>
        ) : (
          split && beside && versionText && besideChapter !== null ? (
            // Side by side as a top/bottom split (LYR-229): the book on top, the version below, no panel around it
            <View
              style={styles.split}
              onLayout={(e) => {
                splitHeight.value = e.nativeEvent.layout.height;
              }}
            >
              <Animated.View style={topPaneStyle}>
              <ReaderList
                key={pageKey}
                ref={listRef}
                rows={rows}
                lengths={rowSizes}
                page={pageSize}
                openAt={rowOf[openParagraph] ?? 0}
                onOpened={onPageOpened}
                renderItem={renderRowItem}
                extraData={cellsKey}
                onRowsShown={onRowsShown}
                onScroll={onPageScroll}
                onHand={listening.onHand}
                style={bookPage.sides}
                contentContainerStyle={[bookPage.content, pageCentred(sideBySide) && styles.listContentCentred, barRoom > 0 && { paddingBottom: bookPage.content.paddingBottom + barRoom }]}
                empty={endLink}
              />
              </Animated.View>
              <GestureDetector gesture={splitDrag}>
                <View style={[styles.splitBar, !barParts.buttons && styles.splitBarBare]} accessibilityLabel="Drag to resize the two panes">
                  <View style={styles.grip} />
                  {barParts.buttons && (
                  <View style={styles.splitBarRow}>
                    <TouchableOpacity onPress={() => setVersionsOpen(true)} accessibilityRole="button" accessibilityLabel={`Versions, showing ${beside.title} below`}>
                      <BookCover book={beside} width={SPLIT_COVER_WIDTH} />
                    </TouchableOpacity>
                    <ChapterSelectButton
                      label={`${besideFlag ? `${besideFlag} ` : ''}${shortName(versionText.chapters[besideChapter]?.title ?? `Chapter ${besideChapter + 1}`, headerWidth - SPLIT_COVER_WIDTH - 100, 14, PixelRatio.getFontScale()).text}`}
                      accessibilityLabel={`Chapters of ${beside.title}`}
                      onPress={() => setVersionChaptersOpen(true)}
                    />
                    <TouchableOpacity
                      style={[styles.pill, vSearchOpen && styles.pillOn]}
                      hitSlop={6}
                      onPress={vSearchOpen ? closeVSearch : () => setVSearchOpen(true)}
                      accessibilityRole="button"
                      accessibilityLabel={vSearchOpen ? `Close the search of ${beside.title}` : `Search ${beside.title}`}
                    >
                      <Ionicons name="search-outline" size={16} color={vSearchOpen ? Colors.white : Colors.textSecondary} />
                    </TouchableOpacity>
                  </View>
                  )}
                </View>
              </GestureDetector>
              <Collapse open={barParts.search}>
                <FindBar
                  style={styles.vSearchBar}
                  value={vSearchText}
                  onChangeText={setVSearchText}
                  placeholder={`Search ${beside.title}`}
                  position={vSearchPos}
                  total={vMatches.length}
                  onStep={stepVSearch}
                  onClose={closeVSearch}
                />
              </Collapse>
              <Animated.View style={bottomPaneStyle}>
                <FlatList
                  key={`beside:${besideId}:${besideChapter}`}
                  ref={besideListRef}
                  data={besideParagraphs}
                  keyExtractor={(_, i) => String(i)}
                  extraData={[saidBeside, hitBeside, besideLooks, vFound, vSearchText, fontSize, besideMeaning, hoveredBeside, blurTranslation, revealed, versionFamily]}
                  initialNumToRender={10}
                  windowSize={7}
                  onScrollToIndexFailed={({ index, averageItemLength }) => {
                    besideListRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
                    setTimeout(() => besideListRef.current?.scrollToIndex({ index, animated: false }), 100);
                  }}
                  onScroll={onPageScroll}
                  scrollEventThrottle={100}
                  style={margins.sides}
                  contentContainerStyle={[styles.besideListContent, { maxWidth: pageWidth === 'full' ? '100%' : 820, paddingBottom: margins.content.paddingBottom + barRoom }]}
                  renderItem={({ item: sentences, index: p }) => (
                    <View style={besideFrame(p, paragraphGap * 0.7)}>
                      <Text style={[styles.translation, versionStyle(p), styles.besideParagraph, hitBeside.includes(p) && styles.besideParagraphHit]}>
                        {sentences.map((sentence, s) => {
                          const lead = s > 0 ? ' ' : '';
                          if (!vFound || vFound.paragraph !== p || vFound.sentence !== s) return versionSentence(p, s, lead);
                          const parts = matchParts(sentence, vSearchText);
                          return (
                            <React.Fragment key={s}>
                              {lead + parts.before}
                              <SpanText style={styles.resultMatch}>{parts.match}</SpanText>
                              {parts.after}
                            </React.Fragment>
                          );
                        })}
                      </Text>
                    </View>
                  )}
                />
              </Animated.View>
            </View>
          ) : (
          <SlideAnimated.View
            style={[styles.pageArea, leftSlide.pushedStyle(-leftShift), rightSlide.pushedStyle(pageShift)]}
            ref={pageAreaRef}
            onLayout={(e) => {
              pageRoom.current = e.nativeEvent.layout.width;
            }}
          >
          <ReaderList
            glass={glass}
            key={pageKey}
            ref={listRef}
            rows={rows}
            lengths={rowSizes}
            page={pageSize}
            openAt={rowOf[openParagraph] ?? 0}
            onOpened={onPageOpened}
            renderItem={renderRowItem}
            extraData={cellsKey}
            onRowsShown={onRowsShown}
            onScroll={onPageScroll}
            onHand={listening.onHand}
                style={bookPage.sides}
                contentContainerStyle={[bookPage.content, pageCentred(sideBySide) && styles.listContentCentred, barRoom > 0 && { paddingBottom: bookPage.content.paddingBottom + barRoom }]}
            empty={endLink}
          />
          {inColumn && (
            <SidePanelView slide={rightSlide} clipped style={styles.versionPanel} contentStyle={styles.versionPanelContent}>
              {rightContent}
            </SidePanelView>
          )}
          {!openNote && wordPopover}
          </SlideAnimated.View>
          )
        )}
        {listening.on && listening.away && <BackToVoice onPress={listening.backToVoice} bottom={uiHidden ? sheetBottomInset + 56 : 10} />}
        <Collapse open={listening.on && !uiHidden}>
          <ListenBar listener={listener} playing={listening.playing} index={listening.index} total={listening.total} onOptions={toggleListenSettings} optionsRef={listenPopover.ref} onSpeed={() => setSpeedOpen(true)} />
        </Collapse>
        {warmUp.due !== null && <WarmUpCard due={warmUp.due} where="chapter" side={SCREEN_PADDING} onSkip={warmUp.dismiss} onStart={startWarmUp} />}
        {openNote && (
          // Side by side, it stays over the book's column, so Word Details has the version's (LYR-486)
          <FootnoteDialog
            note={openNote}
            onClose={closeFootnote}
            onDismiss={dismissFootnote}
            inline={[styles.footnote, sideBySide && styles.footnoteColumn, noteSelected && !isWide && { paddingBottom: sheetHeight + 8 }]}
          >
            {notePages.paragraphsOf.get(openNote)!.map((p) => (
              <React.Fragment key={p}>{draggable(p, <View style={[styles.paragraph, justifiedStyle(p)]}>{paragraphWords(p, drawnLookups)}</View>)}</React.Fragment>
            ))}
          </FootnoteDialog>
        )}
        {openNote && wordPopover}
      </View>

      {toast && (
        <View style={[styles.toastStack, barRoom > 0 && { bottom: 24 + barRoom }]} pointerEvents="box-none">
          <Toast
            message={toast}
            onUndo={toastUndo?.toast === toast ? () => { setToast(null); setToastUndo(null); void toastUndo.run(); } : undefined}
          />
        </View>
      )}

      <SessionGoalNotice bottom={uiHidden ? sheetBottomInset + 56 : listening.on ? 112 : 16 + barRoom} />
      <SessionSummary book={book} chapter={chapter} chapterCount={chapterCount} snippetOf={snippet ? `${snippetNav.index + 1} of ${snippetNav.list.length}` : undefined} />
      <Popover anchor={timerPopover.anchor} onClose={timerPopover.close} width={340}>
        <SessionPanel language={languages[0]} onClose={timerPopover.close} />
      </Popover>
      <Popover anchor={listenPopover.anchor ?? noVoicePopover.anchor} onClose={closeListen} width={340} above={listenPopover.anchor ? 48 : undefined}>
        <ListenSettings {...listenSettings} onClose={closeListen} />
      </Popover>
      {speedOpen && <ListenSpeedDialog onChanged={listener.changed} onClose={() => setSpeedOpen(false)} />}
      {!isWide && listenSheet && (
        <WordSheet
          parentInset={SCREEN_PADDING}
          bottomInset={sheetBottomInset}
          name="Listening settings"
          resting={SESSION_SHEET.resting}
          expandedTo={SESSION_SHEET.expandedTo}
          closing={listenSheet === 'closing'}
          onClose={closeListen}
          onClosed={() => setListenSheet(null)}
        >
          <ListenSettings {...listenSettings} onClose={closeListen} inSheet />
        </WordSheet>
      )}
      {!isWide && timerSheet && (
        <WordSheet
          parentInset={SCREEN_PADDING}
          bottomInset={sheetBottomInset}
          name="reading session"
          resting={SESSION_SHEET.resting}
          expandedTo={SESSION_SHEET.expandedTo}
          closing={timerSheet === 'closing'}
          onClose={closeTimer}
          onClosed={() => setTimerSheet(null)}
        >
          <SessionPanel language={languages[0]} onClose={closeTimer} inSheet />
        </WordSheet>
      )}

      {!isWide && settingsOpen && (
        <WordSheet
          parentInset={SCREEN_PADDING}
          bottomInset={sheetBottomInset}
          name="Book display settings"
          resting={BOOK_SETTINGS_SHEET.resting}
          expandedTo={BOOK_SETTINGS_SHEET.expandedTo}
          topInset={uiHidden ? 0 : mainTop + headerTop + controlsEnd}
          closing={settingsClosing}
          onClose={() => setSettingsClosing(true)}
          onClosed={() => {
            setSettingsOpen(false);
            setSettingsClosing(false);
          }}
        >
          <BookSettingsPanel book={book} onClose={() => setSettingsClosing(true)} onEditBook={() => setEditOpen(true)} {...snippetSettings} />
        </WordSheet>
      )}
      {!isWide && settingsOpen && !settingsClosing && (
        <View style={[styles.fontTryBar, { bottom: sheetBottomInset }]}>
          <FontTryBar />
        </View>
      )}

      {!isWide && selected && !markMode && (
        <WordSheet parentInset={SCREEN_PADDING} bottomInset={sheetBottomInset} onHeight={setSheetHeight} resetKey={selected.word} pulledUp={guess.pending} closing={closingCard} onClosed={() => setSelected(null)} onClose={() => setClosingCard(true)}>
          <TappedWordCard
            word={selected.word}
            entry={selectedEntry ?? null}
            book={cardBook}
            lyricsLine={selectedSentence}
            translationLine={selected ? pairedSentence.get(selected.line) : undefined}
            originalLanguages={languages}
            occurrence={selected.occurrence}
            ignoreLanguage={languages[0] || 'unknown'}
            onClose={() => setClosingCard(true)}
            onRemoved={(entry) => {
              setSelected(null);
              setRemovedWord(entry);
            }}
            onLowercased={(kept) => setSelected((prev) => (prev ? { ...prev, word: kept.word } : prev))}
            justSaved={!!selectedEntry && justSavedWord?.toLowerCase() === selectedEntry.word.toLowerCase()}
            loading={fetchingWord === selected.word}
            onListen={listenHere}
            quiz={meaningGuess}
            quizPending={guess.pending}
            quizAnswered={guess.active && !guess.pending}
          />
          {listening.held && <Text style={styles.heldNote}>Paused. Close this and the voice goes on.</Text>}
        </WordSheet>
      )}

      {removedWord && (
        <View style={[styles.toastStack, barRoom > 0 && { bottom: 24 + barRoom }]} pointerEvents="box-none">
          <Toast
            message={<>Removed<Text style={{ fontWeight: 'bold' }}> {removedWord.word}</Text></>}
            onUndo={() => {
              void restoreWord(removedWord);
              setRemovedWord(null);
            }}
          />
        </View>
      )}

      {!inColumn && (
        <SidePanelView slide={rightSlide} style={styles.lookupPanel}>
          {rightContent}
        </SidePanelView>
      )}

      {snippet ? (
        <SnippetDialog request={snippetEdit} onClose={() => setEditOpen(false)} />
      ) : (
        <BookEditDialog book={book} visible={editOpen} onClose={() => setEditOpen(false)} />
      )}
      <SnippetPicker visible={snippetPickerOpen} list={snippetNav.list} currentId={snippetId} onPick={goToSnippet} onClose={() => setSnippetPickerOpen(false)} />
      <FootnoteDialog note={versionFootnote} onClose={() => setVersionFootnote(null)} />

      <Dialog visible={versionsOpen} title="Versions" onClose={() => setVersionsOpen(false)} closeButton>
        <Text style={dialogStyles.hint}>Show another version beside this book, paragraph by paragraph.</Text>
        <ScrollView>
          {[{ id: NO_VERSION, title: 'This book alone', languages: [] as string[], author: undefined as string | undefined }, ...versions].map((v) => {
            const on = v.id === NO_VERSION ? !beside : beside?.id === v.id;
            return (
              <View key={v.id} style={[styles.versionRow, on && styles.chapterRowOn]}>
                <TouchableOpacity
                  style={styles.versionPick}
                  onPress={() => {
                    updateBook(book.id, versionPickChanges(beside?.id, v.id));
                    if ('notHere' in v && v.notHere) void downloadBook(v.id);
                    setVersionsOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? Colors.primary : Colors.textSecondary} />
                  <View style={styles.versionText}>
                    <Text style={[styles.chapterRowText, on && styles.chapterRowTextOn]}>
                      {v.id === NO_VERSION ? v.title : `${v.languages.map((l) => getFlagForLanguage(l)).join(' ')} ${v.title}`}
                    </Text>
                    {!!v.author && <Text style={styles.author}>{v.author}</Text>}
                  </View>
                </TouchableOpacity>
                {v.id !== NO_VERSION && (
                  <TouchableOpacity
                    style={styles.versionSwap}
                    onPress={() => {
                      // Reads that version instead, with this book beside it
                      updateBook(v.id, besideChanges(book.id));
                      setVersionsOpen(false);
                      // From the click, so the web can ask Google for Drive
                      if ('notHere' in v && v.notHere) void downloadBook(v.id);
                      openBook(v.id);
                      navigation.navigate('Read', { bookId: v.id, openKey: Date.now() });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Read ${v.title} instead`}
                  >
                    <Text style={styles.versionSwapText}>Read this one</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </ScrollView>
        <Text style={dialogStyles.hint}>To link more versions, hold a book in Books and pick Link as a version of.</Text>
      </Dialog>

      <ChapterListDialog
        visible={versionChaptersOpen}
        title={beside ? `Chapters of ${beside.title}` : 'Chapters'}
        hint="The book above goes to the place that pairs with the one you pick."
        chapters={versionText?.chapters}
        chapter={besideChapter ?? 0}
        paragraph={visible?.besideFrom ?? 0}
        onPick={pickVersionChapter}
        onClose={() => setVersionChaptersOpen(false)}
      />

      <ChapterListDialog
        visible={chapterListOpen}
        title="Chapters"
        chapters={text?.chapters}
        chapter={chapter}
        paragraph={visible?.from ?? 0}
        onPick={(next, paragraph) => {
          setChapterListOpen(false);
          pickChapter(next, paragraph);
        }}
        onClose={() => setChapterListOpen(false)}
      />
      <FullNamesSheet visible={fullNamesOpen} book={book} chapter={readingTitle} onClose={() => setFullNamesOpen(false)} />
    </ScreenWrapper>
  );
}

/** The font of a piece of the version's text, a plain span that gets nothing from the app's Text */
function bookSpanFont(span: BookTextSpan | undefined, bold?: boolean, family?: string) {
  // A plain piece keeps the font of the text around it
  const font = span || bold ? spanFont(span, bold, family) : undefined;
  return font?.fontFamily && Platform.OS === 'web' ? { ...font, fontFamily: withFlagFont(font.fontFamily) } : font;
}

const styles = StyleSheet.create({
  pageTap: { outlineStyle: 'none' } as any,
  besideMark: { color: Colors.primaryLight },
  toastStack: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  main: { flex: 1, minWidth: 0 },
  header: { gap: 8, marginBottom: 12, zIndex: 10 },
  headerRows: { gap: 8 },
  headerTop: { gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topPills: { marginLeft: 'auto', paddingTop: 0 },
  chapterAndPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chapterSide: { flex: 1, minWidth: 0 },
  pillsLine: { flexDirection: 'row', justifyContent: 'flex-end' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  titleRowMini: { alignItems: 'center' },
  titleColumn: { flex: 1, minWidth: 0, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // The author beside the title, under it when there's no room
  titleText: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10 },
  coverBox: { overflow: 'hidden' },
  coverScale: { transformOrigin: 'top left' },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  titleLong: { fontSize: 15, lineHeight: 19 },
  author: { fontSize: 13, color: Colors.textSecondary },
  chapterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  snippetSong: { fontSize: 13, color: Colors.primaryLight },
  hidden: { display: 'none' },
  // Out by the arrow's own margin, so the arrow and not its box lines up with the title
  chapterNav: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -8 },
  chapterArrow: { width: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', right: 8, zIndex: 20, flexDirection: 'row', gap: 6 },
  showUiButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(26, 26, 46, 0.75)',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  // On a narrow phone the pills get narrower instead of running off the screen (LYR-252)
  pills: { flexDirection: 'row', gap: 6, flexShrink: 1, minWidth: 0, paddingTop: 2 },
  pillsRow: { alignSelf: 'flex-end', maxWidth: '100%', paddingTop: 0 },
  headerPill: HEADER_PILL,
  listenPill: { minWidth: 0, paddingHorizontal: 0 },
  headerQuickPill: { flexShrink: 0, paddingHorizontal: 8 },
  // Learn's header pills: the filter chip look (LYR-183)
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.chip,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  pillOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  scopeChip: { height: 32, paddingHorizontal: 12, borderRadius: Radius.chip, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, justifyContent: 'center' },
  scopeText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  scopeTextOn: { color: Colors.white },
  foundParagraph: { backgroundColor: Tint.selected, borderRadius: 8 },
  result: { backgroundColor: Colors.surface, borderRadius: 10, padding: 12, marginBottom: 8, gap: 4 },
  resultChapter: { fontSize: 12, color: Colors.textMuted },
  resultText: { fontSize: 15, color: Colors.text, lineHeight: 22 },
  resultMatch: { backgroundColor: 'rgba(253, 203, 110, 0.3)', fontWeight: '600' },
  settingsColumn: { flex: 1 },
  settingsPanelContent: { paddingTop: 8, paddingBottom: 24 },
  fontTryBar: { position: 'absolute', left: 0, right: 0, zIndex: 60, elevation: 60 },
  paragraph: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  // A paragraph pair (LYR-217): this book on the left, the version on the right, sharing one row so they line up
  pairRow: { flexDirection: 'row', gap: 28 },
  pairColumn: { flex: 1, minWidth: 0 },
  linePair: { marginBottom: 8 },
  translation: { color: Colors.textSecondary },
  // Unreadable but the same size: the letters are clear and only their soft shadow shows. A shadow color under
  // full opacity keeps the shadow on Android when the letters are transparent
  blurred: { color: 'transparent', textShadowColor: 'rgba(160, 160, 184, 0.9)', textShadowRadius: 9, textShadowOffset: { width: 0, height: 0 } },
  translationBlock: { borderLeftWidth: 2, borderLeftColor: Colors.border, paddingLeft: 10 },
  justified: { justifyContent: 'space-between' },
  justifiedText: { textAlign: 'justify' },
  boldText: { fontWeight: '700' },
  // The line around a quote the book prints in a box (LYR-358); its widths come from paragraphFrame
  bookBox: { borderColor: Colors.textMuted },
  lastLineFill: { flexGrow: 1 },
  besideUpdate: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  besideUpdateText: { flexShrink: 1 },
  besideUpdateButton: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  besideRow: { flexDirection: 'row', gap: 28 },
  // The split (LYR-229): no panel, the lower pane sits on the page under a thin line with the grip and the bar
  split: { flex: 1, minHeight: 0 },
  splitBar: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12, paddingBottom: 6, marginTop: 4 },
  grip: { position: 'absolute', top: 4, left: '50%', width: 36, height: 4, marginLeft: -18, borderRadius: 2, backgroundColor: Colors.border },
  splitBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Menus hidden: only the line and the grip, a little room to grab them
  splitBarBare: { paddingTop: 10, paddingBottom: 2 },
  vSearchBar: { marginBottom: 6 },
  besideListContent: { paddingTop: 4 },
  besideParagraph: { paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: 'transparent' },
  besideParagraphHit: { borderLeftColor: Colors.primaryLight, color: Colors.text },
  // LYR-237: the version's sentences that say the hovered one, and the selected word's meaning in them
  heldNote: { fontSize: 13, color: Colors.textSecondary, paddingHorizontal: 16, paddingTop: 8 },
  besideHovered: { color: Colors.text },
  besideMeaning: { color: Colors.primaryLight },
  sentenceHover: { display: 'contents' } as any,
  quickPill: { gap: 4, paddingHorizontal: 10, borderColor: Colors.primaryLight },
  quickFlag: { fontSize: 14 },
  besideLabel: { fontSize: 13, color: Colors.textMuted },
  versionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8, paddingRight: 6 },
  versionPick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10 },
  versionText: { flex: 1, minWidth: 0 },
  versionSwap: { minHeight: 36, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: Colors.border },
  versionSwapText: { fontSize: 13, color: Colors.primaryLight, fontWeight: '600' },
  // Width 100% so the column still fills a narrow page once it no longer stretches to it
  listContentCentred: { width: '100%', alignSelf: 'center' },
  endText: { textAlign: 'center', color: Colors.textMuted, marginTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyText: { color: Colors.textSecondary, fontSize: 15, textAlign: 'center' },
  downloadButton: { marginTop: 16, backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  downloadText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  primaryButton: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  primaryText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  pageArea: { flex: 1, minHeight: 0 },
  // Covers the version's column: the right half of the page, less the gap between the columns (the panel's own left padding)
  versionPanel: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%' },
  versionPanelContent: { paddingLeft: 14, backgroundColor: Colors.background },
  // Out to the screen's edges, past ScreenWrapper's padding
  footnote: { top: -100, paddingTop: 116, left: -SCREEN_PADDING, right: -SCREEN_PADDING },
  footnoteColumn: { right: '50%' },
  lookupPanel: { width: SIDE_PANEL_WIDTH, marginLeft: 16, marginRight: -16, borderLeftWidth: 1, borderLeftColor: Colors.border },
  // LYR-247: Word Details on the left, in the sidebar's place, from the window's edge
  leftPanel: { width: SIDE_PANEL_WIDTH, marginLeft: -SCREEN_PADDING, marginRight: 16, marginTop: -20, borderRightWidth: 1, borderRightColor: Colors.border },
  chapterRowOn: { backgroundColor: Colors.surfaceLight },
  chapterRowText: { color: Colors.textSecondary, fontSize: 15 },
  chapterRowTextOn: { color: Colors.text, fontWeight: '600' },
});
