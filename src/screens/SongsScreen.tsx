import { usePerfRender } from '../utils/perfLog';
import { useFloatingBarSpace } from '../navigation/floatingTabBar';
import React, { useState, useEffect, useMemo, useDeferredValue, useReducer, useRef } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  Platform,
  type ViewToken,
} from 'react-native';
import { Text } from '../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { phraseStartsOf } from '../utils/cjkWords';
import { Colors, ui } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { CoverArt, MasteryLevel, Song, RootTabParamList, WordEntry } from '../types';
import ScreenWrapper from '../components/ScreenWrapper';
import HidingList from '../components/HidingList';
import LibraryBody, { LibraryRows } from '../components/LibraryBody';
import LibraryHeader from '../components/LibraryHeader';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { useHidingRows } from '../hooks/useHidingRows';
import { useLibrarySeeThrough } from '../navigation/librarySlide';
import { openSongCard } from '../navigation/openText';
import { useLibrary } from '../store/useLibrary';
import { useIsWide } from '../hooks/useLayout';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import IconButton from '../components/IconButton';
import { useBackToQuit } from '../hooks/useBackToQuit';
import { getFaviconUrl } from '../utils/getFaviconUrl';
import HighlightedText from '../components/HighlightedText';
import LanguageTabButtons from '../components/LanguageTabButtons';
import { findLyricMatch, matchesSearch } from '../utils/search';
import { usePersistedState } from '../hooks/usePersistedState';
import { useKnownWords, useWordProgress, type WordProgress } from '../hooks/useWordProgress';
import SongLevelBar from '../components/SongLevelBar';
import ActionSheet, { SheetAction } from '../components/ActionSheet';
import SongCoverArt, { COVER_SIZE, CoverSourceLink } from '../components/SongCoverArt';
import SongCoverSheet from '../components/SongCoverSheet';
import { useSongCovers } from '../store/useSongCovers';
import { coverKeyOf, shownCover } from '../utils/songCover';
import ProgressRing from '../components/ProgressRing';
import SpotifyNowPlaying from '../components/SpotifyNowPlaying';
import { withoutPlaying } from '../utils/nowPlayingList';
import SpotifyPlaylists from '../components/SpotifyPlaylists';
import { buildReviewItems, canReview, dueWords } from '../utils/reviewQuiz';
import { isQuizSongLocked } from '../utils/quizSongLock';
import { MUSIC_SOURCES, musicReady } from '../utils/musicSources';
import { useQuizLockedSongWhileShown } from '../hooks/useQuizLockedSongWhileShown';
import { resumeReview } from '../navigation/reviewResume';
import { resumeHostedReview, startReview } from '../navigation/reviewHost';
import { lyricsToLearn } from '../utils/ignoredLines';
import { countKnownWords } from '../utils/wordFrequency';
import { makeKnownListChecker } from '../utils/knownList';
import { canFillGaps, countGaps, gapWord, songWordIndex } from '../utils/lyricGaps';
import { useStoreWhileShown, useWordsLater } from '../hooks/useStoreWhileShown';
import { changedEntries, SongWordCache } from '../utils/songWordCache';
import { comparePlain, songsToCount, type PlainSongSort } from '../utils/songCounting';
import { SongRating } from '../features/cefrlex';

/** Songs counted at a time before the screen gets to draw */
const STATS_CHUNK = 4;
/** Songs below the ones on screen that are counted too, so their cards are whole once scrolled to */
const COUNT_AHEAD = 10;
/** Songs counted before the screen's first frame when it's opened: about the cards that fill it */
const FIRST_COUNTED = 10;
const SORT_MODES = ['lastOpened', 'openCount', 'progress', 'nextToLearn', 'aZ', 'zA'] as const;
type SortMode = (typeof SORT_MODES)[number];
type LevelCounts = Partial<Record<MasteryLevel, number>>;
const sameCounts = (a: LevelCounts, b: LevelCounts) =>
  Object.keys(a).length === Object.keys(b).length && (Object.keys(a) as MasteryLevel[]).every((level) => a[level] === b[level]);
const newWordsLabel = (count: number) => (count === 0 ? 'Every word known' : `${count} new ${count === 1 ? 'word' : 'words'} to go`);
const isSortMode = (value: unknown): value is SortMode => SORT_MODES.includes(value as SortMode);

/** The saved words index for a song's languages, built once per set of languages instead of per song */
function makeWordIndexFor(words: WordEntry[]) {
  const indexes = new Map<string, Map<string, WordEntry>>();
  const starts = new Map<Map<string, WordEntry>, Set<string>>();
  return Object.assign(
    (languages: string[] | undefined) => {
      const key = (languages ?? []).join('\u0000');
      let index = indexes.get(key);
      if (!index) indexes.set(key, (index = songWordIndex(words, languages)));
      return index;
    },
    {
      // The first words of the index's phrases, to look for phrases only from them
      phraseStarts: (index: Map<string, WordEntry>) => {
        let set = starts.get(index);
        if (!set) starts.set(index, (set = phraseStartsOf(index.keys())));
        return set;
      },
    }
  );
}

