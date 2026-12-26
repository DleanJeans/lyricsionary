import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { adoptOrphanedContexts } from './adoptContexts';
import { resumeUploads } from './driveUpload';
import { alreadyImported, rebuildBook } from './rebuildBook';
import { useBooks } from '../store/useBooks';
import type { Book, BookText } from '../types';
import { loadBookText, saveBookText } from './bookText';
import { loadBookCover, saveBookCover } from './bookCover';
import { rememberBookCover } from '../hooks/useBookCover';
import { shrinkCover } from './coverShrink';
import { persist, noteLoaded, noteLoadFailed } from './storageWrites';
import { useSyncStatus } from './sync/cloudSync';
import { canUseDrive, driveToken, forgetDriveToken, prepareDriveAuth } from './driveAuth';
import { deleteFile, DriveError, fileExists, listAppFiles, listFiles, readFileBytes, readFileText, saveAppFile, type DriveFile } from './drive';
import { countBookWords, hashBytes, parseEpub } from '../utils/books/epub';
import { chapterList } from '../utils/books/remap';
import {
  APPDATA_SCOPE, coverFileName, DRIVE_SEEN_KEY, DRIVE_SETTINGS_KEY, driveWork, foldersQuery, inboxQuery, needsSaving, newInboxFiles,
  READONLY_SCOPE, readDriveSettings, scopesFor, textFileName, type DriveBooksSettings,
} from '../utils/books/driveBooks';

/**
 * Books on Google Drive (LYR-219). Each book's text and cover are files in the app's hidden Drive folder, so a
 * device the books list synced to (cloud sync, 'book' records) can download them; EPUBs dropped into an
 * import folder are imported when the app opens. Everything here waits for a sign-in, and does nothing in a
 * build that can't get a Drive token, so books simply stay on the device.
 */

/** Books deleted everywhere whose Drive files couldn't go yet (no token then): only about this device */
const PENDING_DELETES_KEY = '@lyricsionary_drive_pending_deletes';
/** Coming back to the app after this long checks the import folder again */
const RECHECK_MS = 10 * 60_000;

interface DriveBooksStatus {
  settings: DriveBooksSettings;
  loaded: boolean;
  /** Drive is on but this device has no token for it right now: Settings shows "Allow Drive" */
  needsAllow: boolean;
  saving: boolean;
  checking: boolean;
  /** Books downloading, by id, 0 to 1 */
  downloading: Record<string, number>;
  lastSavedAt: number | null;
  lastCheckedAt: number | null;
  /** EPUBs in the import folder at the last check */
  folderCount: number | null;
  /** What the last folder check brought, for a line on the Books screen */
  imported: string[] | null;
  error: string | null;
}

export const useDriveBooks = create<DriveBooksStatus>(() => ({
  settings: { keep: false },
  loaded: false,
  needsAllow: false,
  saving: false,
  checking: false,
  downloading: {},
  lastSavedAt: null,
  lastCheckedAt: null,
  folderCount: null,
  imported: null,
  error: null,
}));

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function loadDriveSettings(): Promise<DriveBooksSettings> {
  const settings = readDriveSettings(await AsyncStorage.getItem(DRIVE_SETTINGS_KEY).then(
    (json) => {
      noteLoaded(DRIVE_SETTINGS_KEY);
      return json;
    },
    () => {
      noteLoadFailed(DRIVE_SETTINGS_KEY);
      return null;
    },
  ));
  useDriveBooks.setState({ settings, loaded: true });
  return settings;
}

function saveSettings(settings: DriveBooksSettings) {
  useDriveBooks.setState({ settings });
  void persist(DRIVE_SETTINGS_KEY, JSON.stringify(settings));
}

/** Whether Drive can be used here at all: this build can get tokens and someone is signed in */
export const driveAvailable = () => canUseDrive() && !!useSyncStatus.getState().user;

/**
 * Runs work with a Drive token, once more with a fresh one if Drive turned the first down. No token: null,
 * and Settings shows "Allow Drive" while Drive is on.
 */
