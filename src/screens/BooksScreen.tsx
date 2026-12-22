import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, TextInput as RNTextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import ScreenWrapper from '../components/ScreenWrapper';
import ModeSwitch from '../components/ModeSwitch';
import BookCover from '../components/BookCover';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsWide } from '../hooks/useLayout';
import { bookColumns, BOOK_COLUMN_GAP, GRID_GAP, gridColumns, gridTileWidth } from '../utils/books/columns';
import { useBooksView } from '../utils/books/booksView';
import { useBackToQuit } from '../hooks/useBackToQuit';
import ConfirmDialog from '../components/ConfirmDialog';
import LanguageSelect from '../components/LanguageSelect';
import { Text } from '../components/Text';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { bookProgress, useBooks } from '../store/useBooks';
import { pickBookFile } from '../services/bookText';
import { rebuildBook } from '../services/rebuildBook';
import { countBookWords, EpubError, hashBytes, parseEpub, type ParsedBook } from '../utils/books/epub';
import { libraryGroups, versionsOf } from '../utils/books/versions';
import type { Book } from '../types';
import { checkImportFolder, deleteBookFromDrive, downloadBook, driveAvailable, prepareDrive, saveBooksToDrive, useDriveBooks } from '../services/driveBooks';
import { useSyncStatus } from '../services/sync/cloudSync';
import { formatBytes } from '../utils/books/driveBooks';

interface PendingImport {
  fileName: string;
  size: number;
  parsed: ParsedBook;
  fileHash: string;
  title: string;
  author: string;
  language: string;
}

/** A book on this device whose text is in Drive: deleting it asks whether to keep it elsewhere (LYR-219) */
const inDrive = (book: Book) => !!book.driveAt && !book.notHere;