/**
 * A SongWordCache that follows a list of saved words: when the list changes, it forgets just the songs
 * with a changed word. A new object each time, so memos that read it count again. With languageOf, it
 * starts over when a language with few saved words changes, since gaps need a few words to pick from.
 */
function useSongWordCache<V>(words: WordEntry[], languageOf?: (word: WordEntry) => string): SongWordCache<V> {
  const kept = useRef<{ words: WordEntry[]; cache: SongWordCache<V> } | null>(null);
  if (kept.current?.words !== words) {
    const before = kept.current;
    const cache = before ? before.cache.copy() : new SongWordCache<V>();
    if (before) {
      const changed = changedEntries(before.words, words);
      if (languageOf && fewWordsChanged(before.words, words, languageOf)) cache.clear();
      else cache.forget(changed);
    }
    kept.current = { words, cache };
  }
  return kept.current.cache;
}

/** Whether a language with only a few saved words (too few for gaps) gained or lost one */
function fewWordsChanged(before: WordEntry[], after: WordEntry[], languageOf: (word: WordEntry) => string) {
  const counts = (words: WordEntry[]) => {
    const byLanguage = new Map<string, number>();
    for (const word of words) byLanguage.set(languageOf(word), (byLanguage.get(languageOf(word)) ?? 0) + 1);
    return byLanguage;
  };
  const was = counts(before);
  const now = counts(after);
  for (const language of new Set([...was.keys(), ...now.keys()])) {
    const a = was.get(language) ?? 0;
    const b = now.get(language) ?? 0;
    if (a !== b && Math.min(a, b) < 5) return true;
  }
  return false;
}

// The line found by the search in the lyrics or a translation, when the title and artist don't have it
const findMatch = (song: Song, query: string) =>
  matchesSearch(song.songName, query) || matchesSearch(song.artistName, query) ? null : findLyricMatch(song, query);

interface SongCardActions {
  /** fillIn opens the song with its saved words to recall as gaps */
  press: (song: Song, fillIn?: boolean) => void;
  hold: (song: Song) => void;
  review: (song: Song) => void;
}

