import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Book, BookText } from '../types';
import { loadBookCover, saveBookCover } from './bookCover';
import { loadBookText, saveBookText } from './bookText';
import { shrinkCover } from './coverShrink';
import { flushWrites } from './storageWrites';
import { isKnownLookupKey } from '../utils/knownLookups';
import { isSynonymPageKey } from '../utils/synonymPages';

const KEY_PREFIX = '@lyricsionary_';
// What this install last played belongs to this phone, not to the data being moved
const DEVICE_ONLY_KEYS = [
  '@lyricsionary_last_media',
  '@lyricsionary_last_notified_media',
  // A Spotify sign-in is for this install, and its tokens shouldn't travel in a backup file
  '@lyricsionary_spotify_auth',
  '@lyricsionary_spotify_pending',
  // Synonyms read off Wiktionary (LYR-557), which can be read again; now kept by utils/synonymPages
  '@lyricsionary_meaning_synonyms',
  // What plays songs: a phone's own player isn't there on other devices
  '@lyricsionary_music_source',
  // When this install last exported, for the sidebar's nudge to back up
  '@lyricsionary_last_backup',
  // Time spent in the app is counted per install
  '@lyricsionary_usage_time',
  // What this install last synced with the cloud
  '@lyricsionary_sync_state',
  '@lyricsionary_usage_languages',
  '@lyricsionary_usage_kinds',
  // The book reader's session still going (LYR-357), its synced form, and each device's time (LYR-556)
  '@lyricsionary_reading_session',
  '@lyricsionary_reading_timer',
  '@lyricsionary_usage_devices',
  '@lyricsionary_device_id',
  // Books go in the backup's own `books` part, with their text and cover, which are files on this device
  '@lyricsionary_books',
  '@lyricsionary_app_mode',
  // Whether this device's covers, and Drive's as it saw them, are shrunk (LYR-309)
  '@lyricsionary_covers_shrunk',
  '@lyricsionary_drive_covers_shrunk',
  // Song covers found by themselves are looked up again on each device (LYR-550); picked ones are on the song
  '@lyricsionary_song_covers',
  // A new level reached from a notification on this device, shown as it's opened (LYR-580)
  '@lyricsionary_level_ups_waiting',
];
const LAST_BACKUP_KEY = '@lyricsionary_last_backup';
const BOOKS_KEY = '@lyricsionary_books';
const SNIPPETS_KEY = '@lyricsionary_snippets';
const FORMAT = 'lyricsionary-backup';
const VERSION = 1;

export interface Backup {
  format: typeof FORMAT;
  version: number;
  /** The build it came from, e.g. "Lyricsionary Dev" */
  appName: string;
  exportedAt: string;
  /** Raw AsyncStorage values, keyed by storage key */
  data: Record<string, string>;
  /** Missing from backups made before books went in (LYR-302), and from copies to the phone's clipboard */
  books?: BackupBook[];
}

export interface BackupBook {
  book: Book;
  /** Null for a book whose text the export couldn't get: not on the exporting device, and not read from Drive */
  text: BookText | null;
  /** The cover as a data: URI */
  cover: string | null;
}

export interface BackupSummary {
  songs: number;
  words: number;
  books: number;
  snippets: number;
}

// Known words' Wiktionary lookups can be read again, so they'd only make a backup bigger
const isSyncedKey = (key: string) => key.startsWith(KEY_PREFIX) && !DEVICE_ONLY_KEYS.includes(key) && !isKnownLookupKey(key) && !isSynonymPageKey(key);

async function getSyncedKeys(): Promise<string[]> {
  return (await AsyncStorage.getAllKeys()).filter(isSyncedKey);
}

async function readBooks(): Promise<Book[]> {
  try {
    const books: unknown = JSON.parse((await AsyncStorage.getItem(BOOKS_KEY)) ?? '[]');
    return Array.isArray(books) ? (books as Book[]) : [];
  } catch {
    return [];
  }
}

