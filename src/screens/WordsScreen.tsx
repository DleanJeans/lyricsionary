import { perfMark, perfMarkPainted, usePerfRender } from '../utils/perfLog';
import { useLoadTimer } from '../utils/loadTimer';
import { afterPaint } from '../utils/afterPaint';
import { TabSwitch } from '../components/TabSwitch';
import { useFloatingBarSpace, useListBottomInset } from '../navigation/floatingTabBar';
import React, { useState, useRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Animated,
  ActivityIndicator,
  View,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Text, TextInput } from '../components/Text';
import { useFindShortcut } from '../hooks/useFindShortcut';
import { useNavigation } from '@react-navigation/native';
import { isLanguageExcluded, makeIgnoredWordChecker, useStore } from '../store/useStore';
import { Colors, getMasteryLevelColor, ui } from '../constants/theme';
import { getFlagForLanguage, languageKey, languageLabel } from '../constants/languages';
import { TextSource, MASTERY_LEVELS, MasteryLevel, WordEntry } from '../types';
import { LEVEL_RANGES } from '../utils/skills';
import ScreenWrapper, { SCREEN_PADDING } from '../components/ScreenWrapper';
import { sidebarWidthOf, useIsWide, useSidebarWidth } from '../hooks/useLayout';
import { useResizeDrag } from '../hooks/useResizeDrag';
import { searchSavedWords } from '../utils/savedWordSearch';
import WordLookupScreen from './WordLookupScreen';
import { SidePanelView, useSidePanel } from '../components/SidePanel';
import { hostLookupWhile, showsLookupIn, useEmbeddedLookup, openWordDetails } from '../navigation/embeddedLookup';
import { useBackToQuit } from '../hooks/useBackToQuit';
import Toast from '../components/Toast';
import WordsTableHead from '../components/WordsTableHead';
import WordCard, { type RowUndo } from '../components/WordCard';
import { createDeleteTimers, isUndoShortcut, ROW_FOLD_MS, ROW_UNDO_MS, TOAST_UNDO_MS, usesRowUndo, type DeleteTimers } from '../utils/pendingDelete';
import LevelBar from '../components/LevelBar';
import { CefrCard, CefrFlagRing, CefrPill, CefrSheet } from '../components/CefrLevel';
import { cefrByLanguage, cefrFor, type CefrProgress } from '../utils/cefr';
import Dropdown, { MenuDivider, MenuHeader, MenuItem, MenuSwitch } from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import { GlassActions, GlassBar, GlassGap, GlassList, GlassPane, GlassPill, GlassPlace, GlassRows, GlassUnder } from '../components/GlassHeader';
import { useGlassHeader, useGlassRoom, type GlassHeader } from '../hooks/useGlassHeader';
import { GLASS_BAR_HEIGHT, GLASS_ICON } from '../utils/glassHeader';
import IconButton from '../components/IconButton';
import HoldableRow from '../components/HoldableRow';
import WordActionSheet from '../components/WordActionSheet';
import Mark100Icon from '../components/Mark100Icon';
import { withTooltip } from '../components/SpotifyConnect';
import { wordSheetActions } from '../utils/wordSheetActions';
import { frequencyCounts } from '../utils/bookFrequency';
import SourceSwitch from '../components/SourceSwitch';
import { useWordsSource } from '../hooks/useWordsSource';
import { useSeenFrequencies } from '../hooks/useSeenFrequencies';
import { WORDS_LANGUAGES_KEY } from '../utils/openedLanguage';
import { isWordOfSource } from '../utils/textSource';
import { areSongWordsCounted, precountSongWords, rankSavedWords, WordFrequency } from '../utils/wordFrequency';
import { matchesSearch, plainQuery, sortBySearch } from '../utils/search';
import { usePersistedState } from '../hooks/usePersistedState';
import BulkEditBar from '../components/BulkEditBar';
import SongFilter from '../components/SongFilter';
import { compareMostMissed, isTricky, nextDueAt } from '../utils/wordQuiz';
import { isMarkedKnown } from '../utils/skills';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { getPreloadedIpa, getPreloadedWord, loadPreloadedIpa, preloadedIpaVersion } from '../utils/preloadedIpa';
import { useStableArray } from '../hooks/useStableArray';
import { formatIpa } from '../utils/ipaDisplay';
import {
  commonLanguage, isTopColumnSharesOf, isTopMode, listStartAbove, missedWords, resizeTopColumns, topColumnCount, topColumnsFor,
  topColumnSharesDefault, topWordLevel, unsavedAsTable, wordsListWidth, wordsNeedsSidebarRoom, wordsPanelWidth, TOP_COLUMN_LABELS, TOP_MODE_LABELS, TOP_MODES, type TopMode,
} from '../utils/topModes';
import { ROW_ACTIONS_SLOT_WIDTH, tableSkillsFor, wordsTableFits } from '../utils/wordsTable';
import { vocabList } from '../utils/vocabTest';
import { useWordsTopRequest } from '../navigation/openWordsTop';
import BackToReviewStrip, { BACK_TO_REVIEW_STRIP_SPACE } from '../components/BackToReviewStrip';
import { useBackToReview } from '../navigation/backToReview';
import { useIsReviewHosted } from '../navigation/reviewHost';
import { formatEventDay } from '../utils/wordHistory';
import { makeKnownListChecker } from '../utils/knownList';
import RollingText from '../components/RollingText';
import { WordLevelPill, hasLevelColumn } from '../features/cefrlex';

interface PendingDeletion {
  id: string;
  item: WordEntry;
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

type WordSort = 'recent' | 'missed' | 'due';
const isWordSort = (value: unknown): value is WordSort => value === 'recent' || value === 'missed' || value === 'due';

type TopSort = 'songs' | 'sentences' | 'appearances' | 'level';
const isTopSort = (value: unknown): value is TopSort =>
  value === 'songs' || value === 'sentences' || value === 'appearances' || value === 'level';
// Top words' levels, as saved words have them; a word not saved yet is below Seen
const TOP_LEVELS: (MasteryLevel | 'Unsaved')[] = ['Unsaved', ...MASTERY_LEVELS];
const isTopLevels = (value: unknown): value is (MasteryLevel | 'Unsaved')[] =>
  Array.isArray(value) && value.every((v) => TOP_LEVELS.includes(v));

const NO_FREQUENCIES: WordFrequency[] = [];
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Common opened from the Review pill: rows drawn above its word at first, and loaded each time you scroll up to them */
const COMMON_ROWS_ABOVE = 30;
const COMMON_ROWS_MORE = 40;

/** What a source's texts and lines are called */
const TEXT_UNITS: Record<TextSource, string> = { all: 'Texts', songs: 'Songs', books: 'Chapters', snippets: 'Texts' };
const LINE_LABELS: Record<TextSource, string> = { all: 'Lines', songs: 'Lyric lines', books: 'Sentences', snippets: 'Lines' };

/** A word's key in the saved-word index and in a Top highlight: its language and lowercase spelling */
const wordKey = (language: string, word: string) => `${languageKey(language)}\u0000${word.toLowerCase()}`;

/** A word marked Known from a Top row: what Undo puts back, once its save is in */
type KnownEntry = { item: WordFrequency; id?: string; before?: MasteryLevel; saved: Promise<void> };

/** A held row's word, for the Mark 100% / Ignore sheet */
type HeldWord = { item: WordFrequency; color?: string; meta?: string; known: boolean };

type FrequencyRowActions = {
  open: (item: WordFrequency) => void;
  hold: (held: HeldWord) => void;
  mark100: (item: WordFrequency) => void;
  ignore: (item: WordFrequency) => void;
};

/**
 * A Seen or Unsaved row: rank, word (in its level's color once saved), IPA and meaning while unsaved, and
 * how often it comes up; a long press opens Mark 100% / Ignore. Drawn again only when what it shows
 * changes, so marking one word doesn't draw every row of the list again (LYR-146)
 */
const FrequencyRow = React.memo(function FrequencyRow({
  item,
  rank,
  level,
  saved,
  listedKnown,
  highlighted,
  showIpaBrackets,
  table,
  hoverActions,
  countOnTop,
  from,
  actions,
  levelColumn,
}: {
  item: WordFrequency;
  rank: number;
  level?: MasteryLevel;
  saved: boolean;
  /** Not saved but on the known list */
  listedKnown: boolean;
  highlighted: boolean;
  showIpaBrackets: boolean;
  /** Unsaved on a wide screen: one line across the width (word and IPA, meaning, songs, count), like Saved's rows */
  table?: boolean;
  /** On web: Mark 100% and Ignore show as buttons beside the count while the mouse is on the row, in place of the long press */
  hoverActions?: boolean;
  /** Wide layouts: the count (and hover buttons) sit on the word's line, so the meaning and "n songs · n lines" get the row's whole width */
  countOnTop?: boolean;
  /** What it was counted from, which names its units */
  from: TextSource;
  /** Tells when Learn preloaded more IPA and meanings, read here from the cache */
  preloadedVersion: number;
  actions: FrequencyRowActions;
  /** Whether a language in the list has levels */
  levelColumn: boolean;
}) {
  const ipa = saved ? undefined : getPreloadedIpa(item.language, item.word);
  const meaning = saved ? undefined : getPreloadedWord(item.language, item.word)?.definition;
  const color = level ? getMasteryLevelColor(level) : undefined;
  const [hovered, setHovered] = useState(false);
  const hoverable = !!hoverActions && Platform.OS === 'web';
  const known = level === 'Known' || listedKnown;
  const trailing = <Text style={styles.frequencyCount}>×{item.count}</Text>;
  // Mark 100% / Ignore take their own slot (hidden until the mouse is on the row), so showing them moves nothing (LYR-220)
  const actionButtons = hoverable ? <FrequencyHoverActions item={item} known={known} actions={actions} shown={hovered} /> : null;
  return (
    <HoldableRow
      style={[styles.frequencyRow, table && styles.frequencyTableRow, highlighted && styles.highlightRow]}
      onPress={() => actions.open(item)}
      onHoverChange={hoverable ? setHovered : undefined}
      // A long press opens Mark 100% / Ignore (e.g. a name or a filler like "oh")
      onHold={() => actions.hold({
        item,
        color,
        meta: `×${item.count} · ${frequencyCounts(item, from)}`,
        known: level === 'Known' || listedKnown,
      })}
      accessibilityHint="Long press for Mark 100% or Ignore"
    >
      <Text style={styles.frequencyRank}>{rank}</Text>
      {levelColumn && <WordLevelPill word={item.word} language={item.language} column />}
      {table ? (
        <>
          <View style={[styles.tableCell, styles.tableWordCell]}>
            {/* Rolls when it doesn't fit instead of "…" (LYR-178) */}
            <RollingText fadeColor={Colors.background}>
              <Text style={[styles.frequencyWord, !!color && { color }]}>{item.word}</Text>
              {!!ipa && <Text style={styles.frequencyIpa}>{formatIpa(ipa, showIpaBrackets)}</Text>}
            </RollingText>
          </View>
          <View style={[styles.tableCell, { flex: 1 }]}>
            {!!meaning && <Text style={styles.frequencyMeaning} numberOfLines={1}>{meaning}</Text>}
          </View>
          {actionButtons}
          <View style={[styles.tableCell, styles.tableSongsCell]}>
            <Text style={styles.frequencySongs} numberOfLines={1}>
              {frequencyCounts(item, from)}
            </Text>
          </View>
          {trailing}
        </>
      ) : (<>
      <View style={styles.frequencyWordColumn}>
        <View style={countOnTop ? styles.frequencyTopLine : undefined}>
          <View style={[styles.frequencyWordLine, countOnTop && { flex: 1 }]}>
            <Text style={[styles.frequencyWord, !!color && { color }]}>{item.word}</Text>
            {!!ipa && <Text style={styles.frequencyIpa}>{formatIpa(ipa, showIpaBrackets)}</Text>}
          </View>
          {countOnTop && trailing}
        </View>
        {!!meaning && (
          <Text style={styles.frequencyMeaning} numberOfLines={2}>
            {meaning}
          </Text>
        )}
        {countOnTop && hoverable ? (
          <View style={styles.frequencySongsLine}>
            <Text style={[styles.frequencySongs, { flex: 1 }]}>
              {frequencyCounts(item, from)}
            </Text>
            {actionButtons}
          </View>
        ) : (
          <Text style={styles.frequencySongs}>
            {frequencyCounts(item, from)}
          </Text>
        )}
      </View>
      {!countOnTop && trailing}
      </>)}
    </HoldableRow>
  );
});

/** Mark 100% and Ignore, in a slot of their own beside the songs text; visible only while the mouse is on the row (web) */
function FrequencyHoverActions({ item, known, actions, shown }: { item: WordFrequency; known: boolean; actions: FrequencyRowActions; shown: boolean }) {
  return (
    <View style={[styles.hoverActions, !shown && styles.hoverActionsHidden]} pointerEvents={shown ? 'auto' : 'none'}>
      {wordSheetActions({ known, ignored: false }).map((action) =>
        action === 'mark100' ? (
          <HoverAction key={action} tip="Mark 100%" onPress={() => actions.mark100(item)}>
            <Mark100Icon />
          </HoverAction>
        ) : (
          <HoverAction key={action} tip="Ignore" onPress={() => actions.ignore(item)}>
            <Ionicons name="eye-off-outline" size={18} color={Colors.textSecondary} />
          </HoverAction>
        ),
      )}
    </View>
  );
}

/** A button beside a row's count, shown on hover on web, with its name in a tooltip */
function HoverAction({ tip, onPress, children }: { tip: string; onPress: () => void; children: React.ReactNode }) {
  return withTooltip(true, tip,
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tip}
      style={({ hovered }: any) => [styles.hoverAction, hovered && styles.hoverActionOn]}
    >
      {children}
    </Pressable>,
  );
}

