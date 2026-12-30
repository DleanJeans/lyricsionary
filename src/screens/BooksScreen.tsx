import React, { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { Animated, ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import ScreenWrapper from '../components/ScreenWrapper';
import HidingList from '../components/HidingList';
import LibraryBody, { LibraryRows } from '../components/LibraryBody';
import LibraryHeader from '../components/LibraryHeader';
import { useHidingRows } from '../hooks/useHidingRows';
import { useLibrarySeeThrough } from '../navigation/librarySlide';
import { openBookCard } from '../navigation/openText';
import { useLibrary } from '../store/useLibrary';
import { matchesSearch } from '../utils/search';
import BookCover from '../components/BookCover';
import CloudMark from '../components/CloudMark';
import TypedTitle from '../components/TypedTitle';
import { useListBottomInset } from '../navigation/floatingTabBar';
import { useIsWide } from '../hooks/useLayout';
import { bookColumns, BOOK_COLUMN_GAP, GRID_GAP, gridColumns, gridTileWidth } from '../utils/books/columns';
import { otherBooksView, useBooksView } from '../utils/books/booksView';
import { useBackToQuit } from '../hooks/useBackToQuit';
import ActionSheet, { SheetAction } from '../components/ActionSheet';
import ConfirmDialog from '../components/ConfirmDialog';
import Dialog, { DialogButtons, dialogStyles } from '../components/Dialog';
import NoticeCard from '../components/NoticeCard';
import LanguageSelect from '../components/LanguageSelect';
import { Text, TextInput } from '../components/Text';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { bookProgress, useBooks } from '../store/useBooks';
import { loadBookFileRef, pickBookFile, saveBookFileRef, type BookFileRef, type PickedBookFile } from '../services/bookText';
import { forgetBookFile, readSavedBookFile } from '../services/savedBookFile';
import { alreadyImported, rebuildBook } from '../services/rebuildBook';
import { adoptOrphanedContexts } from '../services/adoptContexts';
import { isReimporting, setReimportPart, useReimports } from '../store/useReimports';
import { countBookWords, hashBytes, parseEpub, parseEpubInSlices, type ParsedBook } from '../utils/books/epub';
import { coverNotice, driveNotice, fileError, linkedNotice, noCoverError, noNewBooksNotice, pickedFileLine, trashFailedNotice, reimportError, reimportNotice, saveError, unlinkedNotice, type BooksNotice } from '../utils/books/notices';
import { libraryGroups, shownVersion, versionsOf } from '../utils/books/versions';
import type { Book } from '../types';
import { checkImportFolder, deleteBookFromDrive, driveAvailable, prepareDrive, saveBooksToDrive, setUploadImports, useDriveBooks } from '../services/driveBooks';
import { allowUpload, cancelUpload, queueUpload, trashUploadedFile, useDriveUploads } from '../services/driveUpload';
import { inFolder } from '../utils/books/driveBooks';
import BookEditDialog from '../components/BookEditDialog';
import CheckRow from '../components/CheckRow';
import UploadStatus from '../components/UploadStatus';
import { modalsClosed } from '../utils/modalClose';
import { pickFileOf } from '../components/UploadBooksDialog';
import { useSyncStatus } from '../services/sync/cloudSync';
import { formatBytes } from '../utils/storageUsage';
import { BookRating } from '../features/cefrlex';

interface PendingImport {
  fileName: string;
  size: number;
  parsed: ParsedBook;
  fileHash: string;
  /** The listed book this file already is (LYR-405) */
  sameId?: string;
  /** The picked file, to read again on Reimport (LYR-359) */
  ref?: BookFileRef;
  title: string;
  author: string;
  language: string;
  data: Uint8Array;
  /** Upload it to the Drive folder too (LYR-484) */
  upload: boolean;
}

/** The book's EPUB in the Drive folder was uploaded by the app (LYR-484), so deleting may trash it */
const uploadedByApp = (book: Book) => !!book.driveUploaded && inFolder(book);

/** A book on this device whose text is in Drive: deleting it asks whether to keep it elsewhere (LYR-219) */
const inDrive = (book: Book) => !!book.driveAt && !book.notHere;
/** Deleting it has something to ask */
const asksInDialog = (book: Book) => inDrive(book) || uploadedByApp(book);


/**
 * The Library's list of books (LYR-187): open one in the reader, hold one for its menu (cover,
 * linking versions of the same book, LYR-217, and delete). Linked versions share one card with a row each (LYR-241).
 */
export default function BooksScreen() {
  const navigation = useNavigation<any>();
  // Back on a Library list asks to quit (LYR-214)
  useBackToQuit();
  const hiding = useHidingRows('Books');
  const seeThrough = useLibrarySeeThrough('Books');
  const bottomInset = useListBottomInset();
  const wide = useIsWide();
  // Width of the list area, so the columns follow the room beside the sidebar and right panel (LYR-242)
  const listWidth = useLibrary((s) => s.width);
  const setListWidth = useLibrary((s) => s.setWidth);
  // List of cards, or a grid of covers (LYR-243), remembered on this device
  const view = useBooksView((s) => s.view);
  const setView = useBooksView((s) => s.setView);
  const grid = view === 'grid';
  const measure = useCallback((e: LayoutChangeEvent) => setListWidth(e.nativeEvent.layout.width), [setListWidth]);
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState('');
  const toggleSearch = () => {
    setQuery('');
    setShowSearch((v) => !v);
  };
  const columns = grid ? gridColumns(listWidth) : bookColumns(listWidth, wide);
  const tileWidth = gridTileWidth(listWidth, columns);
  const books = useBooks((s) => s.books);
  const addBook = useBooks((s) => s.addBook);
  const deleteBook = useBooks((s) => s.deleteBook);
  const setCover = useBooks((s) => s.setCover);
  const updateBook = useBooks((s) => s.updateBook);
  const linkVersions = useBooks((s) => s.linkVersions);
  const unlinkVersion = useBooks((s) => s.unlinkVersion);
  // The book being linked as a version of another one picked from the list (LYR-217)
  const [linking, setLinking] = useState<Book | null>(null);
  const removeFromDevice = useBooks((s) => s.removeFromDevice);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BooksNotice | null>(null);
  const [toDelete, setToDelete] = useState<Book | null>(null);
  // The book whose long-press menu is open
  const [menuBook, setMenuBook] = useState<Book | null>(null);
  // The book in Edit details (LYR-552); it stays set while the dialog fades out
  const [editing, setEditing] = useState<{ id: string; open: boolean } | null>(null);
  const edited = books.find((b) => b.id === editing?.id);
  // The id of that book when a file is remembered for it, so Reimport won't ask for one (LYR-359)
  const [hasFileRef, setHasFileRef] = useState<string | null>(null);
  useEffect(() => {
    setHasFileRef(null);
    const id = menuBook?.id;
    if (id) void loadBookFileRef(id).then((ref) => ref && setHasFileRef(id), () => {});
  }, [menuBook?.id]);
  const [notice, setNotice] = useState<BooksNotice | null>(null);
  // Books on Google Drive (LYR-219)
  const signedIn = useSyncStatus((s) => !!s.user);
  const driveSettings = useDriveBooks((s) => s.settings);
  const downloading = useDriveBooks((s) => s.downloading);
  const reimporting = useReimports((s) => s.parts);
  const checking = useDriveBooks((s) => s.checking);
  const imported = useDriveBooks((s) => s.imported);
  const driveError = useDriveBooks((s) => s.error);
  const [removeEverywhere, setRemoveEverywhere] = useState(false);
  // Also trash the EPUB the app uploaded (LYR-484): never unless ticked
  const [trashToo, setTrashToo] = useState(false);
  const uploadNotice = useDriveUploads((s) => s.notice);
  const uploads = useDriveUploads((s) => s.items);
  useEffect(() => prepareDrive(), []);
  const canCheckFolder = signedIn && !!driveSettings.folder && driveAvailable();
  const folderName = driveSettings.folder?.name ?? 'the Drive folder';
  // Only a check started by pulling the list down spins there
  const [pulled, setPulled] = useState(false);
  // Every device lists the same books, so a book that's missing here is gone, not another device's (LYR-405)
  const booksShared = !signedIn || driveSettings.keep;

  const sorted = useMemo(
    () => [...books].filter((b) => !b.archivedAt).sort((a, b) => (b.lastOpenedAt ?? b.importedAt) - (a.lastOpenedAt ?? a.importedAt)),
    [books],
  );
  // One card per book, its linked versions together (LYR-241)
  const groups = useMemo(() => libraryGroups(books), [books]);
  const found = useMemo(
    () => (query.trim() ? groups.filter((g) => g.some((b) => matchesSearch(b.title, query) || matchesSearch(b.author ?? '', query))) : groups),
    [groups, query],
  );

  const startImport = async (picked: Promise<PickedBookFile | null>) => {
    setError(null);
    try {
      const file = await picked;
      if (!file) return;
      setBusy(true);
      // Let the spinner draw before the parse holds the thread
      await new Promise((resolve) => setTimeout(resolve, 30));
      const parsed = parseEpub(file.data);
      const fileHash = hashBytes(file.data);
      setPending({
        fileName: file.name,
        size: file.data.length,
        parsed,
        fileHash,
        sameId: (await alreadyImported(useBooks.getState().books, parsed, fileHash))?.id,
        ref: file.ref,
        title: parsed.title,
        author: parsed.author ?? '',
        language: parsed.language ?? '',
        data: file.data,
        upload: !!useDriveBooks.getState().settings.upload,
      });
    } catch (e) {
      setError(fileError(e));
    } finally {
      setBusy(false);
    }
  };

  // Add's "Import a book" picked a file
  const picked = useLibrary((s) => s.importing);
  useEffect(() => {
    if (!picked) return;
    useLibrary.setState({ importing: null });
    void startImport(picked);
  }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Held in All: its menu opens here
  const held = useLibrary((s) => s.held);
  useEffect(() => {
    if (held?.kind !== 'book') return;
    useLibrary.setState({ held: null });
    setMenuBook(books.find((b) => b.id === held.id) ?? null);
  }, [held, books]);

  // Picks an EPUB again and takes only its cover for a book already imported, so nothing is imported twice
  const changeCover = async (book: Book) => {
    setMenuBook(null);
    setError(null);
    setNotice(null);
    try {
      const file = await pickBookFile();
      if (!file) return;
      setBusy(true);
      await new Promise((resolve) => setTimeout(resolve, 30));
      const { cover } = parseEpub(file.data);
      if (!cover) return setError(noCoverError);
      await setCover(book.id, cover);
      void saveBooksToDrive();
      setNotice(coverNotice(book.title));
    } catch (e) {
      setError(fileError(e));
    } finally {
      setBusy(false);
    }
  };

  // Reimport (LYR-227): reads the book's EPUB again, picking it only when there's no saved one or another file
  // was asked for (LYR-359), and rebuilds its text with today's import, keeping the book
  // itself (title, languages, cover, linked versions), its reading place and the word contexts saved from it
  // It runs in the background with a bar on the book's card, so several can go at once (LYR-361)
  const reimport = async (book: Book, anotherFile = false) => {
    setMenuBook(null);
    if (useReimports.getState().parts[book.id] !== undefined) return;
    const progress = (part: number) => setReimportPart(book.id, part);
    progress(0);
    try {
      const saved = anotherFile ? null : await readSavedBookFile(book);
      const file = saved ? { data: saved, ref: undefined } : await pickBookFile();
      if (!file) return;
      progress(0.1);
      // Let the bar draw before the file is hashed and unzipped, which holds the thread
      await new Promise((resolve) => setTimeout(resolve, 30));
      let parsed: ParsedBook;
      let changed: boolean;
      const fileHash = hashBytes(file.data);
      try {
        parsed = await parseEpubInSlices(file.data, (part) => progress(0.1 + 0.75 * part));
        progress(0.85);
        await new Promise((resolve) => setTimeout(resolve, 30));
        changed = await rebuildBook(book.id, parsed, fileHash, (part) => progress(0.9 + 0.1 * part));
      } catch (e) {
        // A saved file that is no longer this book's EPUB isn't tried again
        if (saved) await forgetBookFile(book.id);
        throw e;
      }
      if (!saved) {
        // The picked file replaces the remembered one, and the Drive file it came from when it differs
        if (file.ref) await saveBookFileRef(book.id, file.ref).catch(() => {});
        else await forgetBookFile(book.id);
        if (book.driveFileId && fileHash !== book.fileHash) updateBook(book.id, { driveFileReplaced: true });
      }
      void saveBooksToDrive();
      await adoptOrphanedContexts({ imported: book.id, booksShared });
      setNotice(reimportNotice(book.title, changed ? parsed.chapters.length : undefined));
    } catch (e) {
      setError(reimportError(book.title, e));
    } finally {
      setReimportPart(book.id, null);
    }
  };

  const open = (book: Book) => openBookCard(book, navigation);

  /** The file is this listed book's, and the Drive folder has it: nothing to upload */
  const uploaded = !!pending && books.some((b) => b.fileHash === pending.fileHash && inFolder(b));
  const offerUpload = !!pending && canCheckFolder && !uploaded;

  // A book's menu: its remembered file, else one picked now, goes to the Drive folder
  const uploadBook = async (book: Book) => {
    setMenuBook(null);
    setError(null);
    try {
      const saved = await readSavedBookFile(book).catch(() => null);
      const epub = saved ? { data: saved, name: '' } : await pickFileOf(book);
      if (!epub) return;
      // Google's window can't open over the closing menu on iOS
      await modalsClosed();
      await allowUpload();
      await queueUpload(book, epub.data, epub.name);
    } catch (e) {
      setError(fileError(e));
    }
  };

  const finishImport = async () => {
    if (!pending || !pending.language) return;
    // Asked first, while the click still lets Google's window open
    const upload = offerUpload && pending.upload;
    if (offerUpload) setUploadImports(pending.upload);
    const allowed = upload ? allowUpload() : null;
    setBusy(true);
    try {
      const same = books.find((b) => b.id === pending.sameId);
      // The same book again: its chapters are rebuilt (LYR-227), and it stays the same book (LYR-405)
      if (same) {
        const newFile = same.fileHash !== pending.fileHash;
        await rebuildBook(same.id, pending.parsed, pending.fileHash);
        if (newFile) {
          if (!pending.ref) await forgetBookFile(same.id);
          if (same.driveFileId) updateBook(same.id, { driveFileReplaced: true });
        }
      }
      const book =
        same ??
        (await addBook(pending.parsed, {
          title: pending.title,
          author: pending.author,
          languages: [pending.language],
          fileHash: pending.fileHash,
        }));
      if (pending.ref) await saveBookFileRef(book.id, pending.ref).catch(() => {});
      if (upload) {
        await allowed;
        await queueUpload(book, pending.data, pending.fileName);
      }
      await adoptOrphanedContexts({ imported: book.id, booksShared });
      setPending(null);
      void saveBooksToDrive();
      void open(book);
    } catch (e) {
      setError(saveError(e));
    } finally {
      setBusy(false);
    }
  };

  const checkFolder = async () => {
    setNotice(null);
    const titles = await checkImportFolder();
    // A failed check says so itself
    if (titles.length === 0 && !useDriveBooks.getState().error) setNotice(noNewBooksNotice(folderName));
  };

  const pullToCheck = () => {
    setPulled(true);
    void checkFolder().finally(() => setPulled(false));
  };

  const importing = busy && !pending;

  const confirmDelete = (book: Book, everywhere: boolean) => {
    if (!everywhere) {
      void removeFromDevice(book.id);
      return;
    }
    // From the click, so Google's window can open
    if (trashToo && uploadedByApp(book)) void trashUploadedFile(book.driveFileId!).then((ok) => !ok && setError(trashFailedNotice(book.title)));
    void cancelUpload(book.id);
    void deleteBook(book.id);
    // A book from another device is deleted everywhere, with its Drive files
    if (book.driveAt) void deleteBookFromDrive(book.id);
  };

  const stats = pending ? countBookWords(pending.parsed.chapters) : null;

  // The same element until something on a card changes, so a tab switch doesn't redraw the cards (LYR-493)
  const list = useMemo(
    () => (
    <HidingList
      {...hiding.listProps}
      key={`${view}-${columns}`}
      refreshControl={
        // A browser has no pull gesture, so there the check is in the Import menu only
        canCheckFolder && Platform.OS !== 'web' ? (
          <RefreshControl progressViewOffset={hiding.top} refreshing={pulled} onRefresh={pullToCheck} colors={[Colors.primaryLight]} tintColor={Colors.primaryLight} progressBackgroundColor={Colors.surface} />
        ) : undefined
      }
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap: grid ? GRID_GAP : BOOK_COLUMN_GAP } : undefined}
      data={found}
      keyExtractor={(g) => g[0].versionGroup ?? g[0].id}
      contentContainerStyle={[styles.list, { paddingTop: hiding.top, paddingBottom: 40 + bottomInset }]}
      ListEmptyComponent={
        query.trim() ? (
          <Text style={styles.emptyText}>No matches</Text>
        ) : (
          <View style={styles.empty}>
            <Ionicons name="library-outline" size={40} color={Colors.textMuted} />
            <Text style={styles.emptyText}>No books yet. Add one as an EPUB to read it with colors, IPA and meanings, like a song in Learn.</Text>
          </View>
        )
      }
      renderItem={({ item: group }) => {
        const [first] = group;
        if (grid)
          return (
            <GridTile
              group={group}
              width={tileWidth}
              downloading={downloading}
              reimporting={reimporting}
              onOpen={(b) => void open(b)}
              onMenu={setMenuBook}
            />
          );
        const columnStyle = columns > 1 && { flex: 1, maxWidth: `${100 / columns}%` as const };
        if (group.length === 1) {
          const item = first;
          const progress = bookProgress(item);
          const part = downloading[item.id];
          const away = item.notHere && part === undefined;
          const rebuilding = reimporting[item.id];
          return (
            <Pressable
              style={({ pressed }) => [styles.card, columnStyle, away && styles.away, pressed && styles.pressed]}
              onPress={() => void open(item)}
              onLongPress={() => setMenuBook(item)}
              accessibilityRole="button"
              accessibilityHint="Opens the book. Hold for its menu: cover, versions and delete."
            >
              <View style={styles.coverColumn}>
                <BookCover book={item} />
                {item.driveAt && !item.notHere ? <CloudMark /> : null}
              </View>
              <View style={styles.cardText}>
                <Text style={styles.bookTitle}>{item.title}</Text>
                <Text style={styles.meta}>
                  {[item.author, item.languages.map((l) => getFlagForLanguage(l)).join(' '), 'EPUB'].filter(Boolean).join(' · ')}
                </Text>
                {rebuilding !== undefined ? (
                  <ReimportBar part={rebuilding} />
                ) : (
                  <>
                    <Text style={styles.meta}>{placeText(item, progress)}</Text>
                    <BookProgress book={item} part={part} progress={progress} away={!!away} onOpen={() => void open(item)} />
                  </>
                )}
                <BookRating book={item} />
                <UploadStatus bookId={item.id} />
              </View>
            </Pressable>
          );
        }
        // Linked versions (LYR-241): the author on top, then a row per version (cover, flag, title, place, bar).
        // A row opens its version (with another beside it, as picked in the reader); the top opens the latest one.
        const authors = [...new Set(group.map((b) => b.author).filter(Boolean))];
        return (
          <View style={[styles.card, columnStyle]}>
            <View style={styles.cardText}>
              <Pressable
                style={({ pressed }) => [styles.groupTop, pressed && styles.pressed]}
                onPress={() => void open(first)}
                onLongPress={() => setMenuBook(first)}
                accessibilityRole="button"
                accessibilityLabel={`${first.title} and ${group.length - 1} other ${group.length === 2 ? 'version' : 'versions'}`}
                accessibilityHint="Opens the version you read last. Hold for its menu."
              >
                <Text style={styles.meta}>{[...authors, 'EPUB'].join(' · ')}</Text>
              </Pressable>
              {group.map((v) => {
                const progress = bookProgress(v);
                const part = downloading[v.id];
                const away = v.notHere && part === undefined;
                return (
                  <Pressable
                    key={v.id}
                    style={({ pressed }) => [styles.versionRow, away && styles.away, pressed && styles.pressed]}
                    onPress={() => void open(v)}
                    onLongPress={() => setMenuBook(v)}
                    accessibilityRole="button"
                    accessibilityHint="Opens this version. Hold for its menu: cover, versions and delete."
                  >
                    <View style={styles.coverColumn}>
                      <BookCover book={v} width={36} />
                      {v.driveAt && !v.notHere ? <CloudMark size={14} /> : null}
                    </View>
                    <View style={styles.cardText}>
                      <View style={styles.versionHead}>
                        <Text style={styles.versionTitle}>{`${v.languages.map((l) => getFlagForLanguage(l)).join(' ')} ${v.title}`}</Text>
                        {!!v.lastOpenedAt && <Text style={styles.meta}>{`${Math.round(progress * 100)}%`}</Text>}
                      </View>
                      {reimporting[v.id] !== undefined ? (
                        <ReimportBar part={reimporting[v.id]} thin />
                      ) : (
                        <>
                          <Text style={styles.versionPlace}>{placeText(v, progress, false)}</Text>
                          <BookProgress book={v} part={part} progress={progress} away={!!away} onOpen={() => void open(v)} thin />
                          <BookRating book={v} />
                        </>
                      )}
                      <UploadStatus bookId={v.id} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      }}
    />
    ),
    [view, columns, tileWidth, found, query, downloading, reimporting, canCheckFolder, pulled, folderName, bottomInset, hiding.top, hiding.listProps],
  );

  return (
    <ScreenWrapper seeThrough={seeThrough}>
      <LibraryHeader
        filter="books"
        hiding={hiding}
        glassActions={[
          ...(canCheckFolder ? [{ key: 'folder', icon: 'file-tray-outline' as const, label: 'Check the Drive folder for new books', busy: checking, onPress: () => void checkFolder() }] : []),
          { key: 'view', icon: grid ? 'list-outline' : 'grid-outline', label: grid ? 'Show books as a list' : 'Show books as a grid', onPress: () => setView(otherBooksView(view)) },
        ]}
        search={{ open: showSearch, query, placeholder: 'Search title or author', onChange: setQuery, onToggle: toggleSearch }}
        actions={
          <>
            {canCheckFolder && (
              <TouchableOpacity
                {...shortcut('C')}
                // Not both: checkButton's side padding would squeeze the icon in the 40pt square
                style={wide ? styles.checkButton : styles.viewToggle}
                onPress={() => void checkFolder()}
                disabled={checking}
                accessibilityRole="button"
                accessibilityLabel="Check the Drive folder for new books"
              >
                {checking ? <ActivityIndicator size="small" color={Colors.text} /> : <Ionicons name="file-tray-outline" size={18} color={Colors.text} />}
                {wide && <Text style={styles.checkText}>Check folder</Text>}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              {...shortcut('V')}
              style={styles.viewToggle}
              onPress={() => setView(otherBooksView(view))}
              accessibilityRole="button"
              accessibilityLabel={grid ? 'Show books as a list' : 'Show books as a grid'}
            >
              <Ionicons name={grid ? 'list-outline' : 'grid-outline'} size={18} color={Colors.text} />
            </TouchableOpacity>
          </>
        }
      />
      <LibraryBody filter="books" hiding={hiding}>
        <View style={styles.body} onLayout={measure}>
        <LibraryRows hiding={hiding}>
        {importing && <ActivityIndicator color={Colors.primaryLight} style={styles.importing} accessibilityLabel="Importing" />}
        {error ? (
          <NoticeCard failed {...error} onDismiss={() => setError(null)} />
        ) : driveError ? (
          <NoticeCard failed {...driveNotice(driveError)} onDismiss={() => useDriveBooks.setState({ error: null })} />
        ) : null}
        {imported && imported.length > 0 && (
          <Pressable style={styles.toast} onPress={() => useDriveBooks.setState({ imported: null })} accessibilityRole="button" accessibilityHint="Hides this line">
            <Text style={styles.toastText}>{`${imported.length} new ${imported.length === 1 ? 'book' : 'books'} from ${driveSettings.folder?.name ?? 'Drive'}: ${imported.join(', ')}`}</Text>
          </Pressable>
        )}
        {notice && <NoticeCard {...notice} onDismiss={() => setNotice(null)} />}
        {uploadNotice && <NoticeCard {...uploadNotice} onDismiss={() => useDriveUploads.setState({ notice: null })} />}
        </LibraryRows>

        {list}
        </View>
      </LibraryBody>

      <Dialog
        visible={!!pending}
        title="Import a book"
        onClose={() => setPending(null)}
        closeOnOutsideTap={false}
        scroll
        footer={
          <DialogButtons
            onCancel={() => setPending(null)}
            confirmText={books.some((b) => b.fileHash === pending?.fileHash) ? 'Update and open' : 'Import and open'}
            onConfirm={finishImport}
            disabled={!pending?.language}
            loading={busy}
          />
        }
      >
        {pending && (
          <>
            <Text style={styles.meta}>{pickedFileLine(pending.fileName, formatBytes(pending.size))}</Text>
            <Text style={dialogStyles.label}>Title</Text>
            <TextInput
              style={dialogStyles.input}
              value={pending.title}
              onChangeText={(title) => setPending({ ...pending, title })}
              accessibilityLabel="Title"
            />
            <Text style={dialogStyles.label}>Author</Text>
            <TextInput
              style={dialogStyles.input}
              value={pending.author}
              onChangeText={(author) => setPending({ ...pending, author })}
              accessibilityLabel="Author"
            />
            <Text style={dialogStyles.label}>Language{pending.parsed.language ? ' (from the book)' : ''}</Text>
            <LanguageSelect value={pending.language} onValueChange={(language) => setPending({ ...pending, language })} />
            {stats && (
              <View style={styles.found}>
                <Text style={styles.foundTitle}>Found</Text>
                <Text style={styles.foundText}>
                  {`${pending.parsed.chapters.length} chapters · ${stats.sentences.toLocaleString()} sentences · ${stats.words.toLocaleString()} words`}
                </Text>
              </View>
            )}
            {offerUpload && (
              <View style={styles.uploadRow}>
                <CheckRow
                  label={`Also upload to the Drive folder “${folderName}”`}
                  hint="Your other devices import it from there. Your choice is remembered."
                  checked={pending.upload}
                  onChange={(upload) => setPending({ ...pending, upload })}
                />
              </View>
            )}
            {!!pending.sameId && books.some((b) => b.id === pending.sameId) && (
              <Text style={styles.foundText}>This book is already in your books: its chapters are updated from this file, and it opens where you left off.</Text>
            )}
          </>
        )}
      </Dialog>


      <ActionSheet visible={!!menuBook} onClose={() => setMenuBook(null)} head={<Text style={styles.menuTitle}>{menuBook?.title}</Text>}>
        <SheetAction
          icon="create-outline"
          label="Edit details"
          onPress={() => {
            if (menuBook) setEditing({ id: menuBook.id, open: true });
            setMenuBook(null);
          }}
        />
        <SheetAction icon="image-outline" label="Change cover from an EPUB" onPress={() => menuBook && changeCover(menuBook)} />
        {!!menuBook && reimporting[menuBook.id] === undefined && (
          <SheetAction icon="refresh-outline" label="Reimport from its EPUB" onPress={() => reimport(menuBook)} />
        )}
        {!!menuBook && reimporting[menuBook.id] === undefined && (hasFileRef === menuBook.id || (!!menuBook.driveFileId && !menuBook.driveFileReplaced && driveAvailable())) && (
          <SheetAction icon="document-outline" label="Reimport from another file…" onPress={() => reimport(menuBook, true)} />
        )}
        {canCheckFolder && !!menuBook && !menuBook.notHere && !inFolder(menuBook) && !uploads[menuBook.id] && (
          <SheetAction icon="cloud-upload-outline" label="Upload EPUB to the Drive folder" onPress={() => void uploadBook(menuBook)} />
        )}
        {sorted.length > 1 && (
          <SheetAction
            icon="link-outline"
            label="Link another version…"
            onPress={() => {
              setLinking(menuBook);
              setMenuBook(null);
            }}
          />
        )}
        {!!menuBook && versionsOf(books, menuBook.id).length > 0 && (
          <SheetAction
            icon="unlink-outline"
            label="Unlink: show as its own card"
            onPress={() => {
              unlinkVersion(menuBook.id);
              setNotice(unlinkedNotice(menuBook.title));
              setMenuBook(null);
            }}
          />
        )}
        <SheetAction
          icon="trash-outline"
          label="Delete"
          destructive
          onPress={() => {
            setRemoveEverywhere(false);
            setTrashToo(false);
            setToDelete(menuBook);
            setMenuBook(null);
          }}
        />
      </ActionSheet>

      {edited && <BookEditDialog book={edited} visible={!!editing?.open} onClose={() => setEditing({ id: edited.id, open: false })} />}

      <Dialog visible={!!linking} title="Link as a version of…" onClose={() => setLinking(null)} footer={<DialogButtons onCancel={() => setLinking(null)} />}>
        <Text style={styles.foundText}>
          {`Pick the same book in another language or edition. ${linking?.title ?? ''} then opens with it beside, paragraph by paragraph.`}
        </Text>
        <ScrollView style={styles.linkList}>
          {sorted
            .filter((b) => linking && b.id !== linking.id)
            .map((b) => {
              const linked = !!linking?.versionGroup && b.versionGroup === linking.versionGroup;
              return (
                <TouchableOpacity
                  key={b.id}
                  style={[styles.linkRow, linked && styles.disabled]}
                  disabled={linked}
                  onPress={() => {
                    if (!linking) return;
                    linkVersions(linking.id, b.id);
                    setNotice(linkedNotice(linking.title, b.title));
                    setLinking(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: linked }}
                >
                  <BookCover book={b} width={32} />
                  <View style={styles.cardText}>
                    <Text style={styles.menuText}>{b.title}</Text>
                    <Text style={styles.meta}>
                      {[b.author, b.languages.map((l) => getFlagForLanguage(l)).join(' '), linked ? 'Already linked' : ''].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
        </ScrollView>
      </Dialog>

      <ConfirmDialog
        visible={!!toDelete && !asksInDialog(toDelete)}
        title="Delete this book?"
        message={toDelete ? `${toDelete.title} and its reading place are removed${toDelete.notHere ? ' from every device' : ' from this device'}. Words you saved from it stay.` : ''}
        confirmText="Delete"
        destructive
        onConfirm={() => {
          if (toDelete) confirmDelete(toDelete, true);
          setToDelete(null);
        }}
        onCancel={() => setToDelete(null)}
      />

      <Dialog
        visible={!!toDelete && asksInDialog(toDelete)}
        title={`Delete ${toDelete?.title ?? 'this book'}?`}
        onClose={() => setToDelete(null)}
        closeOnOutsideTap={false}
        scroll
        footer={
          <DialogButtons
            onCancel={() => setToDelete(null)}
            confirmText="Delete"
            destructive
            onConfirm={() => {
              const book = toDelete;
              setToDelete(null);
              if (book) confirmDelete(book, !inDrive(book) || removeEverywhere);
            }}
          />
        }
      >
        {!!toDelete && inDrive(toDelete) &&
          [
            { everywhere: false, title: 'Remove from this device', text: 'Stays in Drive and on your other devices. Shows here greyed, ready to download again.' },
            {
              everywhere: true,
              title: 'Delete everywhere',
              text: uploadedByApp(toDelete) ? 'Removed from every device.' : "Removed from every device and from Drive. The EPUB in your import folder stays, so it isn't imported again.",
            },
          ].map((c) => (
            <Pressable
              key={c.title}
              style={[styles.choice, removeEverywhere === c.everywhere && styles.choiceOn]}
              onPress={() => setRemoveEverywhere(c.everywhere)}
              accessibilityRole="radio"
              accessibilityState={{ checked: removeEverywhere === c.everywhere }}
            >
              <View style={[styles.dot, removeEverywhere === c.everywhere && styles.dotOn]} />
              <View style={styles.cardText}>
                <Text style={styles.bookTitle}>{c.title}</Text>
                <Text style={styles.meta}>{c.text}</Text>
              </View>
            </Pressable>
          ))}
        {!!toDelete && uploadedByApp(toDelete) && (!inDrive(toDelete) || removeEverywhere) && (
          <CheckRow
            label={`Also delete its EPUB from the Drive folder “${folderName}”`}
            hint="Off unless you tick it. The file goes to Drive's trash, where you can get it back for 30 days."
            checked={trashToo}
            onChange={setTrashToo}
          />
        )}
        <Text style={styles.meta}>Words you saved from it stay either way.</Text>
      </Dialog>
    </ScreenWrapper>
  );
}

const flagsOf = (book: Book) => book.languages.map((l) => getFlagForLanguage(l)).join(' ');

/**
 * A book in the Books grid (LYR-243): its cover with a thin read bar, with a cloud in its corner when saved to Drive,
 * then the title, the author and a menu button. Linked versions share a tile: the version read last leads, and a pill per
 * version, with its flag and % read, switches the tile to that version without opening it (LYR-535).
 */
function GridTile({ group, width, downloading, reimporting, onOpen, onMenu }: { group: Book[]; width: number; downloading: Record<string, number>; reimporting: Record<string, number>; onOpen: (book: Book) => void; onMenu: (book: Book) => void }) {
  const [picked, setPicked] = useState<string>();
  const book = shownVersion(group, picked);
  const part = downloading[book.id];
  const away = book.notHere && part === undefined;
  const progress = bookProgress(book);
  const fill = part ?? progress;
  const fade = useFadeOnSwitch(book.id);
  return (
    <View style={[styles.tile, { width }]}>
      <Pressable
        style={({ pressed }) => [styles.tileCover, pressed && styles.pressed]}
        onPress={() => onOpen(book)}
        onLongPress={() => onMenu(book)}
        accessibilityRole="button"
        accessibilityLabel={away ? `Download ${book.title}` : `Open ${book.title}`}
        accessibilityHint={group.length > 1 ? 'Opens the version shown. Hold for its menu.' : 'Opens the book. Hold for its menu.'}
      >
        {/* Every version's cover, one over another, so a switch fades between them with both already loaded */}
        <View>
          {group.map((v, i) => (
            <CoverLayer key={v.id} book={v} width={width} shown={v.id === book.id} over={i > 0} away={!!v.notHere && downloading[v.id] === undefined} />
          ))}
        </View>
        {book.driveAt && !book.notHere ? <CloudMark style={styles.tileCloud} /> : null}
        {group.length === 1 && (
          <View style={styles.tileFlag}>
            <Text style={styles.tileFlagText}>{flagsOf(book)}</Text>
          </View>
        )}
        {away ? (
          <View style={styles.tileDownload}>
            <Ionicons name="cloud-download-outline" size={16} color={Colors.text} />
            <Text style={[styles.downloadText, styles.tileDownloadText]}>{book.textBytes ? `Download\u00a0· ${formatBytes(book.textBytes).replace(' ', '\u00a0')}` : 'Download'}</Text>
          </View>
        ) : (
          (!!book.lastOpenedAt || part !== undefined) && (
            <View style={styles.tileBar}>
              <View style={[styles.barFill, styles.tileBarFill, part !== undefined && styles.downloadFill, { width: `${Math.round(fill * 100)}%` }]} />
            </View>
          )
        )}
      </Pressable>
      <View style={styles.tileUnder}>
        {reimporting[book.id] !== undefined && <ReimportBar part={reimporting[book.id]} />}
        {/* The menu sits by the title only: the level, its bar and the pills have the tile's whole width */}
        <View style={styles.tileTitleRow}>
          <View style={styles.cardText}>
            <TypedTitle title={book.title} style={styles.tileTitle} />
          </View>
          <TouchableOpacity style={styles.tileMenu} onPress={() => onMenu(book)} accessibilityRole="button" accessibilityLabel={`Menu for ${book.title}`}>
            <Ionicons name="ellipsis-vertical" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <Animated.View style={[styles.tileText, { opacity: fade }]}>
          {!!book.author && <Text style={styles.meta}>{book.author}</Text>}
          <BookRating book={book} />
        </Animated.View>
        {group.map((v) => (
          <UploadStatus key={v.id} bookId={v.id} />
        ))}
        {group.length > 1 && (
          <View style={styles.tilePills}>
            {group.map((v) => (
              <TouchableOpacity
                key={v.id}
                style={[styles.tilePill, v.id === book.id && styles.tilePillOn]}
                onPress={() => setPicked(v.id)}
                onLongPress={() => onMenu(v)}
                accessibilityRole="button"
                accessibilityState={{ selected: v.id === book.id }}
                accessibilityLabel={`Show ${v.title}`}
              >
                <Text style={styles.tilePillText}>{`${flagsOf(v)} ${reimporting[v.id] !== undefined ? 'Reimporting' : v.lastOpenedAt ? `${Math.round(bookProgress(v) * 100)}%` : 'New'}`}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const SWITCH_MS = 260;
const useNativeDriver = Platform.OS !== 'web';

/** One version's cover in a grid tile, faded in while it's the one shown (LYR-535) */
function CoverLayer({ book, width, shown, over, away }: { book: Book; width: number; shown: boolean; over: boolean; away: boolean }) {
  const opacity = useRef(new Animated.Value(shown ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: shown ? 1 : 0, duration: SWITCH_MS, useNativeDriver }).start();
  }, [shown, opacity]);
  return (
    <Animated.View style={[over && styles.coverOver, { opacity }]}>
      <View style={away && styles.awayCover}>
        <BookCover book={book} width={width} />
      </View>
    </Animated.View>
  );
}

/** An opacity that starts again from nothing each time `id` changes, not when first drawn */
function useFadeOnSwitch(id: string): Animated.Value {
  const opacity = useRef(new Animated.Value(1)).current;
  const last = useRef(id);
  useLayoutEffect(() => {
    if (last.current === id) return;
    last.current = id;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: SWITCH_MS, useNativeDriver }).start();
  }, [id, opacity]);
  return opacity;
}

/** Where a book is: its chapter and how much is read, or that it isn't opened yet */
function placeText(book: Book, progress: number, withPercent = true): string {
  if (!book.lastOpenedAt) return `Not opened yet · ${book.wordCount.toLocaleString()} words`;
  const chapter = book.chapters[book.position.chapter]?.title ?? `Chapter ${book.position.chapter + 1}`;
  return withPercent ? `${chapter} · ${Math.round(progress * 100)}% read` : chapter;
}

/** How far a book's reimport is (LYR-361), in place of its reading bar */
function ReimportBar({ part, thin }: { part: number; thin?: boolean }) {
  const percent = Math.round(part * 100);
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <Text style={styles.reimportText}>{`Reimporting… ${percent}% · opens when done`}</Text>
      <View style={[styles.bar, thin && styles.thinBar]}>
        <View style={[styles.barFill, styles.reimportFill, { width: `${percent}%` }]} />
      </View>
    </View>
  );
}

/** A book's progress bar, or its download progress, and the Download button for a book that isn't on this device */
function BookProgress({ book, part, progress, away, onOpen, thin }: { book: Book; part?: number; progress: number; away: boolean; onOpen: () => void; thin?: boolean }) {
  const bar = thin ? [styles.bar, styles.thinBar] : styles.bar;
  return (
    <>
      {part !== undefined ? (
        <>
          <Text style={styles.meta}>{`Downloading… ${Math.round(part * 100)}%`}</Text>
          <View style={bar}>
            <View style={[styles.barFill, styles.downloadFill, { width: `${Math.round(part * 100)}%` }]} />
          </View>
        </>
      ) : away && thin ? null : (
        <View style={bar}>
          <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      )}
      {away && (
        <View style={styles.downloadRow}>
          <TouchableOpacity style={styles.downloadButton} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Download ${book.title}`}>
            <Ionicons name="cloud-download-outline" size={16} color={Colors.text} />
            <Text style={styles.downloadText}>{book.textBytes ? `Download · ${formatBytes(book.textBytes)}` : 'Download'}</Text>
          </TouchableOpacity>
          <Text style={styles.meta}>Not on this device</Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  importing: { paddingBottom: 12 },
  checkButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, minHeight: 40 },
  checkText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  toast: { backgroundColor: Colors.surfaceLight, borderLeftWidth: 3, borderLeftColor: Colors.success, borderRadius: 10, padding: 10, marginBottom: 12 },
  toastText: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  away: { opacity: 0.75 },
  coverColumn: { alignItems: 'center', gap: 6 },
  downloadFill: { backgroundColor: Colors.success },
  reimportText: { fontSize: 13, color: Colors.secondary },
  reimportFill: { backgroundColor: Colors.secondary },
  downloadRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  downloadButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, minHeight: 36 },
  downloadText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  choice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: Colors.surfaceLight, borderRadius: 12, padding: 12, borderWidth: 2, borderColor: 'transparent' },
  choiceOn: { borderColor: Colors.primary },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.textSecondary, marginTop: 2 },
  dotOn: { borderWidth: 6, borderColor: Colors.primary },
  menuTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  menuText: { fontSize: 16, color: Colors.text, flexShrink: 1 },
  list: { gap: 12, paddingBottom: 40 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 60, paddingHorizontal: 24 },
  emptyText: { color: Colors.textSecondary, textAlign: 'center', fontSize: 15, lineHeight: 22 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: Colors.surface, borderRadius: 14, padding: 12 },
  pressed: { opacity: 0.8 },
  cardText: { flex: 1, gap: 4, minWidth: 0 },
  bookTitle: { fontSize: 16, fontWeight: '600', color: Colors.text },
  meta: { fontSize: 13, color: Colors.textSecondary },
  bar: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden', marginTop: 4 },
  barFill: { height: 6, backgroundColor: Colors.primary },
  viewToggle: { width: 40, height: 40, borderRadius: 10, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  tile: { gap: 6 },
  tileCover: { borderRadius: 6, overflow: 'hidden' },
  awayCover: { opacity: 0.45 },
  coverOver: { position: 'absolute', top: 0, left: 0 },
  tileText: { gap: 4 },
  tileFlag: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(15,15,26,0.8)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  tileFlagText: { fontSize: 13 },
  // Opposite the flag, on the same dark backing, so it reads on a light cover too
  tileCloud: { position: 'absolute', top: 6, left: 6, width: 26, height: 22, borderRadius: 10, backgroundColor: 'rgba(15,15,26,0.8)' },
  tileBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.55)' },
  tileBarFill: { height: 4 },
  tileDownload: { position: 'absolute', left: 8, right: 8, bottom: 10, minHeight: 36, borderRadius: 8, backgroundColor: 'rgba(15,15,26,0.85)', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6, rowGap: 4, padding: 10 },
  // Centered when a narrow cover breaks it over two lines
  tileDownloadText: { flexShrink: 1, textAlign: 'center' },
  tileUnder: { gap: 4 },
  tileTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 2 },
  tileTitle: { fontSize: 15, fontWeight: '600', color: Colors.text },
  // Takes a one-line title's height in the row, so no gap is left under a short title
  tileMenu: { width: 36, height: 36, marginRight: -8, marginTop: -6, marginBottom: -12, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  tilePills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tilePill: { minHeight: 30, minWidth: 44, paddingHorizontal: 9, borderRadius: 15, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  tilePillOn: { borderColor: Colors.primaryLight },
  tilePillText: { fontSize: 13, fontWeight: '600', color: Colors.text },
  groupTop: { minHeight: 24, justifyContent: 'center' },
  versionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: Colors.surfaceLight, borderRadius: 10, padding: 10, marginTop: 4 },
  versionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  versionTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.text },
  versionPlace: { fontSize: 13, color: Colors.textSecondary },
  thinBar: { height: 4 },
  linkList: { maxHeight: 360, marginTop: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10 },
  uploadRow: { marginTop: 12 },
  found: { backgroundColor: Colors.surfaceLight, borderRadius: 12, padding: 12, gap: 4, marginTop: 12 },
  foundTitle: { fontSize: 14, fontWeight: '600', color: Colors.text },
  foundText: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  disabled: { opacity: 0.5 },
});