/** A book's list entry, text and cover, for the backup */
async function backupBook(entry: Book, fetched?: Map<string, BookText>): Promise<BackupBook> {
  // Whether the text is here is about this device, and a cover kept in an old book's record goes with the others
  const { notHere, cover: recordCover, ...book } = entry;
  try {
    const text = (notHere ? null : await loadBookText(book.id)) ?? fetched?.get(book.id) ?? null;
    const cover = recordCover ?? (book.hasCover ? await loadBookCover(book.id) : null);
    return { book: cover ? { ...book, hasCover: true } : book, text, cover };
  } catch (e) {
    throw new Error(`Couldn't read the book ${book.title}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** The books a backup has no text for, by title */
export function booksWithoutText(backup: Backup): string[] {
  return (backup.books ?? []).filter((b) => !b.text).map((b) => b.book.title);
}

/**
 * Reads every saved song, word, setting and book, so a new key is included without listing it here.
 * `fetchedTexts` holds the texts of books that aren't on this device, by book id (LYR-307)
 */
export async function createBackup(
  appName: string,
  { books = true, fetchedTexts }: { books?: boolean; fetchedTexts?: Map<string, BookText> } = {},
): Promise<Backup> {
  // Saves made in the last moment are written first
  await flushWrites();
  const entries = await AsyncStorage.multiGet(await getSyncedKeys());
  const data: Record<string, string> = {};
  for (const [key, value] of entries) {
    if (value !== null) data[key] = value;
  }
  const backup: Backup = {
    format: FORMAT,
    version: VERSION,
    appName,
    exportedAt: new Date().toISOString(),
    data,
  };
  if (books) {
    // One at a time, so a big library isn't all read at once
    backup.books = [];
    for (const book of await readBooks()) backup.books.push(await backupBook(book, fetchedTexts));
  }
  return backup;
}

function isBackupBook(entry: unknown): entry is BackupBook {
  const e = entry as Partial<BackupBook> | null;
  const book = e?.book;
  return (
    typeof book?.id === 'string' &&
    typeof book.title === 'string' &&
    Array.isArray(book.languages) &&
    Array.isArray(book.chapters) &&
    typeof book.position?.chapter === 'number' &&
    (e?.text === null || Array.isArray(e?.text?.chapters)) &&
    (e?.cover === null || typeof e?.cover === 'string')
  );
}

export function parseBackup(json: string): Backup {
  let backup: unknown;
  try {
    backup = JSON.parse(json);
  } catch {
    throw new Error("This isn't a Lyricsionary backup.");
  }
  const b = backup as Partial<Backup> | null;
  if (b?.format !== FORMAT || typeof b.data !== 'object' || b.data === null) {
    throw new Error("This isn't a Lyricsionary backup.");
  }
  if (typeof b.version !== 'number' || b.version > VERSION) {
    throw new Error('This backup is from a newer version of Lyricsionary. Update this app first.');
  }
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(b.data)) {
    if (isSyncedKey(key) && typeof value === 'string') data[key] = value;
  }
  return {
    format: FORMAT,
    version: b.version,
    appName: typeof b.appName === 'string' ? b.appName : 'Lyricsionary',
    exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : '',
    data,
    ...(Array.isArray(b.books) ? { books: b.books.filter(isBackupBook) } : {}),
  };
}

function countItems(json: string | undefined): number {
  if (!json) return 0;
  try {
    const items = JSON.parse(json);
    return Array.isArray(items) ? items.length : 0;
  } catch {
    return 0;
  }
}

export function summarizeBackup(backup: Backup): BackupSummary {
  return {
    songs: countItems(backup.data['@lyricsionary_songs']),
    words: countItems(backup.data['@lyricsionary_words']),
    books: backup.books?.length ?? 0,
    snippets: countItems(backup.data[SNIPPETS_KEY]),
  };
}

/**
 * Writes the backup's books beside the ones already here: a book in both takes the backup's, and no book is
 * removed, since its text may exist nowhere else
 */
async function restoreBooks(entries: BackupBook[]): Promise<void> {
  if (entries.length === 0) return;
  const books = new Map((await readBooks()).map((b) => [b.id, b]));
  for (const { book, text, cover } of entries) {
    const mine = books.get(book.id);
    if (!text) {
      // Only listed: what's here stays, and a book that isn't can be downloaded if it was saved to Drive
      if (!mine && book.driveAt) books.set(book.id, { ...book, notHere: true });
      continue;
    }
    // What was saved to Drive is this device's knowledge: a book not listed here may have had its Drive files
    // deleted with it, so it's saved again
    const { driveAt: _driveAt, driveCoverAt: _driveCoverAt, textBytes: _textBytes, ...rest } = book;
    const restored: Book = {
      ...rest,
      ...(mine?.driveAt ? { driveAt: mine.driveAt, textBytes: mine.textBytes } : {}),
      ...(mine?.driveCoverAt !== undefined ? { driveCoverAt: mine.driveCoverAt } : {}),
    };
    // A text or cover that differs from the one saved to Drive goes there again, and to the other devices
    if (mine?.driveAt) {
      const old = mine.notHere ? null : await loadBookText(book.id).catch(() => null);
      const changed = old ? JSON.stringify(old.chapters) !== JSON.stringify(text.chapters) : (mine.textAt ?? 0) !== (book.textAt ?? 0);
      if (changed) restored.textAt = Date.now();
    }
    await saveBookText({ ...text, bookId: book.id });
    if (cover) {
      // Compared as it will be saved (LYR-309), so an older backup's full-size cover doesn't count as another one
      const small = await shrinkCover(cover).catch(() => cover);
      if (mine?.driveCoverAt !== undefined && (await loadBookCover(book.id).catch(() => null)) !== small) restored.coverAt = Date.now();
      await saveBookCover(book.id, small);
    }
    books.set(book.id, restored);
  }
  await AsyncStorage.setItem(BOOKS_KEY, JSON.stringify([...books.values()]));
}

/** Replaces this install's data with the backup's; the app must reload afterwards to show it */
export async function restoreBackup(backup: Backup): Promise<void> {
  // A save still waiting would otherwise be written over what's restored
  await flushWrites();
  // Books first: if their files can't be written, nothing else has been replaced yet
  await restoreBooks(backup.books ?? []);
  // A backup from before snippets (LYR-488) doesn't mean to delete them
  const stale = (await getSyncedKeys()).filter((key) => !(key in backup.data) && key !== SNIPPETS_KEY);
  if (stale.length > 0) await AsyncStorage.multiRemove(stale);
  await AsyncStorage.multiSet(Object.entries(backup.data));
}

export const backupFileName = (date = new Date()) => `lyricsionary-backup-${date.toISOString().slice(0, 10)}.json`;

export async function getLastBackupAt(): Promise<number | null> {
  try {
    const value = Number(await AsyncStorage.getItem(LAST_BACKUP_KEY));
    return value > 0 ? value : null;
  } catch {
    return null;
  }
}

export const markBackedUp = (now = Date.now()) => AsyncStorage.setItem(LAST_BACKUP_KEY, String(now));

