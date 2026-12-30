import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewToken } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useListBottomInset } from '../navigation/floatingTabBar';
import { useLibrarySeeThrough } from '../navigation/librarySlide';
import BookCover from '../components/BookCover';
import AddMenu from '../components/AddMenu';
import EmptyState from '../components/EmptyState';
import HidingList from '../components/HidingList';
import LibraryBody from '../components/LibraryBody';
import LibraryHeader from '../components/LibraryHeader';
import ProgressRing from '../components/ProgressRing';
import ScreenWrapper from '../components/ScreenWrapper';
import SpotifyNowPlaying from '../components/SpotifyNowPlaying';
import SongCoverArt, { COVER_SIZE, CoverSourceLink } from '../components/SongCoverArt';
import { Text } from '../components/Text';
import { getFlagForLanguage } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useBackToQuit } from '../hooks/useBackToQuit';
import { useHidingRows } from '../hooks/useHidingRows';
import { useIsWide } from '../hooks/useLayout';
import { useQuizLockedSongWhileShown } from '../hooks/useQuizLockedSongWhileShown';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { useWordProgress, type WordProgress } from '../hooks/useWordProgress';
import { openBookCard, openSnippetCard, openSongCard } from '../navigation/openText';
import { bookProgress, useBooks } from '../store/useBooks';
import type { Book, CoverArt, Song } from '../types';
import { useDriveBooks } from '../services/driveBooks';
import { useLastTexts } from '../store/useLastTexts';
import { useLibrary } from '../store/useLibrary';
import { useReimports } from '../store/useReimports';
import { useSnippets } from '../store/useSnippets';
import { useSongCovers } from '../store/useSongCovers';
import { useLearningLanguages } from '../utils/learningLanguages';
import { emptyLibraryMessage } from '../utils/profileSetup';
import { libraryItems, matchesItem, type LibraryItem } from '../utils/libraryItems';
import { libraryRouteOf } from '../utils/navTabs';
import { withoutPlaying } from '../utils/nowPlayingList';
import { TEXT_KIND_ICONS, TEXT_KIND_LABELS } from '../utils/textKinds';
import { snippetDate } from '../utils/snippets/snippets';
import { coverKeyOf, shownCover } from '../utils/songCover';

/** Songs counted at a time before the screen gets to draw */
const STATS_CHUNK = 6;
/** Songs past the last one on screen whose covers are looked up ahead */
const COVERS_AHEAD = 6;

/** What a book is up to, e.g. "Downloading… 40%" */
const bookState = (book: Book, reimporting: Record<string, number>, downloading: Record<string, number>): string | undefined =>
  reimporting[book.id] !== undefined
    ? `Reimporting… ${Math.round(reimporting[book.id] * 100)}%`
    : downloading[book.id] !== undefined
      ? `Downloading… ${Math.round(downloading[book.id] * 100)}%`
      : book.notHere
        ? 'Not on this device'
        : undefined;

/** A card of the list, drawn again only when something it shows changes: every few songs counted drew them all again (LYR-515) */
const LibraryCard = React.memo(function LibraryCard({ item, half, locked, progress, cover, state, onOpen, onHold }: {
  item: LibraryItem;
  half: boolean;
  locked: boolean;
  progress?: WordProgress;
  /** A song's: null for none, undefined while it's still to be found */
  cover?: CoverArt | null;
  state?: string;
  onOpen: (item: LibraryItem) => void;
  onHold: (item: LibraryItem) => void;
}) {
  const book = item.kind === 'book' ? item.group[0] : undefined;
  const facts = [item.flags.map(getFlagForLanguage).join(' '), item.by, book?.lastOpenedAt ? `${Math.round(bookProgress(book) * 100)}% read` : '', snippetDate(item.at), state];
  return (
    <Pressable
      style={({ pressed }) => [styles.card, half && styles.half, locked && styles.locked, pressed && styles.pressed]}
      onPress={() => onOpen(item)}
      onLongPress={() => onHold(item)}
      disabled={locked}
      accessibilityRole="button"
      accessibilityState={{ disabled: locked }}
      accessibilityHint="Opens it. Hold for its menu."
    >
      {/* One width for every kind, so the titles line up */}
      <View style={styles.lead}>
        {item.kind === 'song' ? (
          // As in Library > Songs: the cover whole with nothing on it, and its service's link under it
          <>
            <SongCoverArt art={cover} />
            {cover && <CoverSourceLink art={cover} />}
          </>
        ) : book ? (
          <BookCover book={book} width={46} />
        ) : (
          <View style={styles.icon}>
            <Ionicons name={TEXT_KIND_ICONS[item.kind]} size={20} color={Colors.textMuted} />
          </View>
        )}
      </View>
      <View style={styles.cardText}>
        <Text style={item.kind === 'snippet' ? styles.snippet : styles.title}>{item.title}</Text>
        <View style={styles.meta}>
          <View style={styles.kind}>
            <Ionicons name={TEXT_KIND_ICONS[item.kind]} size={13} color={Colors.primaryLight} />
            <Text style={styles.kindText}>{TEXT_KIND_LABELS[item.kind]}</Text>
          </View>
          {facts.filter(Boolean).map((fact, i) => (
            <Text key={i} style={styles.metaText}>
              {fact}
            </Text>
          ))}
        </View>
        {locked && <Text style={styles.lockedText}>In the quiz right now. Answer it to open</Text>}
        {!!book?.lastOpenedAt && (
          <View style={styles.bar}>
            <View style={[styles.fill, { width: `${Math.round(bookProgress(book) * 100)}%` }]} />
          </View>
        )}
      </View>
      {item.kind === 'song' && progress && progress.total > 0 && <ProgressRing percent={progress.percent} size={46} />}
    </Pressable>
  );
});