const formatKb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024)).toLocaleString()} KB`;

/**
 * Books mode's list of books (LYR-187): import an EPUB, open one in the reader, hold one for its menu (cover,
 * linking versions of the same book, LYR-217, and delete). Linked versions share one card with a row each (LYR-241).
 */
export default function BooksScreen() {
  const navigation = useNavigation<any>();
  // Back on the Books list asks to quit, as on Songs, instead of falling back to Songs mode (LYR-214)
  useBackToQuit();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  // Width of the list area, so the columns follow the room beside the sidebar and right panel (LYR-242)
  const [listWidth, setListWidth] = useState(0);
  // List of cards, or a grid of covers (LYR-243), remembered on this device
  const view = useBooksView((s) => s.view);
  const setView = useBooksView((s) => s.setView);
  const grid = view === 'grid';
  const columns = grid ? gridColumns(listWidth) : bookColumns(listWidth, wide);
  const tileWidth = gridTileWidth(listWidth, columns);
  const books = useBooks((s) => s.books);
  const addBook = useBooks((s) => s.addBook);
  const openBook = useBooks((s) => s.openBook);
  const deleteBook = useBooks((s) => s.deleteBook);
  const setCover = useBooks((s) => s.setCover);
  const linkVersions = useBooks((s) => s.linkVersions);
  const unlinkVersion = useBooks((s) => s.unlinkVersion);
  // The book being linked as a version of another one picked from the list (LYR-217)
  const [linking, setLinking] = useState<Book | null>(null);
  const removeFromDevice = useBooks((s) => s.removeFromDevice);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Book | null>(null);
  // The book whose long-press menu is open
  const [menuBook, setMenuBook] = useState<Book | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Books on Google Drive (LYR-219)
  const signedIn = useSyncStatus((s) => !!s.user);
  const driveSettings = useDriveBooks((s) => s.settings);
  const downloading = useDriveBooks((s) => s.downloading);
  const checking = useDriveBooks((s) => s.checking);
  const imported = useDriveBooks((s) => s.imported);
  const driveError = useDriveBooks((s) => s.error);
  const [removeEverywhere, setRemoveEverywhere] = useState(false);
  useEffect(() => prepareDrive(), []);
  const canCheckFolder = signedIn && !!driveSettings.folder && driveAvailable();

  const sorted = useMemo(
    () => [...books].filter((b) => !b.archivedAt).sort((a, b) => (b.lastOpenedAt ?? b.importedAt) - (a.lastOpenedAt ?? a.importedAt)),
    [books],
  );
  // One card per book, its linked versions together (LYR-241)
  const groups = useMemo(() => libraryGroups(books), [books]);

  const startImport = async () => {
    setError(null);
    try {
      const file = await pickBookFile();
      if (!file) return;
      setBusy(true);
      // Let the spinner draw before the parse holds the thread
      await new Promise((resolve) => setTimeout(resolve, 30));
      const parsed = parseEpub(file.data);
      setPending({
        fileName: file.name,
        size: file.data.length,
        parsed,
        fileHash: hashBytes(file.data),
        title: parsed.title,
        author: parsed.author ?? '',
        language: parsed.language ?? '',
      });
    } catch (e) {
      setError(e instanceof EpubError ? e.message : `This file couldn't be read: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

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
      if (!cover) return setError('This EPUB has no cover picture.');
      await setCover(book.id, cover);
      void saveBooksToDrive();
      setNotice(`Cover updated for ${book.title}`);
    } catch (e) {
      setError(e instanceof EpubError ? e.message : `This file couldn't be read: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  // Reimport (LYR-227): picks the book's EPUB again and rebuilds its text with today's import, keeping the book
  // itself (title, languages, cover, linked versions), its reading place and the word contexts saved from it
  const reimport = async (book: Book) => {
    setMenuBook(null);
    setError(null);
    setNotice(null);
    try {
      const file = await pickBookFile();
      if (!file) return;
      setBusy(true);
      await new Promise((resolve) => setTimeout(resolve, 30));
      const parsed = parseEpub(file.data);
      const changed = await rebuildBook(book.id, parsed, hashBytes(file.data));
      void saveBooksToDrive();
      setNotice(
        changed
          ? `${book.title} rebuilt from ${file.name}: ${parsed.chapters.length} chapters`
          : `${book.title} is already up to date with ${file.name}`,
      );
    } catch (e) {
      setError(e instanceof EpubError ? e.message : `This file couldn't be read: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const open = async (book: Book) => {
    // A book from another device downloads first, then opens at its synced place
    if (book.notHere && !(await downloadBook(book.id))) return;
    openBook(book.id);
    navigation.navigate('Read', { bookId: book.id });
  };

  const finishImport = async () => {
    if (!pending || !pending.language) return;
    setBusy(true);
    try {
      const same = books.find((b) => b.fileHash === pending.fileHash);
      // The same file again: its chapters are rebuilt (LYR-227), and it stays the same book
      if (same) await rebuildBook(same.id, pending.parsed);
      const book =
        same ??
        (await addBook(pending.parsed, {
          title: pending.title,
          author: pending.author,
          languages: [pending.language],
          fileHash: pending.fileHash,
        }));
      setPending(null);
      void saveBooksToDrive();
      void open(book);
    } catch (e) {
      setError(`The book couldn't be saved: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const stats = pending ? countBookWords(pending.parsed.chapters) : null;

  return (
    <ScreenWrapper>
      <ModeSwitch current="books" />
      <View style={styles.titleRow}>
        <Text style={styles.title}>Books</Text>
        {canCheckFolder && (
          <TouchableOpacity
            style={styles.checkButton}
            onPress={() => {
              setNotice(null);
              void checkImportFolder().then((titles) => {
                if (titles.length === 0) setNotice(`No new books in ${driveSettings.folder?.name ?? 'the Drive folder'}`);
              });
            }}
            disabled={checking}
            accessibilityRole="button"
            accessibilityLabel="Check the Drive folder for new books"
          >
            {checking ? <ActivityIndicator size="small" color={Colors.text} /> : <Ionicons name="file-tray-outline" size={18} color={Colors.text} />}
            <Text style={styles.checkText}>Check folder</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.importButton} onPress={startImport} disabled={busy} accessibilityRole="button">
          {busy && !pending ? <ActivityIndicator size="small" color={Colors.primaryLight} /> : <Ionicons name="push-outline" size={18} color={Colors.primaryLight} />}
          <Text style={styles.importText}>{wide ? 'Import EPUB' : 'Import'}</Text>
        </TouchableOpacity>
        <View style={styles.viewSwitch} accessibilityRole="radiogroup" accessibilityLabel="Show books as">
          {(
            [
              ['list', 'list-outline', 'List'],
              ['grid', 'grid-outline', 'Grid'],
            ] as const
          ).map(([v, icon, label]) => (
            <TouchableOpacity
              key={v}
              style={[styles.viewButton, view === v && styles.viewButtonOn]}
              onPress={() => setView(v)}
              accessibilityRole="radio"
              accessibilityState={{ checked: view === v }}
              accessibilityLabel={label}
            >
              <Ionicons name={icon} size={18} color={view === v ? Colors.text : Colors.textSecondary} />
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {(error || driveError) && <Text style={styles.error}>{error ?? driveError}</Text>}
      {imported && imported.length > 0 && (
        <Pressable style={styles.toast} onPress={() => useDriveBooks.setState({ imported: null })} accessibilityRole="button" accessibilityHint="Hides this line">
          <Text style={styles.toastText}>{`${imported.length} new ${imported.length === 1 ? 'book' : 'books'} from ${driveSettings.folder?.name ?? 'Drive'}: ${imported.join(', ')}`}</Text>
        </Pressable>
      )}
      {notice && <Text style={styles.notice}>{notice}</Text>}

      <FlatList
        key={`${view}-${columns}`}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: grid ? GRID_GAP : BOOK_COLUMN_GAP } : undefined}
        onLayout={(e) => setListWidth(e.nativeEvent.layout.width)}
        data={groups}
        keyExtractor={(g) => g[0].versionGroup ?? g[0].id}
        contentContainerStyle={[styles.list, { paddingBottom: 40 + insets.bottom }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="library-outline" size={40} color={Colors.textMuted} />
            <Text style={styles.emptyText}>No books yet. Import an EPUB to read it with colors, IPA and meanings, like a song in Learn.</Text>
          </View>
        }
        renderItem={({ item: group }) => {
          const [first] = group;
          if (grid)
            return (
              <GridTile
                group={group}
                width={tileWidth}
                part={downloading[first.id]}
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
            return (
              <Pressable
                style={({ pressed }) => [styles.card, columnStyle, away && styles.away, pressed && styles.pressed]}
                onPress={() => void open(item)}
                onLongPress={() => setMenuBook(item)}
                accessibilityRole="button"
                accessibilityHint="Opens the book. Hold for its menu: cover, versions and delete."
              >
                <BookCover book={item} />
                <View style={styles.cardText}>
                  <Text style={styles.bookTitle}>{item.title}</Text>
                  <Text style={styles.meta}>
                    {[item.author, item.languages.map((l) => getFlagForLanguage(l)).join(' '), 'EPUB'].filter(Boolean).join(' · ')}
                    {item.driveAt && !item.notHere ? <Text style={styles.saved}>{' · ☁ saved'}</Text> : null}
                  </Text>
                  <Text style={styles.meta}>{placeText(item, progress)}</Text>
                  <BookProgress book={item} part={part} progress={progress} away={!!away} onOpen={() => void open(item)} />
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
                      <BookCover book={v} width={36} />
                      <View style={styles.cardText}>
                        <View style={styles.versionHead}>
                          <Text style={styles.versionTitle}>
                            {`${v.languages.map((l) => getFlagForLanguage(l)).join(' ')} ${v.title}`}
                            {v.driveAt && !v.notHere ? <Text style={styles.saved} accessibilityLabel="saved to Drive">{' ☁'}</Text> : null}
                          </Text>
                          {!!v.lastOpenedAt && <Text style={styles.meta}>{`${Math.round(progress * 100)}%`}</Text>}
                        </View>
                        <Text style={styles.versionPlace}>{placeText(v, progress, false)}</Text>
                        <BookProgress book={v} part={part} progress={progress} away={!!away} onOpen={() => void open(v)} thin />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        }}
      />

      <Modal visible={!!pending} transparent animationType="fade" onRequestClose={() => setPending(null)}>
        <View style={styles.overlay}>
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
            <Text style={styles.sheetTitle}>Import a book</Text>
            {pending && (
              <>
                <Text style={styles.meta}>{`${pending.fileName} · ${formatKb(pending.size)}`}</Text>
                <Text style={styles.label}>Title</Text>
                <RNTextInput
                  style={styles.input}
                  value={pending.title}
                  onChangeText={(title) => setPending({ ...pending, title })}
                  accessibilityLabel="Title"
                />
                <Text style={styles.label}>Author</Text>
                <RNTextInput
                  style={styles.input}
                  value={pending.author}
                  onChangeText={(author) => setPending({ ...pending, author })}
                  accessibilityLabel="Author"
                />
                <Text style={styles.label}>Language{pending.parsed.language ? ' (from the book)' : ''}</Text>
                <LanguageSelect value={pending.language} onValueChange={(language) => setPending({ ...pending, language })} />
                {stats && (
                  <View style={styles.found}>
                    <Text style={styles.foundTitle}>Found</Text>
                    <Text style={styles.foundText}>
                      {`${pending.parsed.chapters.length} chapters · ${stats.sentences.toLocaleString()} sentences · ${stats.words.toLocaleString()} words`}
                    </Text>
                  </View>
                )}
                {books.some((b) => b.fileHash === pending.fileHash) && (
                  <Text style={styles.foundText}>This book is already in your books: its chapters are updated from this file, and it opens where you left off.</Text>
                )}
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.cancel} onPress={() => setPending(null)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.confirm, (!pending.language || busy) && styles.disabled]}
                    onPress={finishImport}
                    disabled={!pending.language || busy}
                  >
                    {busy ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.confirmText}>{books.some((b) => b.fileHash === pending.fileHash) ? 'Update and open' : 'Import and open'}</Text>}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={!!menuBook} transparent animationType="fade" onRequestClose={() => setMenuBook(null)}>
        <Pressable style={styles.overlay} onPress={() => setMenuBook(null)} accessibilityLabel="Close menu">
          <View style={styles.menu}>
            <Text style={styles.sheetTitle}>{menuBook?.title}</Text>
            <TouchableOpacity style={styles.menuRow} onPress={() => menuBook && changeCover(menuBook)} accessibilityRole="button">
              <Ionicons name="image-outline" size={20} color={Colors.text} />
              <Text style={styles.menuText}>Change cover from an EPUB</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.menuRow} onPress={() => menuBook && reimport(menuBook)} accessibilityRole="button">
              <Ionicons name="refresh-outline" size={20} color={Colors.text} />
              <Text style={styles.menuText}>Reimport from its EPUB</Text>
            </TouchableOpacity>
            {sorted.length > 1 && (
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  setLinking(menuBook);
                  setMenuBook(null);
                }}
                accessibilityRole="button"
              >
                <Ionicons name="link-outline" size={20} color={Colors.text} />
                <Text style={styles.menuText}>Link another version…</Text>
              </TouchableOpacity>
            )}
            {!!menuBook && versionsOf(books, menuBook.id).length > 0 && (
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  unlinkVersion(menuBook.id);
                  setNotice(`${menuBook.title} is no longer linked to its other versions and has its own card again`);
                  setMenuBook(null);
                }}
                accessibilityRole="button"
              >
                <Ionicons name="unlink-outline" size={20} color={Colors.text} />
                <Text style={styles.menuText}>Unlink: show as its own card</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setRemoveEverywhere(false);
                setToDelete(menuBook);
                setMenuBook(null);
              }}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={20} color={Colors.danger} />
              <Text style={[styles.menuText, { color: Colors.danger }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={!!linking} transparent animationType="fade" onRequestClose={() => setLinking(null)}>
        <Pressable style={styles.overlay} onPress={() => setLinking(null)} accessibilityLabel="Close">
          <Pressable style={styles.menu} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Link as a version of…</Text>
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
                        setNotice(`${linking.title} and ${b.title} are linked as versions`);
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
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancel} onPress={() => setLinking(null)} accessibilityRole="button">
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmDialog
        visible={!!toDelete && !inDrive(toDelete)}
        title="Delete this book?"
        message={toDelete ? `${toDelete.title} and its reading place are removed${toDelete.notHere ? ' from every device' : ' from this device'}. Words you saved from it stay.` : ''}
        confirmText="Delete"
        destructive
        onConfirm={() => {
          if (toDelete) void deleteBook(toDelete.id);
          // A book from another device is deleted everywhere, with its Drive files
          if (toDelete?.driveAt) void deleteBookFromDrive(toDelete.id);
          setToDelete(null);
        }}
        onCancel={() => setToDelete(null)}
      />

      <Modal visible={!!toDelete && inDrive(toDelete)} transparent animationType="fade" onRequestClose={() => setToDelete(null)}>
        <View style={styles.overlay}>
          <View style={styles.menu}>
            <Text style={styles.sheetTitle}>{`Delete ${toDelete?.title ?? 'this book'}?`}</Text>
            {[
              { everywhere: false, title: 'Remove from this device', text: 'Stays in Drive and on your other devices. Shows here greyed, ready to download again.' },
              { everywhere: true, title: 'Delete everywhere', text: "Removed from every device and from Drive. The EPUB in your import folder stays, so it isn't imported again." },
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
            <Text style={styles.meta}>Words you saved from it stay either way.</Text>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancel} onPress={() => setToDelete(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancel}
                onPress={() => {
                  const book = toDelete;
                  setToDelete(null);
                  if (!book) return;
                  if (removeEverywhere) {
                    void deleteBook(book.id);
                    void deleteBookFromDrive(book.id);
                  } else void removeFromDevice(book.id);
                }}
                accessibilityRole="button"
              >
                <Text style={[styles.cancelText, { color: Colors.danger, fontWeight: '600' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenWrapper>
  );
}

const flagsOf = (book: Book) => book.languages.map((l) => getFlagForLanguage(l)).join(' ');

/**
 * A book in the Books grid (LYR-243): its cover with a thin read bar, then the title (with a cloud when saved to
 * Drive), the author and a menu button. Linked versions share a tile: the version read last leads, and a pill per
 * version, with its flag and % read, opens that version.
 */
function GridTile({ group, width, part, onOpen, onMenu }: { group: Book[]; width: number; part?: number; onOpen: (book: Book) => void; onMenu: (book: Book) => void }) {
  const [book] = group;
  const away = book.notHere && part === undefined;
  const progress = bookProgress(book);
  const fill = part ?? progress;
  return (
    <View style={[styles.tile, { width }]}>
      <Pressable
        style={({ pressed }) => [styles.tileCover, pressed && styles.pressed]}
        onPress={() => onOpen(book)}
        onLongPress={() => onMenu(book)}
        accessibilityRole="button"
        accessibilityLabel={away ? `Download ${book.title}` : `Open ${book.title}`}
        accessibilityHint={group.length > 1 ? 'Opens the version you read last. Hold for its menu.' : 'Opens the book. Hold for its menu.'}
      >
        <View style={away && styles.awayCover}>
          <BookCover book={book} width={width} />
        </View>
        {group.length === 1 && (
          <View style={styles.tileFlag}>
            <Text style={styles.tileFlagText}>{flagsOf(book)}</Text>
          </View>
        )}
        {away ? (
          <View style={styles.tileDownload}>
            <Ionicons name="cloud-download-outline" size={16} color={Colors.text} />
            <Text style={styles.downloadText}>{book.textBytes ? `Download · ${formatBytes(book.textBytes)}` : 'Download'}</Text>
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
        <View style={styles.cardText}>
          <Text style={styles.tileTitle}>
            {book.title}
            {book.driveAt && !book.notHere ? <Text style={styles.saved} accessibilityLabel="saved to Drive">{' ☁'}</Text> : null}
          </Text>
          {!!book.author && <Text style={styles.meta}>{book.author}</Text>}
          {group.length > 1 && (
            <View style={styles.tilePills}>
              {group.map((v, i) => (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.tilePill, i === 0 && styles.tilePillOn]}
                  onPress={() => onOpen(v)}
                  onLongPress={() => onMenu(v)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${v.title}`}
                >
                  <Text style={styles.tilePillText}>{`${flagsOf(v)} ${v.lastOpenedAt ? `${Math.round(bookProgress(v) * 100)}%` : 'New'}`}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
        <TouchableOpacity style={styles.tileMenu} onPress={() => onMenu(book)} accessibilityRole="button" accessibilityLabel={`Menu for ${book.title}`}>
          <Ionicons name="ellipsis-vertical" size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

/** Where a book is: its chapter and how much is read, or that it isn't opened yet */
function placeText(book: Book, progress: number, withPercent = true): string {
  if (!book.lastOpenedAt) return `Not opened yet · ${book.wordCount.toLocaleString()} words`;
  const chapter = book.chapters[book.position.chapter]?.title ?? `Chapter ${book.position.chapter + 1}`;
  return withPercent ? `${chapter} · ${Math.round(progress * 100)}% read` : chapter;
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
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  // An upload icon and text with no fill or outline (LYR-241)
  importButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 8, minHeight: 40 },
  importText: { color: Colors.primaryLight, fontWeight: '600', fontSize: 14 },
  checkButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, minHeight: 40 },
  checkText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  toast: { backgroundColor: Colors.surfaceLight, borderLeftWidth: 3, borderLeftColor: Colors.success, borderRadius: 10, padding: 10, marginBottom: 12 },
  toastText: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  away: { opacity: 0.75 },
  saved: { color: Colors.success },
  downloadFill: { backgroundColor: Colors.success },
  downloadRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  downloadButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, minHeight: 36 },
  downloadText: { color: Colors.text, fontWeight: '600', fontSize: 14 },
  choice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: Colors.surfaceLight, borderRadius: 12, padding: 12, borderWidth: 2, borderColor: 'transparent' },
  choiceOn: { borderColor: Colors.primary },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.textSecondary, marginTop: 2 },
  dotOn: { borderWidth: 6, borderColor: Colors.primary },
  notice: { color: Colors.success, marginBottom: 12, fontSize: 14 },
  menu: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 16, padding: 12, gap: 4 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 8 },
  menuText: { fontSize: 16, color: Colors.text, flexShrink: 1 },
  error: { color: Colors.danger, marginBottom: 12, fontSize: 14 },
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
  viewSwitch: { flexDirection: 'row', backgroundColor: Colors.surface, borderRadius: 10, padding: 3, gap: 2 },
  viewButton: { width: 40, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  viewButtonOn: { backgroundColor: Colors.surfaceLight },
  tile: { gap: 6 },
  tileCover: { borderRadius: 6, overflow: 'hidden' },
  awayCover: { opacity: 0.45 },
  tileFlag: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(15,15,26,0.8)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  tileFlagText: { fontSize: 13 },
  tileBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.55)' },
  tileBarFill: { height: 4 },
  tileDownload: { position: 'absolute', left: 8, right: 8, bottom: 10, minHeight: 36, borderRadius: 8, backgroundColor: 'rgba(15,15,26,0.85)', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6 },
  tileUnder: { flexDirection: 'row', alignItems: 'flex-start', gap: 2 },
  tileTitle: { fontSize: 15, fontWeight: '600', color: Colors.text },
  tileMenu: { width: 36, height: 36, marginRight: -8, marginTop: -6, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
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
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '90%', width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 16 },
  sheetContent: { padding: 20, gap: 8 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  label: { fontSize: 13, color: Colors.textSecondary, marginTop: 8 },
  input: { backgroundColor: Colors.surfaceLight, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, color: Colors.text, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  found: { backgroundColor: Colors.surfaceLight, borderRadius: 12, padding: 12, gap: 4, marginTop: 12 },
  foundTitle: { fontSize: 14, fontWeight: '600', color: Colors.text },
  foundText: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancel: { paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  cancelText: { color: Colors.textSecondary, fontSize: 15 },
  confirm: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  confirmText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  disabled: { opacity: 0.5 },
});