export async function withToken<T>(scopes: string[], interactive: boolean, work: (token: string) => Promise<T>): Promise<T | null> {
  if (!driveAvailable()) return null;
  const email = useSyncStatus.getState().user?.email;
  let token = await driveToken(scopes, { interactive, email });
  if (!token) {
    useDriveBooks.setState({ needsAllow: true });
    return null;
  }
  useDriveBooks.setState({ needsAllow: false });
  try {
    return await work(token);
  } catch (e) {
    if (!(e instanceof DriveError && e.status === 401)) throw e;
    await forgetDriveToken(token);
    token = await driveToken(scopes, { interactive, email });
    if (!token) {
      useDriveBooks.setState({ needsAllow: true });
      return null;
    }
    return work(token);
  }
}

/** Loads Google's web script ahead, so a click's Allow opens at once */
export const prepareDrive = () => void prepareDriveAuth().catch(() => {});

/** Turns keeping books in Drive on (Google asks to allow the app's Drive folder) or off */
export async function setKeepInDrive(keep: boolean): Promise<boolean> {
  const { settings } = useDriveBooks.getState();
  if (!keep) {
    saveSettings({ ...settings, keep: false });
    useDriveBooks.setState({ needsAllow: false, error: null });
    return true;
  }
  useDriveBooks.setState({ error: null });
  const allowed = await withToken([APPDATA_SCOPE], true, async () => true).catch((e) => {
    useDriveBooks.setState({ error: message(e) });
    return null;
  });
  if (!allowed) {
    useDriveBooks.setState({ error: useDriveBooks.getState().error ?? "Google Drive wasn't allowed, so books stay on this device." });
    return false;
  }
  saveSettings({ ...settings, keep: true });
  void saveBooksToDrive();
  return true;
}

/** From a click: asks Google again for what Drive needs (on the web a token lasts about an hour), then catches up */
export async function allowDrive(): Promise<void> {
  const settings = useDriveBooks.getState().settings;
  const ok = await withToken(scopesFor(settings), true, async () => true).catch(() => null);
  if (!ok) return;
  if (settings.keep) await saveBooksToDrive();
  refreshed.clear();
  await refreshRebuiltBooks();
  await shrinkDriveCovers();
  await resumeUploads({ interactive: true });
  if (settings.folder) await checkImportFolder();
}

let saving: Promise<void> | null = null;
/** Asked for while a save ran: a book finished since (LYR-361), so it runs once more */
let saveAgain = false;

/** Sends every book's text and cover that Drive doesn't have yet, and deletes what waits to be deleted */
export function saveBooksToDrive({ interactive = false }: { interactive?: boolean } = {}): Promise<void> {
  if (saving) saveAgain = true;
  saving ??= (async () => {
    if (!useDriveBooks.getState().settings.keep) return;
    await useBooks.getState().loadBooks();
    const pendingDeletes = await readPendingDeletes();
    const todo = useBooks.getState().books.filter(needsSaving);
    if (todo.length === 0 && pendingDeletes.length === 0) return;
    useDriveBooks.setState({ saving: true, error: null });
    try {
      await withToken([APPDATA_SCOPE], interactive, async (token) => {
        const files = await listAppFiles(token);
        const byName = new Map(files.map((f) => [f.name, f]));
        for (const id of pendingDeletes) await deleteBookFiles(token, byName, id);
        await writePendingDeletes([]);
        for (const book of todo) await saveBook(token, byName, book);
        useDriveBooks.setState({ lastSavedAt: Date.now() });
      });
    } catch (e) {
      useDriveBooks.setState({ error: `Saving books to Drive failed: ${message(e)}` });
    } finally {
      useDriveBooks.setState({ saving: false });
    }
  })().finally(() => {
    saving = null;
    if (saveAgain) {
      saveAgain = false;
      void saveBooksToDrive({ interactive });
    }
  });
  return saving;
}

async function saveBook(token: string, byName: Map<string, DriveFile>, book: Book): Promise<void> {
  const work = driveWork(book);
  const updates: Partial<Book> = {};
  if (work.text) {
    // From before the text is read: one rebuilt while this uploads goes again (LYR-442)
    const readAt = Date.now();
    const text = await loadBookText(book.id);
    // No text here: nothing to send (it may be on its way from another device)
    if (!text) return;
    const json = JSON.stringify(text);
    const saved = await saveAppFile(token, textFileName(book.id), json, 'application/json', byName.get(textFileName(book.id))?.id);
    byName.set(saved.name ?? textFileName(book.id), saved);
    updates.driveAt = readAt;
    updates.textBytes = Number(saved.size) || json.length;
  }
  if (work.cover) {
    const cover = book.cover ?? (await loadBookCover(book.id));
    if (cover) {
      const saved = await saveAppFile(token, coverFileName(book.id), cover, 'text/plain', byName.get(coverFileName(book.id))?.id);
      byName.set(saved.name ?? coverFileName(book.id), saved);
    }
    updates.driveCoverAt = book.coverAt ?? 0;
  }
  useBooks.getState().patchBook(book.id, updates);
}