/** The Library's All list (LYR-494): songs, books and snippets together, newest first */
export default function LibraryScreen() {
  const navigation = useNavigation<any>();
  const focused = useIsFocused();
  useBackToQuit();
  const seeThrough = useLibrarySeeThrough('Library');
  const bottomInset = useListBottomInset();
  const hiding = useHidingRows('Library');
  const columns = useIsWide() ? 2 : 1;
  const songs = useStoreWhileShown((s) => s.songs);
  const books = useBooks((s) => s.books);
  const snippets = useSnippets((s) => s.snippets);
  const snippetsLoaded = useSnippets((s) => s.loaded);
  const booksLoaded = useBooks((s) => s.loaded);
  const [learning] = useLearningLanguages();
  const lastTexts = useLastTexts((s) => s.texts);
  const downloading = useDriveBooks((s) => s.downloading);
  const reimporting = useReimports((s) => s.parts);
  const quizLockedSong = useQuizLockedSongWhileShown();
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState('');
  const listQuery = useDeferredValue(query);

  const items = useMemo(() => libraryItems(songs, books, snippets, lastTexts), [songs, books, snippets, lastTexts]);
  const shown = useMemo(() => (listQuery.trim() ? items.filter((item) => matchesItem(item, listQuery)) : items), [items, listQuery]);

  // Only the songs on screen are counted, a few at a time: every song's words at once took seconds
  const [onScreen, setOnScreen] = useState<string[]>([]);
  const [countedIds, setCountedIds] = useState<ReadonlySet<string>>(() => new Set());
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setOnScreen(viewableItems.map((v) => v.item as LibraryItem).filter((i) => i.kind === 'song').map((i) => i.id));
  }).current;
  useEffect(() => {
    if (!focused) return;
    const waiting = onScreen.filter((id) => !countedIds.has(id));
    if (!waiting.length) return;
    const timer = setTimeout(() => setCountedIds(new Set([...countedIds, ...waiting.slice(0, STATS_CHUNK)])), 0);
    return () => clearTimeout(timer);
  }, [focused, onScreen, countedIds]);
  const countedSongs = useMemo(() => songs.filter((s) => countedIds.has(s.id)), [songs, countedIds]);
  const progress = useWordProgress(countedSongs);

  const coverEntries = useSongCovers((s) => s.entries);
  const coversFailed = useSongCovers((s) => s.failed);
  const findCovers = useSongCovers((s) => s.find);
  // Covers of the songs on screen and the next few, only while All shows
  useEffect(() => {
    if (!focused || !onScreen.length) return;
    const listed = shown.flatMap((item) => (item.kind === 'song' ? [item.song] : []));
    const from = listed.findIndex((song) => song.id === onScreen[0]);
    if (from >= 0) findCovers(listed.slice(from, from + onScreen.length + COVERS_AHEAD));
  }, [focused, onScreen, shown, findCovers]);
  const coverOf = useCallback(
    (song: Song) => {
      const art = shownCover(song, coverEntries[song.id]);
      return art === undefined && coversFailed[song.id] === coverKeyOf(song) ? null : art;
    },
    [coverEntries, coversFailed],
  );

  const open = useCallback(
    (item: LibraryItem) => {
      if (item.kind === 'song') openSongCard(item.song, navigation);
      else if (item.kind === 'book') void openBookCard(item.group[0], navigation);
      else openSnippetCard(item.id, navigation);
    },
    [navigation],
  );
  // Holding a card goes to its own screen, with that item's menu open
  const hold = useCallback(
    (item: LibraryItem) => {
      useLibrary.setState({ held: { kind: item.kind, id: item.id } });
      navigation.navigate(libraryRouteOf(`${item.kind}s` as const));
    },
    [navigation],
  );

  // The song on the Now playing card isn't listed again under it (LYR-632)
  const [cardSong, setCardSong] = useState<string | null>(null);
  const listed = useMemo(() => withoutPlaying(shown, cardSong, quizLockedSong, (item) => (item.kind === 'song' ? item.id : undefined)), [shown, cardSong, quizLockedSong]);

  // What's playing, as a card above the saved ones (LYR-618). On web it's in the sidebar (SidebarSpotify)
  const nowPlaying = useMemo(
    () =>
      Platform.OS === 'web' || listQuery.trim() ? null : (
        <SpotifyNowPlaying
          card
          onCardSong={setCardSong}
          onOpen={(song) => openSongCard(song, navigation)}
          onFetch={(songName, artistName) => navigation.navigate('Editor', { autoFetchSong: { songName, artistName } })}
        />
      ),
    [listQuery, navigation],
  );

  const list = useMemo(
    () => (
      <HidingList
        {...hiding.listProps}
        key={columns}
        data={listed}
        keyExtractor={(item) => `${item.kind}:${item.id}`}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.columns : undefined}
        contentContainerStyle={[styles.list, { paddingTop: hiding.top, paddingBottom: 40 + bottomInset }]}
        extraData={[progress, coverOf]}
        ListHeaderComponent={nowPlaying}
        // Takes back the list's gap while nothing plays; the card brings its own
        ListHeaderComponentStyle={styles.nowPlaying}
        onViewableItemsChanged={onViewableItemsChanged}
        windowSize={7}
        renderItem={({ item }) => (
          <LibraryCard
            item={item}
            half={columns > 1}
            locked={item.kind === 'song' && quizLockedSong === item.id}
            progress={item.kind === 'song' ? progress.get(item.id) : undefined}
            cover={item.kind === 'song' ? coverOf(item.song) : undefined}
            state={item.kind === 'book' ? bookState(item.group[0], reimporting, downloading) : undefined}
            onOpen={open}
            onHold={hold}
          />
        )}
      />
    ),
    [listed, columns, bottomInset, hiding.top, hiding.listProps, progress, quizLockedSong, downloading, reimporting, open, hold, onViewableItemsChanged, coverOf, nowPlaying],
  );

  const toggleSearch = () => {
    setQuery('');
    setShowSearch((v) => !v);
  };

  return (
    <ScreenWrapper seeThrough={seeThrough}>
      <LibraryHeader filter="all" hiding={hiding} search={{ open: showSearch, query, placeholder: 'Search title, artist, author or snippet', onChange: setQuery, onToggle: toggleSearch }} />
      <LibraryBody filter="all" hiding={hiding}>
        {shown.length > 0 ? (
          list
        ) : (
          <View style={[styles.none, { paddingTop: hiding.top }]} onLayout={hiding.reset}>
            {items.length > 0 ? (
              <Text style={styles.noMatches}>No matches</Text>
            ) : booksLoaded && snippetsLoaded ? (
              <EmptyState icon="library-outline" title="Nothing here yet" message={emptyLibraryMessage(learning)}>
                <AddMenu big />
              </EmptyState>
            ) : null}
          </View>
        )}
      </LibraryBody>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  columns: { gap: 10 },
  none: { flex: 1 },
  list: { gap: 10 },
  nowPlaying: { marginBottom: -10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: Colors.border },
  // Half the row each, so a last card alone doesn't stretch across both
  half: { flex: 1, maxWidth: '50%' },
  pressed: { opacity: 0.8 },
  locked: { opacity: 0.55 },
  lead: { width: COVER_SIZE, alignItems: 'center', gap: 4 },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: Colors.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  cardText: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 16, fontWeight: '600', color: Colors.text },
  snippet: { fontSize: 15, lineHeight: 21, color: Colors.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kindText: { fontSize: 13, color: Colors.primaryLight },
  metaText: { fontSize: 13, color: Colors.textSecondary },
  lockedText: { fontSize: 12, fontWeight: '600', color: Colors.warning },
  bar: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: Colors.primary },
  noMatches: { textAlign: 'center', color: Colors.textSecondary, fontSize: 15, paddingTop: 40 },
});