/**
 * The line between two Top columns; dragging it sideways moves the width between them (mouse on web,
 * finger on a phone in landscape). Its grab area is wider than the 1px line
 */
function TopColumnDivider({ onStart, onMove, onEnd }: { onStart: () => void; onMove: (dx: number) => void; onEnd: () => void }) {
  const drag = useResizeDrag({ onStart, onMove, onEnd: () => onEnd() });
  return (
    <View style={styles.topColumnDivider}>
      <View {...drag} style={styles.topColumnGrip} accessibilityLabel="Drag to resize the columns" />
    </View>
  );
}

type CommonItem = { word: string; language: string; rank: number };

/**
 * A Common row: the word's place on the language's frequency list, colored by its level when saved (white
 * while not saved, so no "Not saved" line), its IPA and its meaning; a long press opens Mark 100% / Ignore. Drawn again only when what it shows
 * changes, so lighting the word the Review pill asked for (and unlighting it) doesn't draw every row of
 * the list again mid-scroll (LYR-152)
 */
const CommonRow = React.memo(function CommonRow({
  item,
  level,
  meaning,
  ipa,
  showIpaBrackets,
  highlighted,
  actions,
}: {
  item: CommonItem;
  level?: MasteryLevel;
  meaning?: string;
  /** The saved word's IPA, or the one Learn preloaded for a word not saved yet */
  ipa?: string;
  showIpaBrackets: boolean;
  highlighted: boolean;
  actions: FrequencyRowActions;
}) {
  const color = level ? getMasteryLevelColor(level) : undefined;
  const frequency = (): WordFrequency => ({ word: item.word, language: item.language, count: 0, songCount: 0, sentenceCount: 0 });
  return (
    <HoldableRow
      style={[styles.frequencyRow, highlighted && styles.highlightRow]}
      onPress={() => actions.open(frequency())}
      onHold={() => actions.hold({ item: frequency(), color, meta: `Common #${item.rank}`, known: level === 'Known' })}
      accessibilityHint="Long press for Mark 100% or Ignore"
    >
      <Text style={styles.frequencyRank}>{item.rank}</Text>
      {hasLevelColumn([item]) && <WordLevelPill word={item.word} language={item.language} column />}
      <View style={styles.commonColumns}>
        <View style={styles.commonWordSide}>
          <Text style={[styles.frequencyWord, !!color && { color }]}>{item.word}</Text>
          {!!ipa && <Text style={styles.frequencyIpa}>{formatIpa(ipa, showIpaBrackets)}</Text>}
        </View>
        {!!meaning && <Text style={styles.commonMeaning}>{meaning}</Text>}
      </View>
    </HoldableRow>
  );
});

/** Opens a word's Word Details, marked for the timing recorder (up to Word Details' "word details drawn") */
const openWord: typeof openWordDetails = (params, options) => {
  perfMark('word details tap');
  return openWordDetails(params, options);
};

// Saved's list: the level bar, the level card and the filter row all scroll away with the words (LYR-492).
// The first two come back at the top of the list; the filter row slides back as soon as you scroll up, as a
// second copy drawn over the list. Not a sticky header: on Android that one still measures and takes touches
// where it was before it stuck, so its menus opened off screen. Both read their content from context, so a
// filter change redraws them without redrawing the list
const SavedHeaderContext = React.createContext<{ stats: React.ReactNode; tools: React.ReactNode }>({ stats: null, tools: null });

/** The copy of the filter row: not drawn while the row in the list is in place, else slid out of sight or in */
type Docked = 'off' | 'hidden' | 'shown';
/** How far the list is scrolled, how tall it is, and where the current scroll direction was last measured from */
interface Dock { y: number; mark: number; stats: number; content: number; list: number; show: (docked: Docked | ((was: Docked) => Docked)) => void }
/** Scrolling this far one way hides or shows the row, so a finger's wobble doesn't */
const DOCK_TURN = 8;
const updateDock = (dock: Dock) => {
  // A list that got shorter doesn't always report that it moved back, and a bounce past the end isn't a turn
  const y = Math.min(dock.y, Math.max(0, dock.content - dock.list));
  const turned = Math.abs(y - dock.mark) > DOCK_TURN ? (y < dock.mark ? 'shown' : 'hidden') : null;
  if (turned) dock.mark = y;
  if (!(dock.stats > 0 && y > dock.stats)) dock.show('off');
  else dock.show((was) => turned ?? (was === 'off' ? 'hidden' : was));
};

function SavedHeader({ dock }: { dock: Dock }) {
  const { stats, tools } = React.useContext(SavedHeaderContext);
  return (
    <>
      <View
        onLayout={(e) => {
          const { height } = e.nativeEvent.layout;
          if (height > 0) dock.stats = height;
          updateDock(dock);
        }}
      >
        {stats}
      </View>
      {tools}
    </>
  );
}

/** The copy of the filter row over the list. It keeps its own state, so docking doesn't redraw the screen */
function DockedTools({ dock, glass }: { dock: Dock; glass: GlassHeader | null }) {
  // Under a glass header it docks below the glass, and slides away past it to the screen's top
  const room = useGlassRoom(glass, 'saved');
  const { tools } = React.useContext(SavedHeaderContext);
  const [docked, setDocked] = useState<Docked>('off');
  const [height, setHeight] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;
  React.useLayoutEffect(() => {
    dock.show = setDocked;
    updateDock(dock);
    return () => { dock.show = () => {}; };
  }, [dock]);
  React.useEffect(() => {
    if (docked === 'off') return slide.setValue(0);
    // Not the native driver: with it, Android measures the row where it was, and menus open off screen
    Animated.timing(slide, { toValue: docked === 'shown' ? 1 : 0, duration: 180, useNativeDriver: false }).start();
  }, [docked, slide]);
  if (docked === 'off') return null;
  return (
    <Animated.View
      style={[styles.dockedTools, { top: room }, { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-(height || 400) - room, 0] }) }] }]}
      pointerEvents={docked === 'shown' ? 'auto' : 'none'}
      aria-hidden={docked !== 'shown'}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      {room > 0 && <View style={[styles.dockedGround, { top: -room, height: room }]} />}
      {tools}
    </Animated.View>
  );
}