async function deleteBookFiles(token: string, byName: Map<string, DriveFile>, bookId: string) {
  for (const name of [textFileName(bookId), coverFileName(bookId)]) {
    const file = byName.get(name);
    if (file) await deleteFile(token, file.id);
    byName.delete(name);
  }
}

async function readPendingDeletes(): Promise<string[]> {
  try {
    const json = await AsyncStorage.getItem(PENDING_DELETES_KEY);
    const ids: unknown = json ? JSON.parse(json) : [];
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

const writePendingDeletes = (ids: string[]) => AsyncStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(ids)).catch(() => {});

/** A book deleted everywhere: its Drive files go now, or with the next save when there's no token */
export async function deleteBookFromDrive(bookId: string): Promise<void> {
  const done = await withToken([APPDATA_SCOPE], false, async (token) => {
    const byName = new Map((await listAppFiles(token)).map((f) => [f.name, f]));
    await deleteBookFiles(token, byName, bookId);
    return true;
  }).catch(() => null);
  if (!done) await writePendingDeletes([...new Set([...(await readPendingDeletes()), bookId])]);
}

const setDownloading = (id: string, part: number | null) => {
  const downloading = { ...useDriveBooks.getState().downloading };
  if (part === null) delete downloading[id];
  else downloading[id] = part;
  useDriveBooks.setState({ downloading });
};

/** The new texts already asked for without a click, by book and when Drive got them, so each sync doesn't ask again */
const refreshed = new Set<string>();

/**
 * Books imported again on another device whose old text is still here (LYR-442): their new text, with its
 * formatting, comes by itself. Never asks Google: without a token (often on the web) the book waits for a click.
 */
export async function refreshRebuiltBooks(): Promise<void> {
  for (const book of useBooks.getState().books) {
    if (!book.notHere || !canRefresh(book)) continue;
    // Never downloaded here, or removed from this device: not wanted here
    if (!(await loadBookText(book.id).catch(() => null))) continue;
    if (!(await driveToken([APPDATA_SCOPE], { interactive: false, email: useSyncStatus.getState().user?.email }).catch(() => null))) return;
    refreshed.add(refreshKey(book));
    await downloadBook(book.id, { interactive: false });
  }
}

const refreshKey = (book: Book) => `${book.id}:${book.driveAt}`;
/** Drive has the book's newest text, and it wasn't tried yet */
const canRefresh = (book: Book) => driveAvailable() && !!book.driveAt && (book.textAt ?? 0) <= book.driveAt && !refreshed.has(refreshKey(book));

/** Set once books with a lost reimport were looked for; only about this device */
export const DRIVE_RESTAMPED_KEY = '@lyricsionary_drive_texts_restamped';
/** When EPUB formatting shipped (LYR-358): a text saying it's from before can't have any */
const FORMATTING_SINCE = Date.UTC(2026, 11, 24, 18, 0);

/**
 * A reimport another device's older record had overwritten (before LYR-442): the text here has formatting, but its
 * record says it's from before there was any, so Drive never got it. Once, such a text counts as rebuilt now.
 */
export async function restampLostReimports(): Promise<void> {
  if (await AsyncStorage.getItem(DRIVE_RESTAMPED_KEY)) return;
  for (const { id, notHere, driveAt, textAt, importedAt } of useBooks.getState().books) {
    if (notHere || !driveAt || Math.max(textAt ?? 0, importedAt) >= FORMATTING_SINCE) continue;
    const text = await loadBookText(id).catch(() => null);
    if (!text?.chapters.some((c) => c.styles?.length)) continue;
    const position = useBooks.getState().books.find((b) => b.id === id)?.position ?? { chapter: 0, paragraph: 0 };
    const chapter = Math.min(position.chapter, text.chapters.length - 1);
    useBooks.getState().updateBook(id, {
      textAt: Date.now(),
      chapters: chapterList(text.chapters),
      wordCount: countBookWords(text.chapters).words,
      position: { chapter, paragraph: Math.min(position.paragraph, Math.max(0, text.chapters[chapter].paragraphs.length - 1)) },
    });
  }
  await AsyncStorage.setItem(DRIVE_RESTAMPED_KEY, '1');
}

/** Brings a book's text and cover from Drive to this device (the Download button) */
export async function downloadBook(bookId: string, { interactive = true }: { interactive?: boolean } = {}): Promise<boolean> {
  if (useDriveBooks.getState().downloading[bookId] !== undefined) return false;
  setDownloading(bookId, 0);
  useDriveBooks.setState({ error: null });
  try {
    const done = await withToken([APPDATA_SCOPE], interactive, async (token) => {
      const files = await listAppFiles(token);
      const text = files.find((f) => f.name === textFileName(bookId));
      if (!text) throw new Error("This book's text isn't in Drive yet. Open the app on the device it came from to save it.");
      const book = useBooks.getState().books.find((b) => b.id === bookId);
      // Its chapters were rebuilt on another device (LYR-227) and that text isn't saved yet: the old one wouldn't match
      if (book && (book.textAt ?? 0) > (book.driveAt ?? 0)) {
        throw new Error("This book's new chapters aren't in Drive yet. Open the app on the device where it was imported again to save them.");
      }
      setDownloading(bookId, 0.2);
      const json = await readFileText(token, text.id);
      setDownloading(bookId, 0.8);
      await saveBookText({ ...JSON.parse(json), bookId });
      await fetchCover(token, files, bookId);
      useBooks.getState().patchBook(bookId, { notHere: false });
      void adoptOrphanedContexts();
      return true;
    });
    // The click's token brings the other books' new texts too
    if (done && interactive) void refreshRebuiltBooks();
    if (!done) useDriveBooks.setState({ error: "Google Drive wasn't allowed, so the book couldn't download." });
    return !!done;
  } catch (e) {
    useDriveBooks.setState({ error: `The book couldn't download: ${message(e)}` });
    return false;
  } finally {
    setDownloading(bookId, null);
  }
}

/**
 * The texts of books that are only in Drive, for a backup to include (LYR-307): read without putting the books
 * on this device. Call it from a click. A book whose text can't be read is left out, for the export to say so.
 */
export async function readTextsFromDrive(): Promise<Map<string, BookText>> {
  const texts = new Map<string, BookText>();
  await useBooks.getState().loadBooks();
  // Not a text rebuilt elsewhere and not saved yet (LYR-227): Drive's old one wouldn't match the chapters
  const away = useBooks.getState().books.filter((b) => b.notHere && b.driveAt && (b.textAt ?? 0) <= b.driveAt);
  if (away.length === 0) return texts;
  await withToken([APPDATA_SCOPE], true, async (token) => {
    const files = await listAppFiles(token);
    for (const { id } of away) {
      const file = files.find((f) => f.name === textFileName(id));
      if (!file) continue;
      try {
        texts.set(id, { ...JSON.parse(await readFileText(token, file.id)), bookId: id });
      } catch (e) {
        console.warn('Reading a book from Drive for the backup failed', e);
      }
    }
  }).catch((e) => console.warn('Reading books from Drive for the backup failed', e));
  return texts;
}

async function fetchCover(token: string, files: DriveFile[], bookId: string) {
  const file = files.find((f) => f.name === coverFileName(bookId));
  if (!file) return;
  const cover = await readFileText(token, file.id);
  rememberBookCover(bookId, await saveBookCover(bookId, cover));
}

/** Set once Drive's covers are all shrunk; only about this device */
export const DRIVE_COVERS_SHRUNK_KEY = '@lyricsionary_drive_covers_shrunk';

/**
 * Shrinks the covers saved to Drive before covers were 600 px wide (LYR-309), those of books on no device too.
 * Each file is replaced where it is; the books list isn't touched. One that fails is tried again next time.
 */
export async function shrinkDriveCovers(): Promise<void> {
  if (!useDriveBooks.getState().settings.keep) return;
  if (await AsyncStorage.getItem(DRIVE_COVERS_SHRUNK_KEY)) return;
  await withToken([APPDATA_SCOPE], false, async (token) => {
    let failed = false;
    for (const file of await listAppFiles(token)) {
      if (!file.name.endsWith('.cover.txt')) continue;
      try {
        const cover = await readFileText(token, file.id);
        const small = await shrinkCover(cover);
        if (small !== cover) await saveAppFile(token, file.name, small, 'text/plain', file.id);
      } catch (e) {
        console.warn('Shrinking a cover in Drive failed', e);
        failed = true;
      }
    }
    if (!failed) await AsyncStorage.setItem(DRIVE_COVERS_SHRUNK_KEY, '1');
  }).catch((e) => console.warn('Shrinking covers in Drive failed', e));
}

/** Covers of books listed from another device, so the list shows them before the books are downloaded */
export async function fetchMissingCovers(): Promise<void> {
  const books = useBooks.getState().books.filter((b) => b.notHere && b.hasCover && b.driveCoverAt !== undefined);
  if (books.length === 0) return;
  const missing: string[] = [];
  for (const b of books) if (!(await loadBookCover(b.id).catch(() => null))) missing.push(b.id);
  if (missing.length === 0) return;
  await withToken([APPDATA_SCOPE], false, async (token) => {
    const files = await listAppFiles(token);
    for (const id of missing) await fetchCover(token, files, id).catch(() => {});
  }).catch(() => {});
}

/** The folders in a folder of My Drive ('root'), for choosing the import folder; asks Google to allow reading Drive */
export async function listDriveFolders(parentId = 'root'): Promise<DriveFile[] | null> {
  return withToken([APPDATA_SCOPE, READONLY_SCOPE], true, (token) => listFiles(token, { q: foldersQuery(parentId), orderBy: 'name' }));
}

/**
 * The bytes of the Drive file a book was imported from (LYR-359), or null when it's gone or Drive can't be used
 * here (signed out, not allowed). Call it from a click. Throws when Drive fails otherwise, e.g. offline.
 */
export async function readDriveFolderFile(fileId: string, { interactive = true } = {}): Promise<Uint8Array | null> {
  return withToken([APPDATA_SCOPE, READONLY_SCOPE], interactive, async (token) => ((await fileExists(token, fileId)) ? readFileBytes(token, fileId) : null));
}

/** Remembers whether imported EPUBs go to the folder too (LYR-484) */
export function setUploadImports(upload: boolean): void {
  const { upload: _, ...rest } = useDriveBooks.getState().settings;
  saveSettings(upload ? { ...rest, upload: true } : rest);
}

/** Marks a file of the folder as dealt with, so it isn't imported */
export async function markSeen(fileId: string): Promise<void> {
  const seen = await readSeen();
  if (!seen.includes(fileId)) await persist(DRIVE_SEEN_KEY, JSON.stringify([...seen, fileId]));
}

/** Sets or clears the import folder; a new folder is checked at once */
export async function setImportFolder(folder: { id: string; name: string } | null): Promise<void> {
  const { settings } = useDriveBooks.getState();
  const next: DriveBooksSettings = { keep: settings.keep, ...(settings.upload ? { upload: true } : {}) };
  if (folder) next.folder = folder;
  saveSettings(next);
  useDriveBooks.setState({ folderCount: null, imported: null });
  if (folder) await checkImportFolder();
}

export async function readSeen(): Promise<string[]> {
  try {
    const json = await AsyncStorage.getItem(DRIVE_SEEN_KEY);
    const ids: unknown = json ? JSON.parse(json) : [];
    noteLoaded(DRIVE_SEEN_KEY);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    noteLoadFailed(DRIVE_SEEN_KEY);
    return [];
  }
}

let checking: Promise<string[]> | null = null;

/**
 * Imports the import folder's EPUBs not seen yet. A file already imported by hand (the same bytes) is only
 * marked as seen. Returns the titles imported.
 */
export function checkImportFolder({ interactive = true }: { interactive?: boolean } = {}): Promise<string[]> {
  checking ??= (async () => {
    const folder = useDriveBooks.getState().settings.folder;
    if (!folder) return [];
    useDriveBooks.setState({ checking: true, error: null });
    try {
      await useBooks.getState().loadBooks();
      const imported =
        (await withToken([APPDATA_SCOPE, READONLY_SCOPE], interactive, async (token) => {
          const files = await listFiles(token, { q: inboxQuery(folder.id) });
          const seen = await readSeen();
          const fresh = newInboxFiles(files, seen, useBooks.getState().books);
          const titles: string[] = [];
          const failed: string[] = [];
          for (const file of fresh) {
            try {
              const title = await importFile(token, file);
              if (title) titles.push(title);
              seen.push(file.id);
            } catch (e) {
              console.warn(`Importing ${file.name} from Drive failed`, e);
              failed.push(file.name);
              // A file that can't be read isn't tried again on every launch
              seen.push(file.id);
            }
            await persist(DRIVE_SEEN_KEY, JSON.stringify(seen));
          }
          useDriveBooks.setState({
            lastCheckedAt: Date.now(),
            folderCount: files.filter((f) => /\.epub$/i.test(f.name)).length,
            ...(failed.length ? { error: `These files couldn't be read as EPUBs: ${failed.join(', ')}` } : {}),
          });
          return titles;
        })) ?? [];
      if (imported.length > 0) useDriveBooks.setState({ imported });
      if (imported.length > 0) void saveBooksToDrive();
      return imported;
    } catch (e) {
      useDriveBooks.setState({ error: `Checking the Drive folder failed: ${message(e)}` });
      return [];
    } finally {
      useDriveBooks.setState({ checking: false });
    }
  })().finally(() => {
    checking = null;
  });
  return checking;
}

async function importFile(token: string, file: DriveFile): Promise<string | null> {
  const data = await readFileBytes(token, file.id);
  const fileHash = hashBytes(data);
  const books = useBooks.getState().books;
  const same = books.find((b) => b.fileHash === fileHash);
  if (same) {
    if (!same.driveFileId) useBooks.getState().patchBook(same.id, { driveFileId: file.id });
    return null;
  }
  const parsed = parseEpub(data);
  // A newer copy of a listed book updates it instead of standing beside it (LYR-405)
  const again = await alreadyImported(books, parsed, fileHash);
  if (again) {
    await rebuildBook(again.id, parsed, fileHash);
    useBooks.getState().patchBook(again.id, { driveFileId: file.id, driveFileReplaced: false });
    return null;
  }
  // An EPUB that doesn't say its language takes the one of the book read last
  const latest = [...books].sort((a, b) => (b.lastOpenedAt ?? b.importedAt) - (a.lastOpenedAt ?? a.importedAt))[0];
  const language = parsed.language ?? latest?.languages[0];
  if (!language) throw new Error(`${file.name} doesn't say its language`);
  const book = await useBooks.getState().addBook(parsed, { title: parsed.title, author: parsed.author, languages: [language], fileHash, driveFileId: file.id });
  await adoptOrphanedContexts({ imported: book.id, booksShared: useDriveBooks.getState().settings.keep });
  return book.title;
}

let started = false;
let lastRun = 0;

/** What Drive does without a click: catch up saving, fetch covers, check the import folder */
async function catchUp() {
  if (!driveAvailable()) return;
  lastRun = Date.now();
  refreshed.clear();
  const settings = await loadDriveSettings();
  await useBooks.getState().loadBooks();
  await restampLostReimports();
  if (settings.keep) await saveBooksToDrive();
  await refreshRebuiltBooks();
  await fetchMissingCovers();
  await shrinkDriveCovers();
  await resumeUploads();
  if (settings.folder) await checkImportFolder({ interactive: false });
}

/** Starts Drive's background work: after each sign-in's first sync, and when the app comes back after a while */
export function startDriveBooks(): void {
  if (started) return;
  started = true;
  void loadDriveSettings();
  let syncedOnce = false;
  useSyncStatus.subscribe((state, prev) => {
    if (!state.user) {
      syncedOnce = false;
      return;
    }
    // After the first sync, so the books list and the folder's seen files are the account's
    if (!syncedOnce && state.lastSyncAt && state.lastSyncAt !== prev.lastSyncAt) {
      syncedOnce = true;
      void catchUp().catch(() => {});
    } else if (syncedOnce && state.lastSyncAt !== prev.lastSyncAt) void refreshRebuiltBooks().catch(() => {});
  });
  AppState.addEventListener('change', (appState) => {
    if (appState === 'active' && syncedOnce && Date.now() - lastRun > RECHECK_MS) void catchUp().catch(() => {});
  });
}