/** A song's card, drawn again only when something it shows changes: every few songs counted, and each word tapped in a song, drew them all again (LYR-515) */
const SongCard = React.memo(function SongCard({ song, query, wide, loading, anyLoading, quizLocked, progress, counting, levels, due, gaps, showNewWords, actions, cover }: {
  song: Song;
  query: string;
  wide: boolean;
  loading: boolean;
  anyLoading: boolean;
  quizLocked: boolean;
  progress?: WordProgress;
  /** Its progress is still to be counted */
  counting: boolean;
  levels?: LevelCounts;
  due: number;
  gaps: number;
  /** Sorted by the fewest new words, so the card says how many */
  showNewWords: boolean;
  actions: React.RefObject<SongCardActions>;
  /** Null for no cover, undefined while it's still to be found (LYR-550) */
  cover: CoverArt | null | undefined;
}) {
  const matchedLine = query.trim() ? (findMatch(song, query)?.line ?? null) : null;
  return (
    <TouchableOpacity
      style={[styles.card, wide && styles.cardWide, quizLocked && styles.cardLocked]}
      onPress={() => actions.current.press(song)}
      onLongPress={() => actions.current.hold(song)}
      activeOpacity={0.7}
      disabled={anyLoading || quizLocked}
      accessibilityState={{ disabled: quizLocked }}
    >
      <View style={styles.cardTop}>
        <View style={styles.coverColumn}>
          <SongCoverArt art={cover} />
          {cover && <CoverSourceLink art={cover} />}
        </View>
        <View style={styles.cardInfo}>
          {/* Title and artist get the whole width, so long names show (more of) themselves */}
          <HighlightedText
            text={song.songName}
            query={query}
            style={styles.songName}
          />
          <HighlightedText
            text={song.artistName || 'Unknown Artist'}
            query={query}
            style={styles.artistName}
          />
          {quizLocked && (
            <View style={styles.lockedRow}>
              <Ionicons name="lock-closed" size={12} color={Colors.warning} />
              <Text style={styles.lockedText}>In the quiz right now. Answer it to open</Text>
            </View>
          )}
          <View style={styles.meta}>
            {getFaviconUrl(song.sourceUrl ?? '') && (
              <Image source={{ uri: getFaviconUrl(song.sourceUrl ?? '')! }} style={styles.sourceFavicon} />
            )}
            <View style={styles.languages}>
              {(song.originalLanguages ?? []).map((lang) => (
                <Text key={`orig-${lang}`} style={styles.flag}>
                  {getFlagForLanguage(lang)}
                </Text>
              ))}
              {song.translations.length > 0 && <Text style={styles.flagArrow}>→</Text>}
              {[...new Set(song.translations.map((t) => t.language))].map((language) => (
                <Text key={language} style={styles.flag}>
                  {getFlagForLanguage(language)}
                </Text>
              ))}
            </View>
            <Text style={styles.metaText} numberOfLines={1}>
              {(() => {
                const saved = levels ? Object.values(levels).reduce((sum, n) => sum + (n ?? 0), 0) : 0;
                const recalled = levels ? (levels.Recalled ?? 0) + (levels.Known ?? 0) : 0;
                const words = !progress
                  ? ''
                  : showNewWords
                    ? newWordsLabel(progress.newWords)
                    : `${progress.known}/${progress.total} words`;
                return [words, saved > 0 ? `${recalled}/${saved} recalled` : ''].filter(Boolean).join(' · ');
              })()}
            </Text>
          </View>
        </View>
        {loading ? (
          <View style={styles.ringSlot}>
            <ActivityIndicator size="small" color={Colors.primary} />
          </View>
        ) : progress && progress.total > 0 ? (
          <View>
            <ProgressRing percent={progress.percent} />
            {(() => {
              // Every word saved (or ignored): complete; and every saved word at Known: mastered
              if (progress.newWords > 0) return null;
              const mastered = Object.entries(levels ?? {}).every(([level, count]) => level === 'Known' || !count);
              return (
                <View style={styles.completeBadge} accessibilityLabel={mastered ? 'Mastered' : 'Complete'}>
                  <Ionicons name={mastered ? 'trophy' : 'checkmark-circle'} size={mastered ? 14 : 18} color={mastered ? Colors.warning : Colors.success} />
                </View>
              );
            })()}
          </View>
        ) : counting ? (
          // Keeps the ring's place while the song's progress is still to be counted
          <View style={styles.ringSlot} />
        ) : null}
      </View>
      <SongRating song={song} />
      {/* The level bar, with small Review and Fill in chips at its end, centered on one another */}
      {(!!levels || !!due || !!gaps) && (
        <View style={styles.barRow}>
          <View style={styles.barSlot}>
            {levels && <SongLevelBar counts={levels} full style={styles.inlineBar} />}
          </View>
          {!!due && (
            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => actions.current.review(song)}
              disabled={anyLoading}
              accessibilityRole="button"
              accessibilityLabel={`Review ${due} due words from this song`}
            >
              <Ionicons name="flash-outline" size={14} color={Colors.primaryLight} />
              <Text style={styles.actionText}>{due}</Text>
            </TouchableOpacity>
          )}
          {!!gaps && (
            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => actions.current.press(song, true)}
              disabled={anyLoading}
              accessibilityRole="button"
              accessibilityLabel={`Fill in the lyrics, ${gaps} words`}
            >
              <Ionicons name="create-outline" size={14} color={Colors.primaryLight} />
              <Text style={styles.actionText}>{gaps}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {matchedLine && (
        <View style={styles.matchedLineContainer}>
          <HighlightedText text={matchedLine} query={query} style={styles.matchedLine} numberOfLines={1} />
        </View>
      )}
    </TouchableOpacity>
  );
});

export default function SongsScreen() {
  usePerfRender('Songs screen');
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Songs'>>();
  const songs = useStoreWhileShown((s) => s.songs);
  const excludedLanguages = useStoreWhileShown((s) => s.excludedLanguages);
  const quizLockedSong = useQuizLockedSongWhileShown();
  const deleteSong = useStore((s) => s.deleteSong);
  const updateSong = useStore((s) => s.updateSong);
  const [showArchived, setShowArchived] = useState(false);
  // Only Spotify's playlists can be listed
  const hasPlaylists = useStore((s) => musicReady(s) && MUSIC_SOURCES[s.musicSource].playlists);
  const [showPlaylists, setShowPlaylists] = useState(false);
  const setMatchedSongs = useStore((s) => s.setMatchedSongs);
  const isLoadingSong = useStore((s) => s.isLoadingSong);
  const isWide = useIsWide();
  const barSpace = useFloatingBarSpace();
  useBackToQuit();
  const hiding = useHidingRows('Songs');
  const seeThrough = useLibrarySeeThrough('Songs');
  const numColumns = isWide ? 2 : 1;
  const [songToDelete, setSongToDelete] = useState<Song | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // The list follows the search a moment behind the typing (each key searches every song's lyrics)
  const listQuery = useDeferredValue(searchQuery);
  const [sortMode, setSortMode] = usePersistedState('@lyricsionary_songs_sort', 'lastOpened', isSortMode);
  const [showLanguageTabs, setShowLanguageTabs] = useState(true);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [loadingSongId, setLoadingSongId] = useState<string | null>(null);

  // Handle search query from route params
  useEffect(() => {
    const paramSearchQuery = route.params?.searchQuery;
    if (paramSearchQuery) {
      setShowSearch(true);
      setSearchQuery(paramSearchQuery);
      // Clear the param after reading it
      navigation.setParams({ searchQuery: undefined });
    }
  }, [route.params?.searchQuery]);

  // Clear matched songs when component unmounts or search changes
  useEffect(() => {
    return () => {
      setMatchedSongs(null, 0);
    };
  }, []);

  useEffect(() => {
    if (!isLoadingSong) {
      setLoadingSongId(null);
    }
  }, [isLoadingSong]);

  // Get all unique languages from the songs listed (archived ones or the rest) and count occurrences
  const { availableLanguages, languageCounts } = React.useMemo(() => {
    const counts: Record<string, number> = {};
    const archivedShown = showArchived && songs.some((song) => song.archivedAt);
    songs.filter((song) => !!song.archivedAt === archivedShown).forEach((song) => {
      (song.originalLanguages ?? []).forEach((lang) => {
        counts[lang] = (counts[lang] ?? 0) + 1;
      });
    });
    return {
      availableLanguages: Object.keys(counts).sort(),
      languageCounts: counts,
    };
  }, [songs, showArchived]);

  // fillIn opens the song with its saved words to recall as gaps
  const handlePressSong = (song: Song, fillIn = false) => {
    if (openSongCard(song, navigation, { fillIn, query: searchQuery })) setLoadingSongId(song.id);
  };

  // Held in All: its menu opens here
  const held = useLibrary((s) => s.held);
  useEffect(() => {
    if (held?.kind !== 'song') return;
    useLibrary.setState({ held: null });
    setMenuSong(songs.find((x) => x.id === held.id) ?? null);
  }, [held, songs]);

  // A held song's menu, then what it opens (LYR-550)
  const [menuSong, setMenuSong] = useState<Song | null>(null);
  const [coverSong, setCoverSong] = useState<Song | null>(null);
  const coverEntries = useSongCovers((s) => s.entries);
  const coversFailed = useSongCovers((s) => s.failed);
  const findCovers = useSongCovers((s) => s.find);
  const coverOf = (song: Song) => {
    const art = shownCover(song, coverEntries[song.id]);
    return art === undefined && coversFailed[song.id] === coverKeyOf(song) ? null : art;
  };

  const confirmDelete = () => {
    if (songToDelete) {
      deleteSong(songToDelete.id);
      setSongToDelete(null);
    }
  };

  // Archived songs leave the list but keep their words and progress
  const toggleArchived = (song: Song) => {
    void updateSong(song.id, { archivedAt: song.archivedAt ? undefined : Date.now() });
    setMenuSong(null);
  };

  const cancelDelete = () => {
    setSongToDelete(null);
  };

  // Each song's progress, saved words, gaps and due words are counted from its lyrics, which takes a moment, so
  // only the songs on screen and the next few are counted, as in the Library's All (LYR-515): counting them all
  // behind Learn kept an older phone busy for seconds each time the app opened. The songs that fill the screen are
  // counted before its first frame, so its cards never show cut down first. Sorting by progress waits for them
  // all, so the list doesn't jump.
  const [countedIds, setCountedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [onScreen, setOnScreen] = useState<readonly string[]>([]);
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setOnScreen(viewableItems.map((v) => (v.item as Song).id));
  }).current;
  // Whether Songs shows, from focus events. Out of sight, the list keeps the cards it drew last, and catches up
  // once Songs shows
  const songsShownRef = useRef<boolean>(navigation.isFocused());
  const [timesShown, redrawShown] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    songsShownRef.current = navigation.isFocused();
    const offFocus = navigation.addListener('focus', () => {
      songsShownRef.current = true;
      redrawShown();
    });
    const offBlur = navigation.addListener('blur', () => {
      songsShownRef.current = false;
    });
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  const heldListRef = useRef<React.ReactElement | null>(null);
  const needsStats = sortMode === 'progress' || sortMode === 'nextToLearn';
  // The Library builds Songs out of sight a moment after it opens: its first songs are then counted two at a time, so a tap
  // in the Library is still answered. Once it shows, all of them are
  const [countedBehind, setCountedBehind] = useState(0);
  const firstCount = songsShownRef.current ? FIRST_COUNTED : countedBehind;
  useEffect(() => {
    if (firstCount >= FIRST_COUNTED) return;
    const timer = setTimeout(() => setCountedBehind((count) => count + 2), 50);
    return () => clearTimeout(timer);
  }, [firstCount]);
  // The songs once among the first, which stay counted when another is opened and takes their place
  const firstCounted = useRef(new Set<string>());
  const statsSongs = useMemo(() => {
    if (needsStats || countedIds.size >= songs.length) return songs;
    const archivedShown = showArchived && songs.some((song) => song.archivedAt);
    const isListed = (song: Song) =>
      !!song.archivedAt === archivedShown &&
      (!selectedLanguages.length || (song.originalLanguages ?? []).some((lang) => selectedLanguages.includes(lang)));
    const first = new Set(songsToCount(songs, firstCount, comparePlain(sortMode as PlainSongSort), isListed));
    const counted = songs.filter((song) => first.has(song) || countedIds.has(song.id) || firstCounted.current.has(song.id));
    for (const song of first) firstCounted.current.add(song.id);
    return counted;
  }, [songs, countedIds, firstCount, needsStats, sortMode, showArchived, selectedLanguages]);
  const counting = statsSongs.length < songs.length;
  const wordProgress = useWordProgress(statsSongs);
  // A render behind the store, so a change to a word, e.g. a merge, shows before every song is counted again
  const words = useWordsLater();
  const wordIndexFor = useMemo(() => makeWordIndexFor(words), [words]);
  // The same from the words as they're known, which a quiz answer doesn't change, to find each song's words
  const knownWords = useKnownWords();
  const knownIndexFor = useMemo(() => makeWordIndexFor(knownWords), [knownWords]);
  // Saved words each song has to fill in, the same gaps Learn blanks out. Counted again only for the
  // songs a changed word is in (a level or quiz change makes a word a gap or not)
  const songGapsCache = useSongWordCache<number>(words, (word) => word.language);
  const songGaps = useMemo(() => {
    const now = Date.now();
    const gaps = new Map<string, number>();
    for (const song of statsSongs) {
      const count = songGapsCache.count(song, (asking) => {
        const index = wordIndexFor(song.originalLanguages);
        return canFillGaps(index)
          ? countGaps(lyricsToLearn(song), (word) => {
              asking(word);
              return gapWord(index, word, now);
            })
          : 0;
      });
      if (count) gaps.set(song.id, count);
    }
    return gaps;
  }, [statsSongs, wordIndexFor, songGapsCache]);

  // Each song's saved words: the ones in its lyrics and the ones saved from it. Kept per song until a
  // word in it is saved or removed, so opening a song, which updates just its open count, or answering a
  // quiz, which updates just a word's level, doesn't read every song again.
  const songWordIdsCache = useSongWordCache<string[]>(knownWords);
  // The words saved from each song, gone through once and not again for every song
  const savedFrom = useMemo(() => {
    const bySong = new Map<string, string[]>();
    for (const word of knownWords) {
      for (const songId of new Set(word.contexts?.map((c) => c.songId))) {
        if (!songId) continue;
        const ids = bySong.get(songId);
        if (ids) ids.push(word.id);
        else bySong.set(songId, [word.id]);
      }
    }
    return bySong;
  }, [knownWords]);
  const songWords = useMemo(() => {
    const byId = new Map(words.map((word) => [word.id, word]));
    const bySong = new Map<string, WordEntry[]>();
    for (const song of statsSongs) {
      const ids = songWordIdsCache.count(song, (asking) => {
        const index = knownIndexFor(song.originalLanguages);
        const found = new Set<string>();
        // Read like the song's word count, so phrases, Chinese words and Korean stems are found too
        countKnownWords(lyricsToLearn(song), (word) => {
          asking(word);
          const entry = index.get(word.toLowerCase());
          if (entry) found.add(entry.id);
          return !!entry;
        }, song.originalLanguages, undefined, knownIndexFor.phraseStarts(index));
        for (const id of savedFrom.get(song.id) ?? []) found.add(id);
        return [...found];
      });
      bySong.set(song.id, ids.map((id) => byId.get(id)).filter((entry): entry is WordEntry => !!entry));
    }
    return bySong;
  }, [statsSongs, words, savedFrom, knownIndexFor, songWordIdsCache]);

  // Each song's words on the known list (known at 100% without being saved), counted only when the list changes
  const knownLists = useStore((s) => s.knownLists);
  // Each song counted once per known list, so the progress counted a few songs at a time after launch
  // doesn't count every song again at each step
  const listedCache = useRef<{ lists: typeof knownLists; bySong: WeakMap<Song, number> } | null>(null);
  const songListed = useMemo(() => {
    const counts = new Map<string, number>();
    if (!Object.keys(knownLists).length) return counts;
    if (listedCache.current?.lists !== knownLists) listedCache.current = { lists: knownLists, bySong: new WeakMap() };
    const cache = listedCache.current.bySong;
    const isListed = makeKnownListChecker(knownLists);
    for (const song of statsSongs) {
      const cached = cache.get(song);
      if (cached !== undefined) {
        if (cached) counts.set(song.id, cached);
        continue;
      }
      const language = song.originalLanguages?.[0] || 'unknown';
      const found = new Set<string>();
      // A listed word isn't saved too: tapping one in Learn saves it and takes it off the list
      countKnownWords(lyricsToLearn(song), (word) => {
        if (isListed(word, language)) found.add(word.toLowerCase());
        return false;
      }, song.originalLanguages);
      cache.set(song, found.size);
      if (found.size) counts.set(song.id, found.size);
    }
    return counts;
  }, [statsSongs, knownLists]);

  // Each song's saved words by level, with its known-list words as Known
  const levelsBefore = useRef(new Map<string, LevelCounts>());
  const songLevels = useMemo(() => {
    const levels = new Map<string, LevelCounts>();
    for (const [songId, entries] of songWords) {
      const counts: LevelCounts = {};
      for (const entry of entries) {
        const level = entry.masteryLevel ?? 'Seen';
        counts[level] = (counts[level] ?? 0) + 1;
      }
      const listed = songListed.get(songId);
      if (listed) counts.Known = (counts.Known ?? 0) + listed;
      // The same object while the counts are the same, so the card isn't drawn again
      const before = levelsBefore.current.get(songId);
      levels.set(songId, before && sameCounts(before, counts) ? before : counts);
    }
    levelsBefore.current = levels;
    return levels;
  }, [songWords, songListed]);

  // Each song's words a quiz now would move toward their next level, to review from its card. Their
  // quizzes are built when Review is tapped: building them all here took seconds with many saved words.
  // The due words are found once for all songs: checked song by song, a word in many songs was checked
  // again for each, and every few songs counted after launch checked all of them again, which kept the
  // first quiz after launch from answering for seconds
  const dueIds = useMemo(() => {
    const now = Date.now();
    return new Set(dueWords(words, now, words).filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language)).map((w) => w.id));
  }, [words, excludedLanguages]);
  const songDue = useMemo(
    () => new Map([...songWords].map(([songId, entries]) => [songId, entries.filter((w) => dueIds.has(w.id))])),
    [songWords, dueIds]
  );

  const archivedCount = useMemo(() => songs.filter((s) => s.archivedAt).length, [songs]);
  // Sorted and filtered again only when what they go by changes, not on every draw (each key typed)
  const sortedSongs = useMemo(() => {
  const listed = archivedCount && showArchived ? songs.filter((s) => s.archivedAt) : songs.filter((s) => !s.archivedAt);
  return [...listed].sort((a, b) => {
    switch (sortMode) {
      case 'progress':
        return (wordProgress.get(b.id)?.percent ?? 0) - (wordProgress.get(a.id)?.percent ?? 0);
      case 'nextToLearn': {
        // The song with the fewest new words is the quickest to finish; finished songs go last
        const left = (song: Song) => wordProgress.get(song.id)?.newWords || Infinity;
        return left(a) - left(b) || (wordProgress.get(b.id)?.percent ?? 0) - (wordProgress.get(a.id)?.percent ?? 0);
      }
      default:
        return comparePlain(sortMode)(a, b);
    }
  });
  }, [songs, archivedCount, showArchived, sortMode, wordProgress]);

  // Apply language filter
  const languageFilteredSongs = useMemo(() =>
    selectedLanguages.length > 0
      ? sortedSongs.filter((s) => (s.originalLanguages ?? []).some((lang) => selectedLanguages.includes(lang)))
      : sortedSongs, [sortedSongs, selectedLanguages]);

  // Apply search filter
  const filteredSongs = useMemo(() => listQuery.trim()
    ? languageFilteredSongs.filter(
        (s) =>
          matchesSearch(s.songName, listQuery) ||
          matchesSearch(s.artistName, listQuery) ||
          findLyricMatch(s, listQuery) !== null,
      )
    : languageFilteredSongs, [languageFilteredSongs, listQuery]);

  // The song on the Now playing card isn't listed again under it (LYR-632); a search and Archived list everything
  const [cardSong, setCardSong] = useState<string | null>(null);
  const hiddenSong = listQuery.trim() || (archivedCount && showArchived) ? null : cardSong;
  const listedSongs = useMemo(() => withoutPlaying(filteredSongs, hiddenSong, quizLockedSong, (song) => song.id), [filteredSongs, hiddenSong, quizLockedSong]);

  // The songs on screen and the next few, a few at a time, once the ones before them are drawn
  useEffect(() => {
    if (!counting || !onScreen.length) return;
    const from = filteredSongs.findIndex((song) => song.id === onScreen[0]);
    if (from < 0) return;
    const waiting = filteredSongs.slice(from, from + onScreen.length + COUNT_AHEAD).map((song) => song.id).filter((id) => !wordProgress.has(id));
    if (!waiting.length) return;
    const timer = setTimeout(() => {
      if (songsShownRef.current) setCountedIds((ids) => new Set([...ids, ...waiting.slice(0, STATS_CHUNK)]));
    }, 0);
    return () => clearTimeout(timer);
  }, [counting, onScreen, filteredSongs, wordProgress, timesShown]);

  // Covers of the songs on screen and the next few, only while Songs shows (LYR-550)
  useEffect(() => {
    if (!songsShownRef.current || !onScreen.length) return;
    const from = filteredSongs.findIndex((song) => song.id === onScreen[0]);
    if (from >= 0) findCovers(filteredSongs.slice(from, from + onScreen.length + COUNT_AHEAD));
  }, [onScreen, filteredSongs, timesShown, findCovers]);

  const toggleSearch = () => {
    if (showSearch) {
      setSearchQuery('');
    }
    setShowSearch((v) => !v);
  };

  const cycleSortMode = () => {
    setSortMode(SORT_MODES[(SORT_MODES.indexOf(sortMode) + 1) % SORT_MODES.length]);
  };

  const getSortIcon = () => {
    switch (sortMode) {
      case 'lastOpened':
        return 'time-outline';
      case 'openCount':
        return 'stats-chart-outline';
      case 'progress':
        return 'trending-up-outline';
      case 'nextToLearn':
        return 'flag-outline';
      case 'aZ':
        return 'arrow-down';
      case 'zA':
        return 'arrow-up';
      default:
        return 'time-outline';
    }
  };

  const getSortLabel = () => {
    switch (sortMode) {
      case 'lastOpened':
        return 'recently opened';
      case 'openCount':
        return 'most opened';
      case 'progress':
        return 'most words known';
      case 'nextToLearn':
        return 'fewest new words';
      case 'aZ':
        return 'title A to Z';
      case 'zA':
        return 'title Z to A';
      default:
        return 'recently opened';
    }
  };

  // The cards call the latest of these, so a card isn't drawn again for a new function
  const cardActions = useRef<SongCardActions>(null!);
  cardActions.current = {
    press: handlePressSong,
    hold: setMenuSong,
    review: (song) => {
      if (resumeReview() || resumeHostedReview('songs')) return;
      const items = buildReviewItems(songDue.get(song.id)!, useStore.getState().words, undefined, undefined, useStore.getState().songs);
      if (items.length) startReview({ dueItems: items, source: 'songs' });
    },
  };
  const renderSong = ({ item }: { item: Song }) => (
    <SongCard
      song={item}
      query={listQuery}
      wide={isWide}
      loading={loadingSongId === item.id}
      anyLoading={loadingSongId !== null}
      quizLocked={quizLockedSong === item.id}
      progress={wordProgress.get(item.id)}
      counting={counting && !wordProgress.has(item.id)}
      levels={songLevels.get(item.id)}
      due={songDue.get(item.id)?.length ?? 0}
      gaps={songGaps.get(item.id) ?? 0}
      showNewWords={sortMode === 'nextToLearn'}
      actions={cardActions}
      cover={coverOf(item)}
    />
  );

  const sortLabel = getSortLabel();
  const sortChip = (
    <TouchableOpacity
      style={styles.sortChip}
      onPress={cycleSortMode}
      accessibilityRole="button"
      accessibilityLabel={'Sort songs by ' + sortLabel}
    >
      <Ionicons name={getSortIcon()} size={14} color={Colors.textSecondary} />
      <Text style={styles.sortChipLabel}>{sortLabel.charAt(0).toUpperCase() + sortLabel.slice(1)}</Text>
    </TouchableOpacity>
  );

  const languageTabsToggle = (
    <IconButton
      shortcutKey="G"
      icon="language-outline"
      label={showLanguageTabs ? 'Hide language filters' : 'Show language filters'}
      onPress={() => setShowLanguageTabs(!showLanguageTabs)}
      selected={selectedLanguages.length > 0}
    />
  );

  return (
    <ScreenWrapper seeThrough={seeThrough}>
      <LibraryHeader
        filter="songs"
        hiding={hiding}
        actions={languageTabsToggle}
        glassActions={[{ key: 'languages', icon: 'language-outline', label: showLanguageTabs ? 'Hide language filters' : 'Show language filters', on: selectedLanguages.length > 0, onPress: () => setShowLanguageTabs(!showLanguageTabs) }]}
        search={{ open: showSearch, query: searchQuery, placeholder: 'Search title, artist, lyrics or translation', onChange: setSearchQuery, onToggle: toggleSearch }}
      />
      <LibraryBody filter="songs" hiding={hiding}>
        <LibraryRows hiding={hiding}>
        {showLanguageTabs && availableLanguages.length > 0 && (
          <View style={styles.languageTabsContainer}>
            <LanguageTabButtons
              selectedLanguages={selectedLanguages}
              onLanguagesChange={setSelectedLanguages}
              availableLanguages={availableLanguages}
              languageCounts={languageCounts}
            />
          </View>
        )}

        <View style={styles.sortRow}>
          {sortChip}
          {hasPlaylists && (
            <TouchableOpacity
              style={styles.sortChip}
              onPress={() => setShowPlaylists(true)}
              accessibilityRole="button"
              accessibilityLabel="Your Spotify playlists"
            >
              <Ionicons name="list" size={14} color={Colors.spotify} />
              <Text style={styles.sortChipLabel}>Playlists</Text>
            </TouchableOpacity>
          )}
          {archivedCount > 0 && (
            <TouchableOpacity
              style={[styles.sortChip, showArchived && styles.sortChipActive]}
              onPress={() => setShowArchived((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={showArchived ? 'Back to songs' : `Show ${archivedCount} archived songs`}
            >
              <Ionicons name={showArchived ? 'archive' : 'archive-outline'} size={14} color={showArchived ? Colors.white : Colors.textSecondary} />
              <Text style={[styles.sortChipLabel, showArchived && styles.sortChipLabelActive]}>{`Archived ${archivedCount}`}</Text>
            </TouchableOpacity>
          )}
        </View>
        {/* On web it's in the sidebar (SidebarSpotify) */}
        {Platform.OS !== 'web' && (
          <SpotifyNowPlaying
            card
            onCardSong={setCardSong}
            onOpen={(song) => handlePressSong(song)}
            onFetch={(songName, artistName) => navigation.navigate('Editor', { autoFetchSong: { songName, artistName } })}
          />
        )}
        </LibraryRows>

        {filteredSongs.length === 0 ? (
          <View style={[styles.none, { paddingTop: hiding.top }]} onLayout={hiding.reset}>
          {songs.length === 0 ? (
            <EmptyState
              icon="library-outline"
              title="Your library is empty"
              message="Add a song to start practicing lyrics and looking up words."
              actionLabel="Create New Lyrics"
              onAction={() => navigation.navigate('Editor')}
            />
          ) : sortedSongs.length === 0 ? (
            <EmptyState
              icon="archive-outline"
              title="Every song is archived"
              message="Archived songs keep their words. Open them to put one back."
              actionLabel="Show archived"
              onAction={() => setShowArchived(true)}
            />
          ) : (
            <EmptyState
              icon="search-outline"
              title="No songs found"
              message="Try a different search or clear the active filters."
              actionLabel="Clear filters"
              onAction={() => {
                setSearchQuery('');
                        setSelectedLanguages([]);
              }}
            />
          )}
          </View>
        ) : songsShownRef.current || !heldListRef.current ? (
          (heldListRef.current = (
            <HidingList
              {...hiding.listProps}
              key={numColumns}
              numColumns={numColumns}
              data={listedSongs}
              extraData={[quizLockedSong, coverEntries, coversFailed]}
              keyExtractor={(item) => item.id}
              renderItem={renderSong}
              onViewableItemsChanged={onViewableItemsChanged}
              columnWrapperStyle={isWide ? styles.row : undefined}
              contentContainerStyle={[styles.list, { paddingTop: hiding.top }, barSpace > 0 && { paddingBottom: 40 + barSpace }]}
              showsVerticalScrollIndicator={false}
              // Cards a few screens around the one shown, not twenty: each one is drawn again when the
              // counts change
              windowSize={7}
            />
          ))
        ) : (
          heldListRef.current
        )}
      </LibraryBody>
      {showPlaylists && (
        <SpotifyPlaylists
          onClose={() => setShowPlaylists(false)}
          onOpen={(song) => handlePressSong(song)}
          onFetch={(songName, artistName) => navigation.navigate('Editor', { autoFetchSong: { songName, artistName } })}
          isWide={isWide}
        />
      )}
      <ActionSheet
        visible={menuSong !== null}
        onClose={() => setMenuSong(null)}
        head={<Text style={styles.songName}>{menuSong?.songName}</Text>}
      >
        {menuSong && (
          <>
            <SheetAction icon="image-outline" label="Change cover" onPress={() => { setCoverSong(menuSong); setMenuSong(null); }} />
            <SheetAction
              icon={menuSong.archivedAt ? 'arrow-undo-outline' : 'archive-outline'}
              label={menuSong.archivedAt ? 'Unarchive' : 'Archive'}
              onPress={() => toggleArchived(menuSong)}
            />
            <SheetAction icon="trash-outline" label="Delete" destructive onPress={() => { setSongToDelete(menuSong); setMenuSong(null); }} />
          </>
        )}
      </ActionSheet>
      {coverSong && (
        <SongCoverSheet
          song={coverSong}
          current={coverOf(coverSong)}
          onClose={() => setCoverSong(null)}
          onPick={(coverPick) => {
            void updateSong(coverSong.id, { coverPick });
            setCoverSong(null);
          }}
        />
      )}
      <ConfirmDialog
        visible={songToDelete !== null}
        title={`Delete Song: ${songToDelete?.songName}`}
        message="This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
        destructive
      />
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  sortRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  // The app's filter chip, like the language chips above it (LYR-183)
  sortChip: ui.chip,
  sortChipActive: ui.chipOn,
  sortChipLabelActive: ui.chipTextOn,
  sortChipLabel: ui.chipText,
  list: {
    paddingBottom: 40,
  },
  row: {
    gap: 10,
  },
  card: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardWide: {
    flex: 1,
  },
  cardLocked: { opacity: 0.55 },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  lockedText: { fontSize: 12, fontWeight: '600', color: Colors.warning },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  ringSlot: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverColumn: { width: COVER_SIZE, alignSelf: 'flex-start', gap: 4 },
  cardInfo: {
    flex: 1,
    minWidth: 0,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  barSlot: {
    flex: 1,
  },
  inlineBar: {
    marginTop: 0,
  },
  // A compact action button (LYR-183)
  actionChip: { ...ui.outlineButtonCompact, minHeight: 28, gap: 4, paddingHorizontal: 10 },
  actionText: {
    color: Colors.primaryLight,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  // Sits on the ring's lower right edge, cut out from the card
  completeBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  songName: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.text,
  },
  sourceFavicon: {
    width: 14,
    height: 14,
    borderRadius: 2,
    marginTop: 2,
  },
  artistName: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },
  metaText: {
    flexShrink: 1,
    fontSize: 12,
    color: Colors.textMuted,
  },
  languages: {
    flexDirection: 'row',
    gap: 4,
  },
  flag: {
    fontSize: 14,
  },
  flagArrow: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  matchedLineContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  matchedLine: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  // Out to the screen's edges, so the chips scroll off them rather than the padding (LYR-553). The row's own
  // padding is the gap under it
  languageTabsContainer: {
    marginHorizontal: -SCREEN_PADDING,
  },
  none: { flex: 1 },
});