export default function WordsScreen() {
  usePerfRender('Words screen');
  const navigation = useNavigation<any>();
  const bottomInset = useListBottomInset();
  const barSpace = useFloatingBarSpace();
  const [cefrExpanded, setCefrExpanded] = useState(false);
  const [cefrWraps, setCefrWraps] = useState(false);
  const [cefrRowH, setCefrRowH] = useState(0);
  const words = useStoreWhileShown((s) => s.words);
  // The Saved list leaves out words set to 100% by hand: they're marked known (LYR-310)
  // All | Songs | Books | Snippets: the lists and the language menu follow it
  const [source, setSource] = useWordsSource();
  const sourceWords = React.useMemo(() => (source === 'all' ? words : words.filter((w) => isWordOfSource(w, source))), [words, source]);
  const shownWords = React.useMemo(() => sourceWords.filter((w) => !isMarkedKnown(w)), [sourceWords]);
  const deleteWord = useStore((s) => s.deleteWord);
  const deleteWords = useStore((s) => s.deleteWords);
  const setWordsLevel = useStore((s) => s.setWordsLevel);
  // Select mode, for unsaving many words at once
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const songs = useStoreWhileShown((s) => s.songs);
  const ignoredWords = useStoreWhileShown((s) => s.ignoredWords);
  const excludedLanguages = useStoreWhileShown((s) => s.excludedLanguages);
  const toggleExcludedLanguage = useStore((s) => s.toggleExcludedLanguage);
  const knownLists = useStore((s) => s.knownLists);
  const cefrLevels = React.useMemo(() => cefrByLanguage(words.filter((w) => !isLanguageExcluded(excludedLanguages, w.language)), knownLists, (l) => isLanguageExcluded(excludedLanguages, l)), [words, excludedLanguages, knownLists]);
  const [cefrSheet, setCefrSheet] = React.useState<CefrProgress | null>(null);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  // Top words just ignored with a long press, each with an Undo for a few seconds
  const [justIgnored, setJustIgnored] = useState<WordFrequency[]>([]);
  // Saved or Top view, kept across restarts
  const [showFrequency, setShowFrequency] = usePersistedState('@lyricsionary_words_top_view', false, isBoolean);
  // Top view: only words not saved yet, the ones left to learn
  const [hideSavedInTop, setHideSavedInTop] = usePersistedState('@lyricsionary_words_top_unsaved', false, isBoolean);
  // Top view: what ranks the words, kept across restarts
  const [topSort, setTopSort] = usePersistedState<TopSort>('@lyricsionary_words_top_sort', 'appearances', isTopSort);
  // Top view: levels hidden from the list (e.g. Known words like "ich"), kept across restarts
  const [hiddenTopLevels, setHiddenTopLevels] = usePersistedState<(MasteryLevel | 'Unsaved')[]>(
    '@lyricsionary_words_top_hidden_levels', [], isTopLevels);
  // Top view: which list, the language's frequency list (Common), the songs' words (Seen) or the saved
  // words answered wrong most (Missed), kept across restarts
  const [storedTopMode, setTopMode] = usePersistedState<TopMode>('@lyricsionary_words_top_mode', 'seen', isTopMode);
  // A word shown from the Top #n pill under a review answer: its row is scrolled to and lit for a moment
  // Common from the pill starts a few dozen rows above its word, so the word is on screen at once instead
  // of after drawing every row before it (seconds for word #647); rows above load as you scroll up (LYR-152)
  const [commonAnchor, setCommonAnchor] = useState<{ key: string; language: string } | null>(null);
  const [commonMoreAbove, setCommonMoreAbove] = useState(0);
  const [highlight, setHighlight] = useState<{ key: string; mode: TopMode } | null>(null);
  // Unsaved view: words of the lyrics not saved yet whose IPA Learn preloaded, most frequent first
  const [showUnsaved, setShowUnsaved] = usePersistedState('@lyricsionary_words_unsaved_view', false, isBoolean);
  const showIpaBrackets = useStore((s) => s.showIpaBrackets);
  const [ipaCacheLoaded, setIpaCacheLoaded] = useState(false);
  const [preloadedVersion, setPreloadedVersion] = useState(preloadedIpaVersion);
  React.useEffect(() => {
    void loadPreloadedIpa().then(() => {
      setIpaCacheLoaded(true);
      setPreloadedVersion(preloadedIpaVersion());
    });
    // Words Learn preloaded meanwhile are listed when coming back to this screen
    return navigation.addListener('focus', () => setPreloadedVersion(preloadedIpaVersion()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Top and Unsaved both list the lyrics' words by how often they come up
  const listsFrequencies = showFrequency || showUnsaved;
  const view: 'saved' | 'top' | 'unsaved' = showUnsaved ? 'unsaved' : showFrequency ? 'top' : 'saved';
  // Views (and Top's lists) drawn since the screen came up stay drawn, hidden, so switching back to one is
  // instant. One not drawn yet shows a spinner first and is worked out and drawn right after (drawnViews,
  // below): drawn in the same go as the tap, opening Words or a tab the first time took seconds on a phone
  const [drawnViews, setDrawnViews] = useState<ReadonlySet<string>>(() => new Set());
  const topDrawn = React.useMemo(() => [...drawnViews].some((key) => key.startsWith('top:')), [drawnViews]);
  const openedViews = React.useMemo(() => ({ has: (v: string) => (v === 'top' ? topDrawn : drawnViews.has(v)) }), [drawnViews, topDrawn]);
  const isWide = useIsWide();
  // Wide: Word Details opens in a panel on the right (as in Learn); the address stays /words.
  // Told by focus events, not the focus hook, which drew this whole screen again (its search included) each
  // time a word was opened from it on mobile, before Word Details could show
  const lookupParams = useEmbeddedLookup((s) => s.params);
  React.useEffect(() => {
    let release = hostLookupWhile('Words', isWide && navigation.isFocused());
    const host = (hosting: boolean) => {
      release();
      release = hostLookupWhile('Words', isWide && hosting);
    };
    const offFocus = navigation.addListener('focus', () => host(true));
    const offBlur = navigation.addListener('blur', () => host(false));
    return () => {
      offFocus();
      offBlur();
      release();
    };
  }, [isWide, navigation]);
  // With room for them, Top shows Common, Seen and Missed side by side as columns, and Unsaved shows its
  // words as a grid of cards, instead of one long list with most of the width empty
  const { width: windowWidth } = useWindowDimensions();
  const sidebarWidth = useSidebarWidth(sidebarWidthOf);
  // The Word Editor's panel slides in and out, and the header's right and centre glide with it (LYR-459)
  const lookupSlide = useSidePanel(isWide && !!lookupParams);
  const panelWidth = wordsPanelWidth(windowWidth, sidebarWidth);
  const listWidth = wordsListWidth(windowWidth, { wide: isWide, sidebarWidth, panelOpen: !!lookupParams });
  // Words and the Word Editor don't both fit: the sidebar collapses until there is room or the editor closes.
  // Judged by the expanded width, so expanding it by hand meanwhile stays expanded
  const editorOpen = useEmbeddedLookup((s) => showsLookupIn(s, 'Words'));
  const expandedSidebarWidth = useSidebarWidth((s) => s.width);
  const needsSidebarRoom = isWide && editorOpen && wordsNeedsSidebarRoom(windowWidth, expandedSidebarWidth);
  React.useEffect(() => {
    if (!needsSidebarRoom) return;
    useSidebarWidth.getState().setSqueezed(true);
    return () => useSidebarWidth.getState().setSqueezed(false);
  }, [needsSidebarRoom]);
  // Top's columns: Common, Seen and Missed, with Unsaved as a fourth when the width fits it
  const columnCount = topColumnCount(listWidth);
  const topColumns = columnCount > 1;
  const topColumnKeys = topColumnsFor(columnCount === 4 ? 4 : 3);
  // The columns' widths, kept across reloads (three and four columns apart); while a divider is dragged,
  // the live widths draw from dragShares
  const [savedShares3, setSavedShares3] = usePersistedState<number[]>(
    '@lyricsionary_words_top_column_shares', topColumnSharesDefault(3), isTopColumnSharesOf(3));
  const [savedShares4, setSavedShares4] = usePersistedState<number[]>(
    '@lyricsionary_words_top_column_shares_4', topColumnSharesDefault(4), isTopColumnSharesOf(4));
  const savedTopShares = columnCount === 4 ? savedShares4 : savedShares3;
  const setSavedTopShares = columnCount === 4 ? setSavedShares4 : setSavedShares3;
  const [dragShares, setDragShares] = useState<number[] | null>(null);
  const topShares = dragShares?.length === topColumnKeys.length ? dragShares : savedTopShares;
  const dragStartShares = useRef<number[]>(topShares);
  const liveTopShares = useRef<number[] | null>(null);
  // Unsaved as one-line rows across the width, like Saved, once there's room
  const unsavedTable = unsavedAsTable(listWidth);
  useBackToQuit();
  // Recently saved first, most missed first (by the share of quiz answers that were wrong) or the
  // next due first, kept across restarts
  const [sort, setSort] = usePersistedState<WordSort>('@lyricsionary_words_sort', 'recent', isWordSort);
  // The lyric line each word was saved from, under its meaning; off to fit more words on screen
  const [showLyricLines, setShowLyricLines] = usePersistedState('@lyricsionary_words_lyric_lines', true, isBoolean);
  const sortedWords = React.useMemo(() => {
    const now = Date.now();
    // Not due again (Known) last
    const dueAt = (w: WordEntry) => nextDueAt(w, now) ?? Infinity;
    const due = sort === 'due' ? new Map(shownWords.map((w) => [w.id, dueAt(w)])) : null;
    return [...shownWords].sort((a, b) =>
      (sort === 'missed' ? compareMostMissed(a.quiz, b.quiz) : 0) ||
      (due ? due.get(a.id)! - due.get(b.id)! || 0 : 0) ||
      b.lastLookedUp - a.lastLookedUp
    );
  }, [shownWords, sort]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // The lists follow the search a moment behind the typing, so each key shows at once in the box and
  // React can drop a search the next key makes out of date (each one goes over every list's words)
  const listQuery = React.useDeferredValue(searchQuery);
  // Opening a text sets it to its main language (utils/openedLanguage)
  const [selectedLanguages, setSelectedLanguages] = usePersistedState<string[]>(WORDS_LANGUAGES_KEY, [], isStringArray);
  const [selectedLevel, setSelectedLevel] = useState<MasteryLevel | null>(null);
  // Only the words saved from this song
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  // Only words answered wrong lately
  const [trickyOnly, setTrickyOnly] = useState(false);
  // The Top #n pill asked for a word: Top in its mode, on its language, nothing filtering it out
  const topRequest = useWordsTopRequest((s) => s.request);
  // The strip back to the review (opened from a quiz's Top #n pill); toasts stack above it
  const backToReviewWanted = useBackToReview((s) => s.fromReview && !!s.place);
  // Only whether a review runs: the review itself changes as its quizzes are built, which drew this whole
  // screen again while its list was scrolled (LYR-152)
  const reviewHosted = useIsReviewHosted();
  const backToReviewShown = backToReviewWanted && reviewHosted;
  React.useEffect(() => {
    if (!topRequest) return;
    useWordsTopRequest.setState({ request: null });
    setShowFrequency(true);
    setShowUnsaved(false);
    setTopMode(topRequest.mode);
    setSelectedLanguages([topRequest.language]);
    setSearchQuery('');
    setHideSavedInTop(false);
    setHiddenTopLevels([]);
    setHighlight({ key: wordKey(topRequest.language, topRequest.word), mode: topRequest.mode });
    setCommonAnchor(topRequest.mode === 'common' ? { key: wordKey(topRequest.language, topRequest.word), language: topRequest.language } : null);
    setCommonMoreAbove(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topRequest]);
  React.useEffect(() => {
    // Stays lit while the strip back to the review shows, so the quizzed word is easy to find again
    if (!highlight || backToReviewShown) return;
    const timer = setTimeout(() => setHighlight(null), 4000);
    return () => clearTimeout(timer);
  }, [highlight, backToReviewShown]);
  const [thisWeekOnly, setThisWeekOnly] = useState(false);

  const [pendingDeletions, setPendingDeletions] = useState<PendingDeletion[]>([]);
  // Web's table rows show Undo in the deleted word's row (LYR-188); elsewhere a toast does
  const web = Platform.OS === 'web';
  const savedAsTable = isWide && wordsTableFits(listWidth, showLyricLines, web);
  // Each skill's % in the rows, or on the cards where the rows don't fit (LYR-437)
  const tableSkills = savedAsTable && web ? tableSkillsFor(listWidth, showLyricLines) : null;
  const cardSkills = web && isWide && !savedAsTable;
  const rowUndoOn = usesRowUndo(savedAsTable, Platform.OS);
  const rowUndoOnRef = useRef(rowUndoOn);
  rowUndoOnRef.current = rowUndoOn;
  // The row under the pointer: its wait stops meanwhile
  const [undoPausedId, setUndoPausedId] = useState<string | null>(null);
  // Rows whose wait ended and that are folding away
  const [foldingIds, setFoldingIds] = useState<Set<string>>(new Set());
  const deleteTimersRef = useRef<DeleteTimers | null>(null);
  if (!deleteTimersRef.current) {
    const finish = (id: string) => {
      deleteWord(id);
      setPendingDeletions((prev) => prev.filter((d) => d.id !== id));
      setUndoPausedId((prev) => (prev === id ? null : prev));
      setFoldingIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
    };
    deleteTimersRef.current = createDeleteTimers((id, immediate) => {
      // A table row folds away before it goes (LYR-188); leaving the screen, and the toast, delete at once
      if (immediate || !rowUndoOnRef.current) return finish(id);
      setFoldingIds((prev) => new Set(prev).add(id));
      setTimeout(() => finish(id), ROW_FOLD_MS);
    });
  }

  // The source's words sorted by how often they come up, excluding ignored words
  const needsFrequencies = openedViews.has('top') || openedViews.has('unsaved');
  const counted = useSeenFrequencies(source, needsFrequencies);
  const seenFrequencies = counted ?? NO_FREQUENCIES;
  // Books are counted in the background (LYR-313), with a spinner meanwhile
  const counting = needsFrequencies && !counted;
  // While Saved shows, the songs' words are counted a few songs at a time, so opening Top or Unsaved
  // needn't read every song's lyrics at once (that took seconds with many songs)
  React.useEffect(() => {
    if (needsFrequencies || areSongWordsCounted(songs)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let next = 0;
    const step = () => {
      if (cancelled) return;
      precountSongWords(songs.slice(next, next + 4));
      next += 4;
      if (next < songs.length) timer = setTimeout(step, 16);
      else timer = setTimeout(() => !cancelled && rankSavedWords(songs, ignoredWords, makeIgnoredWordChecker), 16);
    };
    timer = setTimeout(step, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needsFrequencies, songs, ignoredWords]);

  // Get all unique languages from words and count occurrences
  const { availableLanguages, languageCounts } = React.useMemo(() => {
    const counts: Record<string, number> = {};
    (listsFrequencies ? seenFrequencies : shownWords).forEach((word) => {
      counts[word.language] = (counts[word.language] ?? 0) + 1;
    });
    return {
      availableLanguages: Object.keys(counts).sort(),
      languageCounts: counts,
    };
  }, [shownWords, seenFrequencies, listsFrequencies]);

  // Saved words by language and lowercase word, for coloring the Top list (the first one wins, like find);
  // keyed by languageKey so a word saved under "French" colors a song's "fr" word. A form merged into
  // a word counts as saved, after any word saved with that spelling
  const savedWordIndex = React.useMemo(() => {
    const reversed = [...words].reverse();
    const key = (w: WordEntry, spelling: string) => `${languageKey(w.language)}\u0000${spelling.toLowerCase()}`;
    return new Map<string, WordEntry>([
      ...reversed.flatMap((w) => (w.forms ?? []).map((form) => [key(w, form), w] as const)),
      ...reversed.map((w) => [key(w, w.word), w] as const),
    ]);
  }, [words]);
  // Words marked known on the known list (e.g. by a vocabulary test) count as Known, though not saved
  const isListedKnown = React.useMemo(() => makeKnownListChecker(knownLists), [knownLists]);
  const topLevelOf = (w: WordFrequency): MasteryLevel | 'Unsaved' =>
    topWordLevel(savedWordIndex.get(wordKey(w.language, w.word)), isListedKnown(w.word, w.language)) ?? 'Unsaved';

  // Top and Unsaved's lists, both kept so switching between them redraws nothing
  const { unsavedFrequencyCount, topLevelCounts, topFrequencies, unsavedFrequencies } = React.useMemo(() => {
    const inLanguages = (list: WordFrequency[]) => list.filter(
      (w) => selectedLanguages.length === 0 || selectedLanguages.includes(w.language),
    );
    const searchedIn = (list: WordFrequency[]) => (listQuery.trim() ? list.filter((w) => matchesSearch(w.word, listQuery)) : list);
    const languageFrequencies = inLanguages(seenFrequencies);
    const levelOf = new Map<WordFrequency, MasteryLevel | 'Unsaved'>();
    const counts: Partial<Record<MasteryLevel | 'Unsaved', number>> = {};
    for (const w of languageFrequencies) {
      const level = topLevelOf(w);
      levelOf.set(w, level);
      counts[level] = (counts[level] ?? 0) + 1;
    }
    const searched = searchedIn(languageFrequencies);
    const top = searched.filter((w) => (!hideSavedInTop || levelOf.get(w) === 'Unsaved') && !hiddenTopLevels.includes(levelOf.get(w)!));
    const levelRank = (w: WordFrequency) => TOP_LEVELS.indexOf(levelOf.get(w)!);
    const by = {
      songs: (a: WordFrequency, b: WordFrequency) => b.songCount - a.songCount || b.sentenceCount - a.sentenceCount,
      sentences: (a: WordFrequency, b: WordFrequency) => b.sentenceCount - a.sentenceCount || b.songCount - a.songCount,
      appearances: null,
      level: (a: WordFrequency, b: WordFrequency) => levelRank(a) - levelRank(b),
    }[topSort];
    return {
      unsavedFrequencyCount: counts.Unsaved ?? 0,
      topLevelCounts: counts,
      // Ties keep the order of appearances (the list is already sorted by them)
      topFrequencies: sortBySearch(by ? [...top].sort((a, b) => by(a, b) || b.count - a.count) : top, listQuery, (w) => [w.word]),
      unsavedFrequencies: searched.filter((w) => topLevelOf(w) === 'Unsaved' && !!getPreloadedWord(w.language, w.word)),
    };
    // topLevelOf comes from savedWordIndex; preloadedVersion tells when Learn preloaded more words
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seenFrequencies, selectedLanguages, savedWordIndex, isListedKnown, listQuery, hideSavedInTop, hiddenTopLevels, topSort, preloadedVersion]);

  // Common: the language's frequency list, one language at a time; ranks stay the list's own when filtered
  const commonLang = React.useMemo(() => commonLanguage(selectedLanguages), [selectedLanguages]);
  // Common needs one language picked (it's off under All languages); Seen shows while it's off
  const topMode: TopMode = storedTopMode === 'common' && !commonLang ? 'seen' : storedTopMode;
  const commonDrawn = drawnViews.has('top:common') || drawnViews.has('top:columns');
  const commonItems = React.useMemo(() => {
    if (!commonDrawn || !commonLang) return [];
    const list = vocabList(commonLang)?.words ?? [];
    const items = list.map((word, i) => ({ word, language: commonLang, rank: i + 1 }));
    // Elided starts like c' and l' keep their rank but aren't listed
    return sortBySearch(items.filter((w) => !w.word.endsWith("'") &&
      (!listQuery.trim() || matchesSearch(w.word, listQuery)) &&
      (!hideSavedInTop || (!savedWordIndex.has(wordKey(w.language, w.word)) && !isListedKnown(w.word, w.language)))),
      listQuery, (w) => [w.word]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commonDrawn, commonLang, listQuery, hideSavedInTop, savedWordIndex, isListedKnown]);
  // Where Common starts: a few dozen rows above the pill's word while you're on what the pill opened
  // (its language, no search, saved words shown), else at the top
  const commonAnchorIndex = commonAnchor && commonLang && languageKey(commonLang) === languageKey(commonAnchor.language) &&
    !listQuery.trim() && !hideSavedInTop ? commonItems.findIndex((w) => wordKey(w.language, w.word) === commonAnchor.key) : -1;
  const commonStart = listStartAbove(commonAnchorIndex, COMMON_ROWS_ABOVE, commonMoreAbove);
  const commonShown = React.useMemo(() => (commonStart ? commonItems.slice(commonStart) : commonItems), [commonItems, commonStart]);
  // The pill's settings changed (another language, a search): Common starts at the top from then on
  React.useEffect(() => {
    if (commonAnchor && commonAnchorIndex < 0 && commonItems.length) setCommonAnchor(null);
  }, [commonAnchor, commonAnchorIndex, commonItems.length]);
  // Missed: saved words answered wrong, most missed first, in the languages picked
  const missedDrawn = drawnViews.has('top:missed') || drawnViews.has('top:columns');
  const missedItems = React.useMemo(() => {
    if (!missedDrawn) return [];
    const inLanguages = selectedLanguages.length ? sourceWords.filter((w) => selectedLanguages.some((l) => languageKey(l) === languageKey(w.language))) : sourceWords;
    return sortBySearch(missedWords(inLanguages).filter((w) => !listQuery.trim() || matchesSearch(w.word, listQuery)), listQuery, (w) => [w.word]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missedDrawn, sourceWords, selectedLanguages, listQuery]);

  // The view (or Top list) on screen: drawn a frame after its spinner, the first time. Top and Unsaved
  // count the songs' words first, a few songs at a time so the screen keeps answering taps
  const viewKey = view === 'top' ? `top:${topColumns ? 'columns' : topMode}` : view;
  const viewDrawn = drawnViews.has(viewKey);
  // iPhone and Android: the words run behind the title row's glass or solid bar, and the rows under it leave on scroll (LYR-566)
  const topPane = topMode === 'missed' ? 'top-missed' : 'top';
  const glass = useGlassHeader('words', { on: !isWide, pinned: showSearch, resetKey: `${viewKey}/${source}`, view: view === 'top' ? topPane : view });
  const glassOn = !!glass?.on;
  const underGlass = (pane: string, node: React.ReactNode) => <GlassUnder glass={glass} view={pane}>{node}</GlassUnder>;
  // The loading timer: from the view's spinner until its list shows, the book words' count included
  const countingThisView = counting && view !== 'saved';
  useLoadTimer(
    viewDrawn && !countingThisView
      ? null
      : `Words · ${view === 'saved' ? 'Saved' : view === 'unsaved' ? 'Unsaved' : topColumns ? 'Top' : `Top, ${TOP_COLUMN_LABELS[topMode]}`}${view !== 'saved' && source !== 'songs' ? ` (${source})` : ''}`,
  );
  const songsRef = useRef(songs);
  songsRef.current = songs;
  React.useEffect(() => {
    if (viewDrawn) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let next = 0;
    const draw = () => {
      if (cancelled) return;
      const all = songsRef.current;
      if (viewKey !== 'saved' && viewKey !== 'top:common' && viewKey !== 'top:missed' && !areSongWordsCounted(all)) {
        precountSongWords(all.slice(next, next + 4));
        next += 4;
        timer = setTimeout(draw, 0);
        return;
      }
      perfMark('words view drawn');
      setDrawnViews((prev) => new Set(prev).add(viewKey));
    };
    void afterPaint(draw);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [viewKey, viewDrawn]);

  const ignoreFrequencyWord = (item: WordFrequency) => {
    void toggleIgnoredWord(item.word, item.language);
    setJustIgnored((prev) => [...prev, item]);
    setTimeout(() => setJustIgnored((prev) => prev.filter((w) => w !== item)), 5000);
  };

  // Marks a Top word Known: saves it when it isn't saved yet, else moves the saved word up to Known.
  // The row turns Known and the Undo toast shows on the tap itself; the save, and every list that shows
  // the word, follow once that's on screen (waiting for the save took seconds with many words, LYR-146)
  const addOrUpdateWord = useStore((s) => s.addOrUpdateWord);
  const [justKnown, setJustKnown] = useState<KnownEntry[]>([]);
  // Words marked Known whose change hasn't reached the store yet, shown Known meanwhile
  const [pendingKnown, setPendingKnown] = useState<ReadonlySet<string>>(() => new Set());
  const pendingKnownRef = useRef(new Set<string>());
  const markKnown = (item: WordFrequency) => {
    const key = wordKey(item.language, item.word);
    // A second tap before the first is saved does nothing
    if (pendingKnownRef.current.has(key)) return;
    perfMark('mark known down');
    const showPending = () => setPendingKnown(new Set(pendingKnownRef.current));
    const settle = () => {
      pendingKnownRef.current.delete(key);
      showPending();
    };
    pendingKnownRef.current.add(key);
    showPending();
    const saved = savedWordIndex.get(key);
    const entry: KnownEntry = {
      item,
      id: saved?.id,
      before: saved ? saved.masteryLevel || 'Seen' : undefined,
      saved: afterPaint(() => {
        const done = saved
          ? setWordsLevel([saved.id], 'Known')
          : addOrUpdateWord(item.word, item.language, getPreloadedIpa(item.language, item.word) || undefined, undefined, 'Known');
        // The store changed above, so the row is drawn Known from the word itself in the same draw
        settle();
        return done;
      }).catch((e) => {
        settle();
        console.error('Failed to mark a word known', e);
      }),
    };
    setJustKnown((prev) => [...prev, entry]);
    setTimeout(() => setJustKnown((prev) => prev.filter((w) => w !== entry)), 5000);
    perfMarkPainted('mark known painted');
  };
  const undoKnown = async (entry: KnownEntry) => {
    setJustKnown((prev) => prev.filter((w) => w !== entry));
    // The save may still be on its way: it's undone once it's in
    await entry.saved;
    if (entry.id && entry.before) await setWordsLevel([entry.id], entry.before);
    else {
      const added = useStore.getState().words.find(
        (w) => w.word.toLowerCase() === entry.item.word.toLowerCase() && languageKey(w.language) === languageKey(entry.item.language),
      );
      if (added) await deleteWord(added.id);
    }
  };

  const undoIgnore = (item: WordFrequency) => {
    void toggleIgnoredWord(item.word, item.language);
    setJustIgnored((prev) => prev.filter((w) => w !== item));
  };

  // A held Top / Unsaved row opens a sheet with Mark 100% and Ignore (LYR-149)
  const [held, setHeld] = useState<HeldWord | null>(null);
  const isIgnored = React.useMemo(() => makeIgnoredWordChecker(ignoredWords), [ignoredWords]);
  const heldKey = held ? wordKey(held.item.language, held.item.word) : null;

  // The rows' taps, the same functions every draw so a row is drawn again only when what it shows changes
  const rowActionsRef = useRef({ navigation, setHeld, markKnown, ignoreFrequencyWord });
  rowActionsRef.current = { navigation, setHeld, markKnown, ignoreFrequencyWord };
  const rowActions = React.useMemo<FrequencyRowActions>(() => ({
    open: (item) => openWord({ word: item.word, originalLanguages: [item.language], source: 'Words' }, { navigation: rowActionsRef.current.navigation }),
    hold: (held) => rowActionsRef.current.setHeld(held),
    mark100: (item) => rowActionsRef.current.markKnown(item),
    ignore: (item) => rowActionsRef.current.ignoreFrequencyWord(item),
  }), []);
  // Seen and Unsaved keep the CEFR column while any of their words' languages has levels
  const seenLevelColumn = React.useMemo(() => hasLevelColumn(seenFrequencies), [seenFrequencies]);
  const renderFrequencyItem = ({ item, index }: { item: WordFrequency; index: number }, table = false, hoverActions = false, countOnTop = false, from: TextSource = source) => {
    const key = wordKey(item.language, item.word);
    const savedWord = savedWordIndex.get(key);
    return (
      <FrequencyRow
        item={item}
        rank={index + 1}
        level={pendingKnown.has(key) ? 'Known' : topWordLevel(savedWord, isListedKnown(item.word, item.language))}
        saved={!!savedWord}
        listedKnown={!savedWord && isListedKnown(item.word, item.language)}
        highlighted={(highlight?.mode === 'seen' && highlight.key === key) || heldKey === key}
        showIpaBrackets={showIpaBrackets}
        preloadedVersion={preloadedVersion}
        table={table}
        hoverActions={hoverActions}
        countOnTop={countOnTop}
        from={from}
        actions={rowActions}
        levelColumn={seenLevelColumn}
      />
    );
  };

  const lit = (mode: TopMode, language: string, word: string) => highlight?.mode === mode && highlight.key === wordKey(language, word);
  const renderCommonItem = ({ item }: { item: CommonItem }) => {
    const key = wordKey(item.language, item.word);
    const savedWord = savedWordIndex.get(key);
    const listed = !savedWord && isListedKnown(item.word, item.language);
    return (
      <CommonRow
        item={item}
        level={pendingKnown.has(key) ? 'Known' : topWordLevel(savedWord, listed)}
        meaning={savedWord ? savedWord.contexts.find((c) => c.definition?.trim())?.definition : getPreloadedWord(item.language, item.word)?.definition}
        ipa={savedWord ? savedWord.pronunciation || undefined : getPreloadedIpa(item.language, item.word)}
        showIpaBrackets={showIpaBrackets}
        highlighted={lit('common', item.language, item.word) || heldKey === key}
        actions={rowActions}
      />
    );
  };
  const missedLevelColumn = hasLevelColumn(missedItems);
  // A Missed row: how often and when it was last answered wrong ("6 times · today"; the tab already says Missed)
  const renderMissedItem = ({ item, index }: { item: WordEntry; index: number }) => {
    const wrong = item.quiz?.wrong ?? 0;
    const when = item.quiz?.lastWrongAt ? ` · ${formatEventDay(item.quiz.lastWrongAt, Date.now()).toLowerCase()}` : '';
    return (
      <TouchableOpacity
        style={[styles.frequencyRow, lit('missed', item.language, item.word) && styles.highlightRow]}
        onPress={() => openWord({ word: item.word, originalLanguages: [item.language], source: 'Words' }, { navigation })}
      >
        <Text style={styles.frequencyRank}>{index + 1}</Text>
        {missedLevelColumn && <WordLevelPill word={item.word} language={item.language} forms={item.forms} column />}
        <View style={styles.frequencyWordColumn}>
          <View style={styles.frequencyWordLine}>
            <Text style={[styles.frequencyWord, { color: getMasteryLevelColor(item.masteryLevel) }]}>{item.word}</Text>
            {selectedLanguages.length !== 1 && <Text style={styles.frequencyIpa}>{getFlagForLanguage(item.language)}</Text>}
          </View>
          <Text style={styles.frequencySongs}>{`${wrong === 1 ? 'Once' : `${wrong} times`}${when}`}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  // The Saved list's filters are kept between draws (the search folds every word's texts, which took long
  // on a phone each time the screen drew)
  const onlyLanguageWords = React.useMemo(() => {
    // A row with its own Undo stays in the list until its wait ends; a toast's word leaves at once
    const pendingIds = new Set(rowUndoOn ? [] : pendingDeletions.map(d => d.id));
    const filteredWords = sortedWords.filter(w => !pendingIds.has(w.id));
    // Apply language filter
    return selectedLanguages.length > 0 ? filteredWords.filter((w) => selectedLanguages.includes(w.language)) : filteredWords;
  }, [sortedWords, pendingDeletions, selectedLanguages, rowUndoOn]);

  // Songs the language's words were saved from, most words first, for the song filter
  const songsWithWords = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const w of onlyLanguageWords) {
      for (const songId of new Set((w.contexts ?? []).map((c) => c.songId).filter(Boolean) as string[])) {
        counts.set(songId, (counts.get(songId) ?? 0) + 1);
      }
    }
    return songs
      .filter((song) => counts.has(song.id))
      .map((song) => ({ song, count: counts.get(song.id)! }))
      .sort((a, b) => b.count - a.count);
    // onlyLanguageWords comes from these
  }, [songs, words, selectedLanguages, pendingDeletions, source]);

  // The song filter applies before the counts and Review, to review one song's words. A song with
  // no words in the chosen languages doesn't filter.
  const songFilterId = (source === 'all' || source === 'songs') && songsWithWords.some((s) => s.song.id === selectedSongId) ? selectedSongId : null;
  const languageFilteredWords = React.useMemo(() => songFilterId
    ? onlyLanguageWords.filter((w) => (w.contexts ?? []).some((c) => c.songId === songFilterId))
    : onlyLanguageWords, [onlyLanguageWords, songFilterId]);

  // Count each level among the language's words, then apply the level filter
  const { levelCounts, trickyCount, thisWeekCount, missedCount, levelFilteredWords } = React.useMemo(() => {
    const counts: Partial<Record<MasteryLevel, number>> = {};
    for (const w of languageFilteredWords) {
      const level = w.masteryLevel || 'Seen';
      counts[level] = (counts[level] ?? 0) + 1;
    }
    const now = Date.now();
    // Saved in the last 7 days, like the sidebar's count
    const savedThisWeek = (w: WordEntry) => (w.savedAt ?? 0) > now - WEEK_MS;
    return {
      levelCounts: counts,
      trickyCount: languageFilteredWords.filter((w) => isTricky(w.quiz, now)).length,
      thisWeekCount: languageFilteredWords.filter(savedThisWeek).length,
      missedCount: languageFilteredWords.filter((w) => (w.quiz?.wrong ?? 0) > 0).length,
      levelFilteredWords: languageFilteredWords.filter(
        (w) =>
          (!selectedLevel || (w.masteryLevel || 'Seen') === selectedLevel) &&
          (!trickyOnly || isTricky(w.quiz, now)) &&
          (!thisWeekOnly || savedThisWeek(w))
      ),
    };
  }, [languageFilteredWords, selectedLevel, trickyOnly, thisWeekOnly]);

  // Apply search filter: the word, its language, IPA or any of its meanings, ignoring accents
  const searchedWords = React.useMemo(() => searchSavedWords(levelFilteredWords, listQuery), [levelFilteredWords, listQuery]);

  // A searched word that isn't saved can be looked up on Wiktionary, e.g. one seen outside any song, in
  // the language filtered on, else the one most words are saved in (Look Up can change it)
  const typedWord = plainQuery(searchQuery);
  const lookUpWord = !listsFrequencies && showSearch && typedWord && !/\s{2,}/.test(typedWord) &&
    !shownWords.some((w) => w.word.toLowerCase() === typedWord.toLowerCase() ||
      (w.forms ?? []).some((form) => form.toLowerCase() === typedWord.toLowerCase()))
    ? typedWord
    : undefined;
  const lookUpLanguage = selectedLanguages[0] ??
    Object.entries(languageCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'English';

  const toggleSearch = () => {
    if (showSearch) setSearchQuery('');
    setShowSearch((v) => !v);
  };

  const handleDelete = React.useCallback((item: WordEntry, closeSwipeable: () => void) => {
    if (!deleteTimersRef.current!.start(item.id, rowUndoOnRef.current ? ROW_UNDO_MS : TOAST_UNDO_MS)) return;
    setPendingDeletions(prev => [...prev, { id: item.id, item }]);
    closeSwipeable();
  }, []);

  const handleUndo = React.useCallback((itemId: string) => {
    deleteTimersRef.current!.cancel(itemId);
    setPendingDeletions(prev => prev.filter(d => d.id !== itemId));
    setUndoPausedId((prev) => (prev === itemId ? null : prev));
  }, []);

  const handleUndoHover = React.useCallback((itemId: string, hovered: boolean) => {
    if (hovered) deleteTimersRef.current!.pause(itemId);
    else deleteTimersRef.current!.resume(itemId);
    setUndoPausedId((prev) => (hovered ? itemId : prev === itemId ? null : prev));
  }, []);

  // Leaving the screen ends the wait: the deleted words go at once, as nothing there can bring them back
  React.useEffect(() => {
    const offBlur = navigation.addListener('blur', () => deleteTimersRef.current?.flush());
    return () => {
      offBlur();
      deleteTimersRef.current?.flush();
    };
  }, [navigation]);

  // Web: Ctrl+Z or Cmd+Z brings back the latest deleted word while it can still be undone
  React.useEffect(() => {
    if (Platform.OS !== 'web' || pendingDeletions.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (!navigation.isFocused() || !isUndoShortcut(e)) return;
      e.preventDefault();
      handleUndo(pendingDeletions[pendingDeletions.length - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingDeletions, handleUndo, navigation]);

  const searchInputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  useFindShortcut({
    isFocused: () => navigation.isFocused(),
    onFind: () => (showSearch ? searchInputRef.current?.focus() : setShowSearch(true)),
    searchOpen: showSearch,
    onClose: toggleSearch,
  });

  const searchInput = (
    <TextInput
      style={[styles.searchInput, glassOn && styles.searchInputGlass]}
      placeholder={'Search by word, meaning, note or language... ("e" for exactly e)'}
      placeholderTextColor={Colors.textMuted}
      value={searchQuery}
      onChangeText={setSearchQuery}
      autoFocus={showSearch}
      ref={searchInputRef}
    />
  );

  // The language filter: one language or all of them, picked from the flag in the title row
  const selectedLanguage = selectedLanguages.length === 1 ? selectedLanguages[0] : null;
  // Each language's CEFR level from its mastered words; the language picked shows on the flag and a card
  const cefrSelected = selectedLanguage ? cefrFor(cefrLevels, selectedLanguage) : undefined;
  const levelChips = source !== 'all' ? cefrLevels.filter((p) => availableLanguages.some((l) => languageKey(l) === languageKey(p.language))) : cefrLevels;
  const allLanguagesCount = Object.values(languageCounts).reduce((sum, n) => sum + n, 0);
  const languageMenu = (
    <Dropdown
      shortcutKey="G"
      plain
      icon={
        cefrSelected ? (
          <CefrFlagRing progress={cefrSelected} size={glassOn ? 32 : undefined} />
        ) : selectedLanguage ? (
          <Text style={styles.flagIcon}>{getFlagForLanguage(selectedLanguage)}</Text>
        ) : (
          <Ionicons name="globe-outline" size={22} color={glassOn ? GLASS_ICON : Colors.textSecondary} />
        )
      }
      accessibilityLabel={selectedLanguage ? `Language: ${selectedLanguage}` : 'Language: all'}
      buttonStyle={glassOn && (cefrSelected ? styles.flagOnGlass : styles.iconOnGlass)}
    >
      {(close) => (
        <>
          <MenuItem
            icon="globe-outline"
            label="All languages"
            count={allLanguagesCount}
            checked={!selectedLanguage}
            onPress={() => {
              setSelectedLanguages([]);
              close();
            }}
          />
          {[...availableLanguages]
            .sort((a, b) => (languageCounts[b] ?? 0) - (languageCounts[a] ?? 0))
            .map((language) => {
              // Its level beside its name (LYR-168); a language left out of the level has none
              const cefr = cefrFor(cefrLevels, language);
              return (
                <MenuItem
                  key={language}
                  icon={<Text style={styles.menuFlag}>{getFlagForLanguage(language)}</Text>}
                  label={languageLabel(language)}
                  badge={cefr ? <CefrPill level={cefr.step.label} small step /> : undefined}
                  badgeHint={cefr ? `level ${cefr.step.label}` : undefined}
                  labelIcon={isLanguageExcluded(excludedLanguages, language) ? 'eye-off-outline' : undefined}
                  labelIconHint="left out of Review and level"
                  count={languageCounts[language] ?? 0}
                  checked={selectedLanguage === language}
                  onPress={() => {
                    setSelectedLanguages([language]);
                    close();
                  }}
                />
              );
            })}
          {selectedLanguage && (
            <>
              <MenuHeader title={`${languageLabel(selectedLanguage)} review and level`} />
              <MenuSwitch
                icon="eye-off-outline"
                label="Leave out of Review and level"
                value={isLanguageExcluded(excludedLanguages, selectedLanguage)}
                onValueChange={() => toggleExcludedLanguage(selectedLanguage)}
              />
            </>
          )}
        </>
      )}
    </Dropdown>
  );

  const extraFilterLabel = [selectedLevel && LEVEL_RANGES[selectedLevel], thisWeekOnly && 'This week', trickyOnly && 'Tricky'].filter(Boolean).join(', ');
  const filtersMenu = (
    <Dropdown
      icon={selectedLevel ? <View style={[styles.levelFilterDot, { backgroundColor: getMasteryLevelColor(selectedLevel) }]} /> : trickyOnly ? 'alert-circle-outline' : thisWeekOnly ? 'calendar-outline' : 'options-outline'}
      onClear={selectedLevel ? () => setSelectedLevel(null) : undefined}
      clearLabel="Clear level filter"
      label={extraFilterLabel || 'Filters'}
      selected={!!extraFilterLabel}
      accessibilityLabel="Filters, sort and card options"
    >
      {() => (
        <>
          <MenuHeader title="Show only" />
          <MenuItem
            icon="calendar-outline"
            iconColor={Colors.primaryLight}
            label="This week"
            count={thisWeekCount}
            checked={thisWeekOnly}
            onPress={() => setThisWeekOnly(!thisWeekOnly)}
          />
          <MenuItem
            icon="alert-circle-outline"
            iconColor={Colors.warning}
            label="Tricky"
            count={trickyCount}
            checked={trickyOnly}
            onPress={() => setTrickyOnly(!trickyOnly)}
          />
          <MenuDivider />
          <MenuHeader title="Sort" />
          <MenuItem kind="radio" icon="time-outline" label="Recently saved" checked={sort === 'recent'} onPress={() => setSort('recent')} />
          <MenuItem
            kind="radio"
            icon="trending-down"
            iconColor={Colors.danger}
            label="Most missed"
            count={missedCount}
            checked={sort === 'missed'}
            onPress={() => setSort('missed')}
          />
          <MenuItem kind="radio" icon="flash-outline" label="Due first" checked={sort === 'due'} onPress={() => setSort('due')} />
          <MenuDivider />
          <MenuHeader title="Cards" />
          <MenuSwitch icon={source === 'songs' ? 'musical-notes-outline' : 'book-outline'} label={LINE_LABELS[source]} value={showLyricLines} onValueChange={setShowLyricLines} />
        </>
      )}
    </Dropdown>
  );

  const topSortMenu = (
    <Dropdown
      icon="swap-vertical-outline"
      link
      label={{ songs: TEXT_UNITS[source], sentences: source === 'books' ? 'Sentences' : 'Lines', appearances: 'Appearances', level: 'Level' }[topSort]}
      accessibilityLabel="Sort and filter top words"
    >
      {() => (
        <>
          <MenuHeader title="Sort by" />
          <MenuItem kind="radio" icon="albums-outline" label={TEXT_UNITS[source]} checked={topSort === 'songs'} onPress={() => setTopSort('songs')} />
          <MenuItem kind="radio" icon="reorder-three-outline" label={source === 'books' ? 'Different sentences' : 'Different lines'} checked={topSort === 'sentences'} onPress={() => setTopSort('sentences')} />
          <MenuItem kind="radio" icon="repeat-outline" label="Appearances" checked={topSort === 'appearances'} onPress={() => setTopSort('appearances')} />
          <MenuItem kind="radio" icon="stats-chart-outline" label="Level" checked={topSort === 'level'} onPress={() => setTopSort('level')} />
          <MenuDivider />
          <MenuHeader title="Show levels" />
          {TOP_LEVELS.map((level) => (
            <MenuItem
              key={level}
              icon="ellipse"
              iconColor={level === 'Unsaved' ? Colors.textMuted : getMasteryLevelColor(level)}
              label={level === 'Unsaved' ? 'Not saved' : level}
              count={topLevelCounts[level] ?? 0}
              checked={!hiddenTopLevels.includes(level)}
              onPress={() =>
                setHiddenTopLevels(hiddenTopLevels.includes(level) ? hiddenTopLevels.filter((l) => l !== level) : [...hiddenTopLevels, level])
              }
            />
          ))}
        </>
      )}
    </Dropdown>
  );

  const openSearchButton = (
    <IconButton
      icon={showSearch ? 'close' : 'search'}
      label={showSearch ? 'Close word search' : 'Open word search'}
      shortcutKey={showSearch ? 'Esc' : 'Find'}
      onPress={toggleSearch}
    />
  );

  const selectView = (next: 'saved' | 'top' | 'unsaved') => {
    if (next === view) return;
    setShowFrequency(next === 'top');
    setShowUnsaved(next === 'unsaved');
  };

  const viewSwitch = (
    <TabSwitch
      glass={glassOn}
      compact={glassOn}
      selected={showUnsaved ? 'unsaved' : showFrequency ? 'top' : 'saved'}
      onSelect={selectView}
      options={[
        { key: 'saved', shortcut: '1', label: 'Saved', icon: 'bookmark-outline', accessibilityLabel: 'Saved words' },
        { key: 'top', shortcut: '2', label: 'Top', icon: 'trending-up-outline', accessibilityLabel: 'Top words' },
        { key: 'unsaved', shortcut: '3', label: 'Unsaved', icon: 'add-circle-outline', accessibilityLabel: 'Unsaved words' },
      ]}
    />
  );

  const stableSearchedWords = useStableArray(searchedWords);
  const savedLevelColumn = hasLevelColumn(stableSearchedWords);
  // Each view's list, drawn again only when what it shows changes, so switching views is quick
  // inColumn: Unsaved as Top's fourth column, stacked like Seen's rows
  const frequencyList = (data: WordFrequency[], unsaved: boolean, inColumn = false) =>
    counting ? (
      underGlass(unsaved ? 'unsaved' : 'top', <ActivityIndicator size="large" color={Colors.primary} accessibilityLabel="Counting book words" style={{ marginTop: 40 }} />)
    ) : source !== 'songs' && source !== 'all' && seenFrequencies.length === 0 ? (
      underGlass(unsaved ? 'unsaved' : 'top', <EmptyState icon="stats-chart-outline" title={`No ${source} yet`} message={source === 'books' ? 'Add a book to see its most frequent words.' : 'Paste a snippet to see its most frequent words.'} />)
    ) : data.length === 0 ? (
      underGlass(unsaved ? 'unsaved' : 'top', <EmptyState
        icon={unsaved ? 'bookmark-outline' : 'stats-chart-outline'}
        title={unsaved && ipaCacheLoaded && seenFrequencies.length > 0 ? 'No unsaved words yet' : seenFrequencies.length === 0 ? (source === 'songs' ? 'No lyrics yet' : 'No texts yet') : 'No words found'}
        message={unsaved && source === 'books'
          ? 'Words from your books that you haven\'t saved show here once their IPA has been fetched.'
          : unsaved && seenFrequencies.length > 0
          ? 'Open a song in Learn: words you haven\'t saved show their IPA as they scroll into view and are kept here.'
          : seenFrequencies.length === 0
          ? (source === 'songs' ? 'Save a song with lyrics to see its most frequent words.' : 'Add a song, book or snippet to see its most frequent words.')
          : 'Try a different search or clear the active filters.'}
      />)
    ) : (
      <GlassList
        glass={glass}
        view={unsaved ? 'unsaved' : 'top'}
        ref={unsaved ? undefined : seenRef}
        onScrollToIndexFailed={unsaved ? undefined : scrollFailed(seenRef)}
        onScrollBeginDrag={unsaved ? undefined : stopJumps}
        data={data}
        keyExtractor={(item) => `${item.language}-${item.word}`}
        // Unsaved: hover buttons on web; one-line table rows on its own wide tab, stacked rows in Top's column
        renderItem={unsaved
          ? (info) => renderFrequencyItem(info, !inColumn && unsavedTable, true, inColumn)
          : (info) => renderFrequencyItem(info, false, false, topColumns)}
        contentContainerStyle={[styles.list, unsaved && !inColumn && unsavedTable && styles.table, { paddingBottom: 40 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={unsaved && !inColumn && unsavedTable ? 24 : 14}
      />
    );
  const frequencyDeps = [source, counting, seenFrequencies, heldKey, pendingKnown, isListedKnown, savedWordIndex, ipaCacheLoaded, bottomInset, showIpaBrackets, preloadedVersion, highlight, glass];
  // Scrolls a Top list to the word the pill asked for, once the list has it
  // The highlight whose word was scrolled to and is done with: once you scroll the list yourself, the
  // jumps still on their way don't pull it back to the word (LYR-152)
  const jumpDoneRef = useRef<typeof highlight>(null);
  const highlightRef = useRef(highlight);
  highlightRef.current = highlight;
  const stopJumps = React.useCallback(() => {
    jumpDoneRef.current = highlightRef.current;
  }, []);
  const seenRef = useRef<FlatList<WordFrequency>>(null);
  const commonRef = useRef<FlatList<CommonItem>>(null);
  const missedRef = useRef<FlatList<WordEntry>>(null);
  React.useEffect(() => {
    // In columns every list shows, so the jump is in the pill's own list, whichever tab was last picked
    if (!highlight || view !== 'top' || !(topColumns || highlight.mode === topMode)) return;
    const find = <T extends { word: string; language: string }>(data: T[]) => data.findIndex((w) => wordKey(w.language, w.word) === highlight.key);
    const mode = highlight.mode;
    const [ref, index] =
      mode === 'common' ? [commonRef, find(commonShown)] : mode === 'missed' ? [missedRef, find(missedItems)] : [seenRef, find(topFrequencies)];
    if (index < 0 || jumpDoneRef.current === highlight) return;
    // Again as the rows on the way are measured, since a first jump lands by their average height
    const timers = [50, 400, 1000].map((ms) => setTimeout(() => {
      if (jumpDoneRef.current === highlight) return;
      (ref.current as FlatList<unknown> | null)?.scrollToIndex({ index, viewPosition: 0.3, animated: false });
      // After the last one the word is in place: rows loaded above it later don't jump back to it
      if (ms === 1000) jumpDoneRef.current = highlight;
    }, ms));
    return () => timers.forEach(clearTimeout);
  }, [highlight, view, topMode, topColumns, commonShown, missedItems, topFrequencies]);
  // Rows not drawn yet have no place to scroll to: jump near it, then try again
  const scrollFailed = (ref: React.RefObject<FlatList<any> | null>) => (info: { index: number; averageItemLength: number }) => {
    if (jumpDoneRef.current && jumpDoneRef.current === highlightRef.current) return;
    ref.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
    setTimeout(() => {
      if (jumpDoneRef.current && jumpDoneRef.current === highlightRef.current) return;
      ref.current?.scrollToIndex({ index: info.index, viewPosition: 0.3, animated: false });
    }, 100);
  };
  // renderFrequencyItem draws from these
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const topList = React.useMemo(() => frequencyList(topFrequencies, false), [topFrequencies, topColumns, ...frequencyDeps]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const unsavedList = React.useMemo(() => frequencyList(unsavedFrequencies, true), [unsavedFrequencies, unsavedTable, ...frequencyDeps]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const unsavedColumnList = React.useMemo(() => columnCount === 4 ? frequencyList(unsavedFrequencies, true, true) : null, [unsavedFrequencies, columnCount, ...frequencyDeps]);
  // Only once you scroll yourself: the list opens at its top edge before the jump to the pill's word
  const loadCommonAbove = React.useCallback(() => {
    if (highlightRef.current && jumpDoneRef.current !== highlightRef.current) return;
    setCommonMoreAbove((n) => n + COMMON_ROWS_MORE);
  }, []);
  const commonList = React.useMemo(() => commonItems.length === 0 ? (
    underGlass('top', <EmptyState
      icon="stats-chart-outline"
      title={commonLang ? 'No words found' : 'Pick a language'}
      message={commonLang
        ? 'Try a different search or clear the active filters.'
        : 'Common lists one language\'s most frequent words: French, German, Italian, Spanish, Portuguese or Russian. Pick one in the language menu.'}
    />)
  ) : (
    <GlassList
      glass={glass}
      view="top"
      // Drawn anew for each word the pill opens, so its first draw holds that word
      key={commonAnchor?.key ?? 'top'}
      ref={commonRef}
      onScrollToIndexFailed={scrollFailed(commonRef)}
      onScrollBeginDrag={stopJumps}
      data={commonShown}
      keyExtractor={(item) => String(item.rank)}
      renderItem={renderCommonItem}
      contentContainerStyle={[styles.list, { paddingBottom: 40 + bottomInset }]}
      showsVerticalScrollIndicator={false}
      // From the pill: its word is drawn in the first draw, so the jump to it lands at once
      initialNumToRender={commonStart ? COMMON_ROWS_ABOVE + 15 : 14}
      // Rows above the pill's word load when you scroll up near them, keeping what's on screen in place
      onStartReached={commonStart ? loadCommonAbove : undefined}
      maintainVisibleContentPosition={commonStart ? { minIndexForVisible: 0 } : undefined}
    />
  // renderCommonItem draws from frequencyDeps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [commonShown, commonStart, commonAnchor?.key, commonItems.length, commonLang, ...frequencyDeps]);
  const missedList = React.useMemo(() => missedItems.length === 0 ? (
    underGlass('top-missed', <EmptyState
      icon="close-circle-outline"
      title="No missed words"
      message="Words you answer wrong in Review show here, most missed first."
    />)
  ) : (
    <GlassList
      glass={glass}
      view="top-missed"
      ref={missedRef}
      onScrollToIndexFailed={scrollFailed(missedRef)}
      onScrollBeginDrag={stopJumps}
      data={missedItems}
      keyExtractor={(item) => item.id}
      renderItem={renderMissedItem}
      contentContainerStyle={[styles.list, { paddingBottom: 40 + bottomInset }]}
      showsVerticalScrollIndicator={false}
      initialNumToRender={14}
    />
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [missedItems, selectedLanguages.length, ...frequencyDeps]);
  const rowUndos = React.useMemo(() => {
    const map = new Map<string, RowUndo>();
    if (!rowUndoOn) return map;
    for (const d of pendingDeletions) {
      map.set(d.id, { durationMs: ROW_UNDO_MS, folding: foldingIds.has(d.id), foldMs: ROW_FOLD_MS, paused: undoPausedId === d.id, onUndo: handleUndo, onHover: handleUndoHover });
    }
    return map;
  }, [rowUndoOn, pendingDeletions, undoPausedId, foldingIds, handleUndo, handleUndoHover]);
  const oneLanguage = selectedLanguages.length === 1;
  const dock = useRef<Dock>({ y: 0, mark: 0, stats: 0, content: 0, list: 0, show: () => {} }).current;
  // A song or book opened elsewhere sets its language here: Saved then starts anew from the top. Keeping its place, it drew
  // all 80 or so words it had drawn before once more, behind the song just opened (LYR-522)
  const savedFor = useRef({ languages: selectedLanguages, key: 0 });
  if (savedFor.current.languages !== selectedLanguages) {
    const anew = savedFor.current.languages.join() !== selectedLanguages.join() && !navigation.isFocused();
    savedFor.current = { languages: selectedLanguages, key: savedFor.current.key + (anew ? 1 : 0) };
  }
  const savedKey = savedFor.current.key;
  React.useLayoutEffect(() => {
    dock.y = 0;
    updateDock(dock);
  }, [dock, savedKey]);
  const noMatches = (
      <EmptyState
        icon="search-outline"
        title="No words found"
        message="Try a different search or clear the active filters."
        actionLabel="Clear filters"
        onAction={() => {
          setSearchQuery('');
          setSelectedLanguages([]);
          setSelectedLevel(null);
          setTrickyOnly(false);
          setThisWeekOnly(false);
          setSelectedSongId(null);
        }}
      />
  );
  const savedList = React.useMemo(() => sourceWords.length === 0 && (source === 'books' || source === 'snippets' || words.length === 0) ? (
    source === 'books' || source === 'snippets' ? (
      underGlass('saved', <EmptyState
        icon="book-outline"
        title={`No words from ${source} yet`}
        message={source === 'books' ? 'Words you save while reading a book show here.' : 'Words you save while reading a snippet show here.'}
        actionLabel={source === 'books' ? 'Open Books' : 'Open Snippets'}
        onAction={() => navigation.navigate(source === 'books' ? 'Books' : 'Snippets')}
      />)
    ) : (
      underGlass('saved', <EmptyState
        icon="book-outline"
        title="Build your word bank"
        message="Tap a word in Learn to save its pronunciation and meaning."
        actionLabel="Open Learn"
        onAction={() => navigation.navigate('Learn')}
      />)
    )
  ) : sourceWords.length === 0 ? underGlass('saved', noMatches) : (
    <GlassList
      glass={glass}
      view="saved"
      key={savedKey}
      data={stableSearchedWords}
      keyExtractor={(item) => item.id}
      extraData={[selecting ? selectedIds : showLyricLines, rowUndos, oneLanguage]}
      // The level bar, card and filter row scroll away; DockedTools brings the row back on the way up
      ListHeaderComponent={<SavedHeader dock={dock} />}
      onScroll={(e) => {
        dock.y = e.nativeEvent.contentOffset.y;
        updateDock(dock);
      }}
      scrollEventThrottle={16}
      onContentSizeChange={(_, height) => {
        dock.content = height;
        updateDock(dock);
      }}
      onLayout={(e) => {
        const { height } = e.nativeEvent.layout;
        if (height > 0) dock.list = height;
        updateDock(dock);
      }}
      ListFooterComponent={stableSearchedWords.length === 0 ? noMatches : null}
      renderItem={({ item, index }) => {
        // A table's box is drawn row by row, so it starts under the docked row rather than around the whole list
        const boxed = (row: React.ReactElement) => savedAsTable
          ? <View style={[styles.tableBox, index === 0 && tableSkills !== 'columns' && styles.tableBoxFirst, index === stableSearchedWords.length - 1 && styles.tableBoxLast]}>{row}</View>
          : row;
        const card = (
          <WordCard
            item={item}
            tableRow={savedAsTable}
            tableSkills={tableSkills}
            levelColumn={savedLevelColumn}
            cardSkills={cardSkills}
            searchQuery={listQuery}
            showDelete={!selecting}
            showClose={false}
            onDelete={handleDelete}
            source="Words"
            showLyricLine={showLyricLines}
            hideFlag={oneLanguage}
            rowUndo={rowUndos.get(item.id)}
          />
        );
        if (!selecting) return boxed(card);
        const checked = selectedIds.has(item.id);
        // The card under a cover that takes the taps, to select it instead of opening it
        return boxed(
          <View style={styles.selectable}>
            {card}
            <TouchableOpacity
              style={[styles.selectCover, savedAsTable && styles.selectCoverRow, checked && styles.selectCoverChecked]}
              onPress={() =>
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(item.id)) next.delete(item.id);
                  else next.add(item.id);
                  return next;
                })
              }
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={`Select ${item.word}`}
            >
              {savedAsTable ? (
                // Covers the row's next quiz time, so the two don't overlap
                <View style={[styles.selectIconRow, checked && styles.selectIconRowChecked]}>
                  <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={checked ? Colors.primary : Colors.textMuted} />
                </View>
              ) : (
                <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={checked ? Colors.primary : Colors.textMuted} />
              )}
            </TouchableOpacity>
          </View>
        );
      }}
      contentContainerStyle={[styles.list, barSpace > 0 && { paddingBottom: 40 + barSpace }]}
      showsVerticalScrollIndicator={false}
    />
    // The empty state's buttons only set state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [savedKey, stableSearchedWords, words.length === 0, source, sourceWords.length === 0, oneLanguage, isWide, savedAsTable, tableSkills, cardSkills, listQuery, selecting, selectedIds, showLyricLines, handleDelete, rowUndos, barSpace, glass]);

  const savedStats = sourceWords.length > 0 && (
    <>
        <LevelBar levelCounts={levelCounts} selectedLevel={selectedLevel} onLevelChange={setSelectedLevel} />
        {cefrSelected ? (
          <CefrCard progress={cefrSelected} onOpen={() => setCefrSheet(cefrSelected)} />
        ) : (
          !selectedLanguage && levelChips.length > 0 && (
            <View
              style={[styles.cefrChips, !cefrExpanded && cefrWraps && { maxHeight: cefrRowH, overflow: 'hidden', paddingRight: 38 }]}
            >
              {levelChips.map((p, i) => (
                <TouchableOpacity
                  key={p.language}
                  style={styles.cefrChip}
                  onLayout={(e) => {
                    const { y, height } = e.nativeEvent.layout;
                    if (i === 0) setCefrRowH(height);
                    else if (y > 1) setCefrWraps(true);
                  }}
                  onPress={() => setCefrSheet(p)}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.language} vocabulary level ${p.step.label}`}
                >
                  <Text style={styles.menuFlag}>{getFlagForLanguage(p.language)}</Text>
                  <CefrPill level={p.step.label} small step />
                </TouchableOpacity>
              ))}
              {cefrWraps && cefrExpanded && (
                <TouchableOpacity
                  style={[styles.cefrChip, styles.cefrToggle]}
                  onPress={() => setCefrExpanded(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Show fewer languages"
                >
                  <Ionicons name="chevron-up" size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              )}
              {cefrWraps && !cefrExpanded && (
                <TouchableOpacity
                  style={[styles.cefrChip, styles.cefrToggle, { position: 'absolute', right: 0, top: 0, height: cefrRowH || undefined }]}
                  onPress={() => setCefrExpanded(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Show all languages"
                >
                  <Ionicons name="chevron-down" size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
          )
        )}
    </>
  );
  // On phones, Top's Common | Seen | Missed takes the source switch into its row, where both fit (LYR-514)
  const sourceBesideModes = !isWide && view === 'top' && !topColumns;
  const sourceSwitch = (
    <SourceSwitch
      compact={sourceBesideModes}
      current={source}
      onSelect={(next) => {
        setSelecting(false);
        setSelectedIds(new Set());
        setSource(next);
      }}
    />
  );
  const savedTools = (
    <View style={styles.savedTools}>
      {sourceWords.length > 0 && (
        <View style={styles.filterRow}>
          {!isWide && sourceSwitch}
          {(source === 'all' || source === 'songs') && <SongFilter songs={songsWithWords} selectedSongId={songFilterId} onChange={setSelectedSongId} />}
          {filtersMenu}
          <IconButton
            icon="checkbox-outline"
            label="Select words to edit together"
            selected={selecting}
            onPress={() => {
              setSelecting(!selecting);
              setSelectedIds(new Set());
            }}
            style={[styles.selectButton, selecting && styles.selectButtonOn]}
          />
        </View>
      )}
      {selecting && (
        <BulkEditBar
          count={selectedIds.size}
          allSelected={searchedWords.length > 0 && searchedWords.every((w) => selectedIds.has(w.id))}
          onToggleAll={() =>
            setSelectedIds(searchedWords.every((w) => selectedIds.has(w.id)) ? new Set() : new Set(searchedWords.map((w) => w.id)))
          }
          onDelete={() => {
            void deleteWords([...selectedIds]);
            setSelectedIds(new Set());
          }}
          onDone={() => {
            setSelecting(false);
            setSelectedIds(new Set());
          }}
        />
      )}
      {tableSkills === 'columns' && stableSearchedWords.length > 0 && <WordsTableHead showLyricLine={showLyricLines} levelColumn={savedLevelColumn} />}
    </View>
  );

  return (
    <ScreenWrapper>
      <View style={styles.splitRow}>
      <View style={styles.splitMain}>
      <CefrSheet progress={cefrSheet} onClose={() => setCefrSheet(null)} />
      {glass && glassOn ? (
        <GlassBar glass={glass} side={0}>
          {/* The glass is behind the flag, which it would cut the level badge off */}
          <View style={styles.glassFlag}><GlassPill style={StyleSheet.absoluteFill}>{null}</GlassPill>{languageMenu}</View>
          {showSearch ? searchInput : <GlassPill>{viewSwitch}</GlassPill>}
          <GlassActions actions={[{ key: 'search', icon: showSearch ? 'close' : 'search-outline', label: showSearch ? 'Close word search' : 'Open word search', onPress: toggleSearch }]} />
        </GlassBar>
      ) : (
      <View style={[styles.titleRow, isWide && styles.titleRowWrap]}>
        {/* Same-width slots on both sides, so the view switch sits at the screen's center, over the Top sub-tabs */}
        <View style={[styles.titleSide, isWide && styles.titleSideWithSource, isWide && showSearch && styles.titleSideBesideSearch]}>
          {languageMenu}
          {isWide && sourceSwitch}
        </View>
        {showSearch ? (isWide ? <View style={styles.searchBesideSource}>{searchInput}{openSearchButton}</View> : searchInput) : <Animated.View style={[styles.titleCenter, isWide && styles.titleCenterFit, lookupSlide.pushedStyle(panelWidth / 2)]}>{viewSwitch}</Animated.View>}
        {isWide && backToReviewShown && !showSearch && <BackToReviewStrip inline />}
        {/* Beside the switch, the close button travels with the search box, so the two never split over rows */}
        {!(isWide && showSearch) && <Animated.View style={[styles.titleSide, isWide && styles.titleSideEnd, { alignItems: 'flex-end' }, lookupSlide.pushedStyle(panelWidth)]}>{openSearchButton}</Animated.View>}
      </View>
      )}

      <GlassRows glass={glass} first bleed={SCREEN_PADDING}>
      {glassOn && <GlassGap />}
      {/* On phones it sits in Saved's Filters row; where that isn't there, on its own row */}
      {!isWide && !sourceBesideModes && (view !== 'saved' || sourceWords.length === 0) && <View style={styles.sourceRow}>{sourceSwitch}</View>}

      {lookUpWord && (
        <TouchableOpacity
          style={styles.lookUpRow}
          onPress={() => openWord({ word: lookUpWord, originalLanguages: [lookUpLanguage], source: 'Words' }, { navigation })}
          accessibilityRole="button"
          accessibilityLabel={`Look up ${lookUpWord} on Wiktionary`}
        >
          <Ionicons name="book-outline" size={18} color={Colors.primaryLight} />
          <Text style={styles.lookUpText} numberOfLines={1}>
            Look up “{lookUpWord}”
          </Text>
          <Text style={styles.lookUpLanguage}>{lookUpLanguage}</Text>
          <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
        </TouchableOpacity>
      )}

      {listsFrequencies ? (
        <>
        {/* Sub-tabs only when one list shows at a time; in columns each list has its own header */}
        {showFrequency && !topColumns && (
          <View style={styles.topModes}>
            {sourceBesideModes && sourceSwitch}
            <TabSwitch
              compact={sourceBesideModes}
              selected={topMode}
              onSelect={setTopMode}
              options={TOP_MODES.map((key) => {
                const off = key === 'common' && !commonLang;
                return { key, label: TOP_MODE_LABELS[key], disabled: off, accessibilityLabel: off ? 'Most common, pick a language first' : `Most ${key}` };
              })}
            />
          </View>
        )}
        {/* One slim line: a Not saved only checkbox on the left, the sort (Seen) on the right */}
        {/* In columns, Not saved only filters Common and Seen (Missed only has saved words) and the sort sits on Seen */}
        {showFrequency && (topColumns || topMode !== 'missed') && <View style={styles.topFilters}>
          <TouchableOpacity
            style={styles.unsavedToggle}
            onPress={() => setHideSavedInTop(!hideSavedInTop)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: hideSavedInTop }}
            accessibilityLabel="Only words not saved yet"
          >
            <View style={[styles.unsavedBox, hideSavedInTop && styles.unsavedBoxOn]}>
              {hideSavedInTop && <Ionicons name="checkmark" size={12} color={Colors.white} />}
            </View>
            <Text style={[styles.unsavedText, hideSavedInTop && { color: Colors.primaryLight }]} numberOfLines={1}>
              {topColumns || topMode === 'common' || !unsavedFrequencyCount ? 'Not saved only' : `Not saved only · ${unsavedFrequencyCount.toLocaleString('en-US')}`}
            </Text>
          </TouchableOpacity>
          {/* In columns the sort (it ranks Seen) sits right beside Not saved only, on the one line above the columns */}
          {topColumns ? <View style={styles.topFiltersSort}><Text style={styles.topFiltersHint}>Seen by</Text>{topSortMenu}</View> : topMode === 'seen' && topSortMenu}
        </View>}
        </>
      ) : null}
      </GlassRows>
      <GlassPlace glass={glass} />
      {openedViews.has('saved') && <GlassPane glass={glass} view="saved" style={[styles.viewPane, styles.savedPane, (view !== 'saved' || !viewDrawn) && styles.hiddenPane]}><SavedHeaderContext.Provider value={{ stats: savedStats, tools: savedTools }}>{savedList}{sourceWords.length > 0 && <DockedTools dock={dock} glass={glass} />}</SavedHeaderContext.Provider></GlassPane>}
      {openedViews.has('top') && <GlassPane glass={glass} view={topPane} style={[styles.viewPane, (view !== 'top' || !viewDrawn) && styles.hiddenPane]}>{/* Keyed so each list keeps its own scroll, not the last one's */}
        {topColumns ? (
          <View style={styles.topColumns}>
            {topColumnKeys.map((mode, i) => {
              const count = mode === 'common' ? commonItems.length : mode === 'missed' ? missedItems.length : mode === 'unsaved' ? unsavedFrequencies.length : topFrequencies.length;
              return (
                <React.Fragment key={mode}>
                {i > 0 && (
                  <TopColumnDivider
                    onStart={() => {
                      dragStartShares.current = topShares;
                    }}
                    onMove={(dx) => {
                      liveTopShares.current = resizeTopColumns(dragStartShares.current, i - 1, dx, listWidth);
                      setDragShares(liveTopShares.current);
                    }}
                    onEnd={() => {
                      if (liveTopShares.current) setSavedTopShares(liveTopShares.current);
                      liveTopShares.current = null;
                      setDragShares(null);
                    }}
                  />
                )}
                <View style={[styles.topColumn, { flex: topShares[i] }]}>
                  <View style={styles.topColumnHeader}>
                    <Text style={styles.topColumnTitle} numberOfLines={1}>{TOP_COLUMN_LABELS[mode]}</Text>
                    {count > 0 && <Text style={styles.topColumnCount}>{count.toLocaleString('en-US')}</Text>}
                  </View>
                  {mode === 'common' ? commonList : mode === 'missed' ? missedList : mode === 'unsaved' ? unsavedColumnList : topList}
                </View>
                </React.Fragment>
              );
            })}
          </View>
        ) : (
          <React.Fragment key={topMode}>{topMode === 'common' ? commonList : topMode === 'missed' ? missedList : topList}</React.Fragment>
        )}</GlassPane>}
      {openedViews.has('unsaved') && <GlassPane glass={glass} view="unsaved" style={[styles.viewPane, (view !== 'unsaved' || !viewDrawn) && styles.hiddenPane]}>{unsavedList}</GlassPane>}
      {!viewDrawn && (
        <View style={[styles.viewPane, styles.viewLoading]} accessibilityLabel="Loading">
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      )}
      <WordActionSheet
        word={held?.item.word ?? null}
        color={held?.color}
        meta={held?.meta}
        known={!!held?.known}
        ignored={!!held && isIgnored(held.item.word, held.item.language)}
        onClose={() => setHeld(null)}
        onMark100={() => held && markKnown(held.item)}
        onToggleIgnored={() => {
          if (!held) return;
          if (isIgnored(held.item.word, held.item.language)) void toggleIgnoredWord(held.item.word, held.item.language);
          else ignoreFrequencyWord(held.item);
        }}
      />
      {!isWide && <BackToReviewStrip />}
      <View style={[styles.toastStack, { bottom: (backToReviewShown && !isWide ? BACK_TO_REVIEW_STRIP_SPACE + 8 : 50) + barSpace }]} pointerEvents="box-none">
        {justIgnored.map((item) => (
          <Toast
            key={`ignored-${item.language}-${item.word}`}
            message={
              <>
                Ignored
                <Text style={{ fontWeight: 'bold' }}> {item.word}</Text>
              </>
            }
            onUndo={() => undoIgnore(item)}
          />
        ))}
        {justKnown.map((entry) => (
          <Toast
            key={`known-${entry.item.language}-${entry.item.word}`}
            message={
              <>
                Marked
                <Text style={{ fontWeight: 'bold' }}> {entry.item.word}</Text> 100%
              </>
            }
            onUndo={() => void undoKnown(entry)}
          />
        ))}
        {!rowUndoOn && pendingDeletions.map((d) => (
          <Toast
            key={d.id}
            message={
              <>
                Unsaved
                <Text style={{ fontWeight: 'bold' }}> {d.item.word}</Text>
              </>
            }
            onUndo={() => handleUndo(d.id)}
          />
        ))}
      </View>
      </View>
      <SidePanelView slide={lookupSlide} style={[styles.lookupPanel, { width: panelWidth }]}>
        <WordLookupScreen embedded />
      </SidePanelView>
      </View>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  splitRow: { flex: 1, flexDirection: 'row' },
  splitMain: { flex: 1, minWidth: 0 },
  // Full-bleed to the right edge, past the screen's padding, like Learn's right panel
  lookupPanel: { marginLeft: 16, marginRight: -16, borderLeftWidth: 1, borderLeftColor: Colors.border },
  viewPane: {
    flex: 1,
  },
  hiddenPane: {
    display: 'none',
  },
  viewLoading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookUpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
  },
  lookUpText: {
    flex: 1,
    fontSize: 15,
    color: Colors.primaryLight,
    fontWeight: '600',
  },
  lookUpLanguage: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  savedPane: { overflow: 'hidden' },
  // Opaque, so the words pass under the docked copy
  savedTools: { backgroundColor: Colors.background },
  dockedGround: { position: 'absolute', left: 0, right: 0, backgroundColor: Colors.background },
  dockedTools: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  levelFilterDot: { width: 8, height: 8, borderRadius: 4 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  selectButton: { ...ui.iconRound, borderWidth: 1, borderColor: 'transparent' },
  selectButtonOn: ui.tileOn,
  flagIcon: {
    fontSize: 22,
  },
  menuFlag: {
    fontSize: 16,
  },
  cefrChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginHorizontal: 4,
    marginBottom: 10,
  },
  cefrToggle: {
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  cefrChip: { ...ui.chip, gap: 4, paddingHorizontal: 8 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  titleCenter: {
    flex: 1,
    alignItems: 'center',
  },
  // Narrow enough that the switch fits between them on a 360-wide phone; the flag ring may spill into the gap
  titleSide: { width: 40, alignItems: 'flex-start', overflow: 'visible' },
  // With the source switch: both sides grow alike so the view switch stays centered while there's
  // room, and the row wraps rather than overlap when there isn't
  titleRowWrap: { flexWrap: 'wrap' },
  sourceRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 10 },
  titleSideWithSource: { width: 'auto', flexGrow: 1, flexBasis: 0, minWidth: 236, flexDirection: 'row', alignItems: 'center', gap: 14 },
  titleSideEnd: { width: 'auto', flexGrow: 1, flexBasis: 0, minWidth: 40 },
  titleCenterFit: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  // While searching, the sides take only their own width, so the box never covers the Songs | Books switch;
  // it takes a row of its own when less than this is left (LYR-422)
  titleSideBesideSearch: { flexGrow: 0, flexBasis: 'auto', minWidth: 0 },
  searchBesideSource: { flexGrow: 1, flexShrink: 1, flexBasis: 240, flexDirection: 'row', alignItems: 'center', gap: 6 },
  glassFlag: { width: GLASS_BAR_HEIGHT, height: GLASS_BAR_HEIGHT },
  // The ring in the middle of the round glass, its badge past the edge
  flagOnGlass: { width: GLASS_BAR_HEIGHT + 4, height: GLASS_BAR_HEIGHT, paddingHorizontal: 0, paddingLeft: 4, paddingTop: 4, alignItems: 'flex-start' },
  iconOnGlass: { width: GLASS_BAR_HEIGHT, height: GLASS_BAR_HEIGHT, paddingHorizontal: 0, justifyContent: 'center' },
  searchInputGlass: { height: GLASS_BAR_HEIGHT, paddingVertical: 0, borderRadius: GLASS_BAR_HEIGHT / 2 },
  searchInput: {
    flex: 1,
    // Without it the input keeps its default width on web and pushes the buttons beside it off screen
    minWidth: 0,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: Colors.text,
    fontSize: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  list: {
    paddingBottom: 40,
  },
  table: {
    alignSelf: 'stretch',
    paddingBottom: 0,
    marginBottom: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  tableBox: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  tableBoxFirst: { borderTopWidth: 1, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  tableBoxLast: { borderBottomWidth: 1, borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  selectable: {
    position: 'relative',
  },
  selectCoverRow: {
    // A row is short, so its checkmark sits at its middle, over the next quiz time
    justifyContent: 'center',
    padding: 0,
    borderRadius: 0,
  },
  selectIconRow: {
    alignSelf: 'flex-end',
    flex: 1,
    width: 96,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 12,
    backgroundColor: Colors.surface,
  },
  selectIconRowChecked: {
    // The surface under the checked cover's tint
    backgroundColor: '#24223F',
  },
  selectCover: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selectCoverChecked: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(108,92,231,0.12)',
  },
  toastStack: {
    position: 'absolute',
    bottom: 50,
    left: 20,
    right: 20,
    gap: 8,
    zIndex: 1000,
  },
  frequencyStats: {
    alignItems: 'flex-end',
  },
  // Top on a wide screen: Common, Seen and Missed side by side, equal widths, a line between them
  topColumns: { flex: 1, flexDirection: 'row', minHeight: 0 },
  topColumn: { flex: 1, minWidth: 0 },
  topColumnDivider: { width: 1, backgroundColor: Colors.border, zIndex: 2 },
  // A 12px grab area centered on the 1px line
  topColumnGrip: {
    position: 'absolute', top: 0, bottom: 0, left: -6, width: 13,
    ...({ cursor: 'col-resize', touchAction: 'none', userSelect: 'none' } as object),
  },
  topColumnHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: Colors.border },
  topColumnTitle: { fontSize: 14, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  topColumnCount: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  // Unsaved on a wide screen: one line per word, in a bordered table like Saved's
  frequencyTableRow: { paddingVertical: 9, paddingHorizontal: 14 },
  tableCell: { flexDirection: 'row', alignItems: 'baseline', gap: 8, minWidth: 0, overflow: 'hidden' },
  tableWordCell: { width: 260 },
  tableSongsCell: { width: 130 },
  // Mark 100% and Ignore over the row's left end while the mouse is on an Unsaved row (web)
  hoverActions: { width: ROW_ACTIONS_SLOT_WIDTH, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  hoverActionsHidden: { opacity: 0 },
  frequencySongsLine: { flexDirection: 'row', alignItems: 'center' },
  frequencyTopLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topFiltersSort: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 12, marginRight: 'auto' },
  topFiltersHint: { fontSize: 12, color: Colors.textMuted },
  hoverAction: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  hoverActionOn: { backgroundColor: Colors.surfaceLight },
  topModes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginHorizontal: -4, paddingBottom: 8 },
  // Sub-tabs: the Saved | Top | Unsaved track, smaller, with a soft tinted pick
  unsavedToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 28, flexShrink: 1, minWidth: 0 },
  unsavedBox: { width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: Colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  unsavedBoxOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  unsavedText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, flexShrink: 1 },
  highlightRow: { backgroundColor: Colors.primary + '22', borderRadius: 10 },
  topFilters: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
    marginBottom: 4,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
  },
  frequencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  frequencyRank: {
    minWidth: 28,
    fontSize: 13,
    color: Colors.textMuted,
  },
  frequencyWord: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.text,
  },
  frequencyWordColumn: {
    flex: 1,
    gap: 2,
  },
  frequencyWordLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 8,
  },
  frequencyMeaning: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  // A Common row: the word, its IPA and then its meaning (LYR-551, LYR-567). The meaning goes under only
  // when a long word in a narrow column leaves it too little room; neither is ever cut
  commonColumns: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 2 },
  commonWordSide: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, maxWidth: '100%' },
  commonMeaning: { flex: 1, minWidth: 100, fontSize: 13, color: Colors.textSecondary },
  frequencyIpa: {
    flexShrink: 1,
    fontSize: 13,
    color: Colors.textMuted,
  },
  frequencySongs: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  frequencyCount: {
    minWidth: 40,
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primaryLight,
  },
});
