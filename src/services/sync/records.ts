import { mergeTimers, readTimer, timerText } from '../../utils/books/readingSession';
import { usageSourcesText } from '../../utils/usageTime';
import { mergeSnippets } from '../../utils/snippets/snippets';
import type { Book, Song, WordEntry, WordEvent, Snippet } from '../../types';
import type { ActivityLog, DayActivity } from '../../utils/activity';
import { APP_BESIDE_FIELDS, WEB_BESIDE_FIELDS } from '../../utils/books/versions';
import { hasNewerText, textFields } from '../../utils/books/remap';
import { mergeLetters } from '../../utils/letters';
import { mergeMemory } from '../../utils/memory';
import { mergeLookups, packLookup, unpackLookup } from '../../utils/knownLookups';
import { isWeb } from '../../utils/platformKeys';

/**
 * Cloud sync works on records: each song, each saved word, and each synced storage key (settings,
 * ignored words, known lists...) is one record, saved in the cloud as its JSON text. A record changed
 * here since the last sync is the one whose text no longer has the hash the last sync saw.
 */

export type RecordKind = 'song' | 'word' | 'key' | 'book' | 'lookup' | 'snippet' | 'profile';

/**
 * The kinds this build reads from the cloud. Builds before LYR-219 skip 'book', so they never see synced books, and
 * those before LYR-467 skip 'lookup', what Wiktionary answered for a known word (utils/knownLookups.ts), and those
 * before LYR-488 skip 'snippet'
 */
export const RECORD_KINDS: readonly RecordKind[] = ['song', 'word', 'key', 'book', 'lookup', 'snippet'];

/**
 * In an added profile's account (LYR-602): says so to other devices, where the account can then only be linked with
 * an added profile too. Not one of RECORD_KINDS, so no sync takes it for data or deletes it
 */
export const PROFILE_MARK: SyncRecord = { kind: 'profile', id: 'mark', data: '{"added":true}' };

export interface SyncRecord {
  kind: RecordKind;
  /** The song's or word's id, the storage key without @lyricsionary_, or a lookup's language and word */
  id: string;
  /** The record's JSON text, null for a deleted one */
  data: string | null;
  /** hashText(data), when it's known already (a song or word whose text was kept from an earlier sync) */
  hash?: string;
}

/** A record as the cloud has it */
export interface RemoteRecord extends SyncRecord {
  /** When the cloud got it, in ms, to ask only for what changed since */
  serverAt: number;
}

export const KEY_PREFIX = '@lyricsionary_';

/**
 * Storage keys that sync, besides songs and words. What's only about this device (Spotify sign-in,
 * what it last played, notifications, scroll positions, how lists are sorted) stays out, as do caches.
 */
export const SYNCED_KEYS = [
  'ignored_words',
  'known_lists',
  'known_batches',
  'vocab_results',
  'excluded_languages',
  'compound_splits',
  'learn_settings',
  // The web's own (LYR-300): platformKey. Since LYR-446 display settings are each device's own (platformSettings.ts);
  // these two keys, and book_settings', carry the other settings and what a new device starts from
  'learn_settings_web',
  'activity',
  // Time in the app by day, and by language by day
  'usage_time',
  'usage_languages',
  'usage_kinds',
  // Each device's time on its own, so they add up, and the reader's session timer (LYR-556)
  'usage_devices',
  'reading_timer',
  // Words by language and skill at the end of each day, for the growth graphs (LYR-432)
  'level_history',
  // Words a day per language for streaks, and the languages whose streak is hidden
  'streak_goals',
  'hidden_streaks',
  'hidden_translations',
  'write_entries',
  'write_settings',
  'level_button_skills',
  'review_priority',
  'speaking_off',
  // One-off migrations already run on the synced words, so a new device doesn't run them again
  'skills_migrated',
  'bare_known_moved',
  // The review left half way, so it carries on on another device (LYR-204)
  'review_progress',
  // Languages the user already knows, so Wiktionary isn't fetched for them (LYR-215)
  'native_languages',
  // The language each learning language is translated into (LYR-499)
  'learn_from',
  // The languages being learned, and whether the alphabet courses show (LYR-610, LYR-636, LYR-661)
  'learning_languages',
  'russian_alphabet',
  'korean_alphabet',
  // Which skills the review picker has ticked, and the Spotify song mode and header menu choices (LYR-210)
  'review_skills',
  'quiz_song_mode',
  'spotify_bar_mode',
  'spotify_bar_hidden',
  // More one-off migrations on the synced words
  'senses_migrated',
  'case_twins_merged',
  // The reader's own text size, spacing and audio settings (LYR-214)
  'book_settings',
  'book_settings_web',
  // Books on Google Drive (LYR-219): whether books are kept in Drive and the import folder, and the folder's EPUBs already seen
  'drive_books',
  'drive_inbox_seen',
  // Sentences of a book's version picked as a context's translation in Word Details (LYR-237)
  'beside_sentence_picks',
  // The alphabet courses' letters (LYR-611), apart from words
  'letters',
] as const;

// Not synced on purpose: 'books' (each book syncs as its own 'book' record instead, LYR-219: a key record would
// be written into the books list by builds that can't download a book's text), 'app_mode', 'speak_paused_until' (the mic).

/**
 * A book's list entry as it syncs (LYR-219): without what's only about this device (whether its text is here),
 * and without an old book's cover picture kept in the record (it goes to Drive as a file, like other covers)
 */
export function bookRecordData(book: Book): string {
  const { notHere: _notHere, cover, ...rest } = book;
  return JSON.stringify(cover ? { ...rest, hasCover: true } : rest);
}

const bookTouchedAt = (b: Book) => Math.max(b.updatedAt ?? 0, b.lastOpenedAt ?? 0, b.importedAt ?? 0);

/** A book changed on two devices: the one changed or opened last, with what either saved to Drive and the opens of both */
export function mergeBooks(local: Book, remote: Book): Book {
  const newer = bookTouchedAt(remote) > bookTouchedAt(local) ? remote : local;
  const other = newer === remote ? local : remote;
  const merged: Book = { ...newer, openCount: Math.max(local.openCount ?? 0, remote.openCount ?? 0) || undefined };
  if (!merged.openCount) delete merged.openCount;
  // Side by side is kept per platform (LYR-300): this device's own choice stays, the other platform's comes from the cloud
  const own = isWeb() ? WEB_BESIDE_FIELDS : APP_BESIDE_FIELDS;
  const others = isWeb() ? APP_BESIDE_FIELDS : WEB_BESIDE_FIELDS;
  for (const field of [own.beside, own.last]) if (local[field] ?? remote[field]) merged[field] = local[field] ?? remote[field];
  for (const field of [others.beside, others.last]) if (remote[field] ?? local[field]) merged[field] = remote[field] ?? local[field];
  // Drive's copy is the same for both: keep the newest word of it
  if ((other.driveAt ?? 0) > (merged.driveAt ?? 0)) {
    merged.driveAt = other.driveAt;
    merged.textBytes = other.textBytes;
  }
  if ((other.driveCoverAt ?? 0) > (merged.driveCoverAt ?? 0)) merged.driveCoverAt = other.driveCoverAt;
  // Uploaded to the Drive folder on one device (LYR-484): the file is the same for both
  if (!merged.driveFileId && other.driveFileId) {
    merged.driveFileId = other.driveFileId;
    if (other.driveUploaded) merged.driveUploaded = true;
  }
  // Chapters rebuilt from the file (LYR-227): the newer text's chapters and place, since the old place counts old chapters
  if (hasNewerText(other, merged)) Object.assign(merged, textFields(other));
  return merged;
}

/**
 * Whether the cloud's record of a book is of an older text than this device's (LYR-442): another device sent it
 * before it heard of the reimport here. Taking it as it is would forget the new text, so it never reached the others
 */
function losesNewerText(mine: SyncRecord, remote: SyncRecord): boolean {
  if (mine.kind !== 'book' || mine.data === null || remote.data === null) return false;
  try {
    return hasNewerText(JSON.parse(mine.data) as Book, JSON.parse(remote.data) as Book);
  } catch {
    return false;
  }
}

/** Firestore document ids can't have a slash */
export const docId = (kind: RecordKind, id: string) => `${kind}~${id.replace(/\//g, '%2F')}`;
export const recordDocId = (r: SyncRecord) => docId(r.kind, r.id);

/** A short hash of a record's text (FNV-1a), to tell whether it changed since the last sync */
export function hashText(text: string | null): string {
  if (text === null) return 'deleted';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}:${text.length}`;
}

/** A record's hash, the one it carries when it's known */
export const recordHash = (r: SyncRecord): string => r.hash ?? hashText(r.data);

// Each song's and word's JSON text and hash, by the object itself. The store makes a new object for a song
// or word that changes, so one unchanged since the last sync is not turned into text and hashed again:
// doing that for every song and word after each change (a word marked, an answer) held the app up for
// a second or more on a phone with many words
const recordTexts = new WeakMap<object, { data: string; hash: string }>();
const recordText = (item: Song | WordEntry | Snippet) => {
  let kept = recordTexts.get(item);
  if (!kept) {
    const data = JSON.stringify(item);
    kept = { data, hash: hashText(data) };
    recordTexts.set(item, kept);
  }
  return kept;
};

/** Every record this device has, from its songs, words and synced keys' stored text */
export function localRecords(songs: Song[], words: WordEntry[], keys: Record<string, string | null>, books: Book[] = [], lookups: { id: string; data: string }[] = [], snippets: Snippet[] = []): SyncRecord[] {
  const records: SyncRecord[] = [];
  // Only books saved to Drive sync: another device can download those (LYR-219)
  for (const book of books) if (book.driveAt) records.push({ kind: 'book', id: book.id, data: bookRecordData(book) });
  for (const song of songs) records.push({ kind: 'song', id: song.id, ...recordText(song) });
  for (const word of words) records.push({ kind: 'word', id: word.id, ...recordText(word) });
  for (const lookup of lookups) records.push({ kind: 'lookup', ...lookup });
  for (const snippet of snippets) records.push({ kind: 'snippet', id: snippet.id, ...recordText(snippet) });
  for (const [key, value] of Object.entries(keys)) {
    if (value !== null) records.push({ kind: 'key', id: key, data: value });
  }
  return records;
}

/** When a word was last used: looked up, saved or answered */
const wordTouchedAt = (w: WordEntry) =>
  Math.max(w.lastLookedUp ?? 0, w.savedAt ?? 0, ...(w.history ?? []).map((e) => e.at));

const eventKey = (e: WordEvent) => `${e.at}|${e.kind ?? ''}|${e.correct ?? ''}|${e.level ?? ''}|${e.saved ?? ''}${e.boost ? `|boost:${e.boost.to}` : ''}`;

/** A word changed on two devices: the one used last, with the quiz answers and level changes of both */
export function mergeWords(local: WordEntry, remote: WordEntry): WordEntry {
  const newer = wordTouchedAt(remote) > wordTouchedAt(local) ? remote : local;
  const events = new Map<string, WordEvent>();
  for (const e of [...(local.history ?? []), ...(remote.history ?? [])]) events.set(eventKey(e), e);
  const history = [...events.values()].sort((a, b) => a.at - b.at);
  // Answers one device had no room for are in its memory's checkpoint
  const memory = mergeMemory(local.memory, remote.memory);
  return { ...newer, ...(history.length > 0 ? { history } : {}), ...(memory ? { memory } : {}) };
}

const songTouchedAt = (s: Song) => Math.max(s.updatedAt ?? 0, s.lastOpenedAt ?? 0);

/** A song changed on two devices: the one changed or opened last, counting the opens of both */
export function mergeSongs(local: Song, remote: Song): Song {
  const newer = songTouchedAt(remote) > songTouchedAt(local) ? remote : local;
  const openCount = Math.max(local.openCount ?? 0, remote.openCount ?? 0);
  return newer.openCount === openCount ? newer : { ...newer, openCount };
}

/** Each day's counts from both devices' activity, the larger of the two for each */
export function mergeActivity(local: ActivityLog, remote: ActivityLog): ActivityLog {
  const merged: ActivityLog = { ...remote };
  for (const [day, counts] of Object.entries(local)) {
    const other = merged[day];
    if (!other) {
      merged[day] = counts;
      continue;
    }
    const day2: DayActivity = { ...other };
    for (const [field, value] of Object.entries(counts) as [keyof DayActivity, number | undefined][]) {
      if (typeof value === 'number') (day2 as Record<string, number>)[field] = Math.max(value, (other[field] as number | undefined) ?? 0);
    }
    merged[day] = day2;
  }
  return merged;
}

/**
 * Time spent by day (ms), or by day and language: the larger of the two for each day (and language).
 * A sum would count the same stretch twice each time the same device syncs again, so this may undercount
 * time spent on two devices on the same day, but never inflates it.
 */
export function mergeUsage<T extends Record<string, unknown>>(local: T, remote: T): T {
  const merged: Record<string, unknown> = { ...remote };
  for (const [key, value] of Object.entries(local)) {
    const other = merged[key];
    if (typeof value === 'number') merged[key] = Math.max(value, typeof other === 'number' ? other : 0);
    else if (value && typeof value === 'object') {
      merged[key] = mergeUsage(value as Record<string, unknown>, other && typeof other === 'object' ? (other as Record<string, unknown>) : {});
    }
  }
  return merged as T;
}

interface SavedReviewText {
  ids?: unknown;
  results?: unknown;
  current?: { answer?: unknown };
  /** How the missed words asked once more went, and when the review started (LYR-682) */
  retried?: unknown;
  startedAt?: unknown;
  savedAt?: unknown;
}

/** How many of a saved review's words are answered, counting the shown quiz when its result is up */
const reviewAnswered = (r: SavedReviewText) => (Array.isArray(r.results) ? r.results.length : 0) + (Array.isArray(r.retried) ? r.retried.length : 0) + (r.current?.answer ? 1 : 0);

/**
 * Whether `later` is the same review as `earlier`, carried further: it started at the same moment, or, where an older
 * build saved one of them, its words still to ask are the last ones of `earlier`'s
 */
function carriesOn(earlier: SavedReviewText, later: SavedReviewText): boolean {
  if (typeof earlier.startedAt === 'number' && typeof later.startedAt === 'number') return earlier.startedAt === later.startedAt;
  if (!Array.isArray(earlier.ids) || !Array.isArray(later.ids) || later.ids.length > earlier.ids.length) return false;
  // None left to ask (only missed words again): every one of `earlier`'s was answered
  if (!later.ids.length && reviewAnswered({ results: later.results }) !== reviewAnswered({ results: earlier.results }) + earlier.ids.length) return false;
  const skip = earlier.ids.length - later.ids.length;
  return later.ids.every((id, i) => id === (earlier.ids as unknown[])[skip + i]);
}

/**
 * The review left half way, when it moved on two devices since the last sync (LYR-204): the same review
 * keeps the device that got further with it; two different reviews keep the one that moved last
 */
export function mergeReviewProgress(local: SavedReviewText, remote: SavedReviewText): 'local' | 'remote' {
  const further = (a: SavedReviewText, b: SavedReviewText) => carriesOn(b, a) && reviewAnswered(a) > reviewAnswered(b);
  if (further(remote, local)) return 'remote';
  if (further(local, remote)) return 'local';
  const at = (r: SavedReviewText) => (typeof r.savedAt === 'number' ? r.savedAt : 0);
  return at(remote) > at(local) ? 'remote' : 'local';
}

/**
 * Time is merged even when only the cloud changed: two devices can send at once, and the second send
 * would otherwise take the first device's time out for good (LYR-556)
 */
const holdsDeviceTime = (r: SyncRecord) => r.kind === 'key' && (r.id === 'usage_devices' || r.id === 'reading_timer');

/** The record to keep when both this device and the cloud changed it since the last sync */
export function mergeRecord(local: SyncRecord, remote: SyncRecord): SyncRecord {
  // An edit beats a delete
  if (local.data === null) return remote;
  if (remote.data === null) return local;
  try {
    if (local.kind === 'word') return { kind: local.kind, id: local.id, data: JSON.stringify(mergeWords(JSON.parse(local.data), JSON.parse(remote.data))) };
    if (local.kind === 'song') return { kind: local.kind, id: local.id, data: JSON.stringify(mergeSongs(JSON.parse(local.data), JSON.parse(remote.data))) };
    if (local.kind === 'book') return { kind: local.kind, id: local.id, data: bookRecordData(mergeBooks(JSON.parse(local.data), JSON.parse(remote.data))) };
    if (local.kind === 'snippet') return { kind: local.kind, id: local.id, data: JSON.stringify(mergeSnippets(JSON.parse(local.data), JSON.parse(remote.data))) };
    if (local.kind === 'lookup') {
      const [mine, theirs] = [unpackLookup(local.data), unpackLookup(remote.data)];
      return mine && theirs ? { kind: local.kind, id: local.id, data: packLookup(mergeLookups(mine, theirs)) } : mine ? local : remote;
    }
    if (local.kind === 'key' && local.id === 'activity') {
      return { kind: local.kind, id: local.id, data: JSON.stringify(mergeActivity(JSON.parse(local.data), JSON.parse(remote.data))) };
    }
    if (local.kind === 'key' && local.id === 'review_progress') {
      return mergeReviewProgress(JSON.parse(local.data), JSON.parse(remote.data)) === 'remote' ? remote : local;
    }
    if (local.kind === 'key' && local.id === 'drive_inbox_seen') {
      const both = [...new Set([...(JSON.parse(remote.data) as string[]), ...(JSON.parse(local.data) as string[])])];
      return { kind: local.kind, id: local.id, data: JSON.stringify(both) };
    }
    if (local.kind === 'key' && local.id === 'reading_timer') {
      return { kind: local.kind, id: local.id, data: timerText(mergeTimers(readTimer(local.data), readTimer(remote.data))) };
    }
    if (local.kind === 'key' && local.id === 'usage_devices') {
      return { kind: local.kind, id: local.id, data: usageSourcesText(mergeUsage(JSON.parse(remote.data), JSON.parse(local.data)), Date.now()) };
    }
    if (local.kind === 'key' && local.id === 'letters') {
      return { kind: local.kind, id: local.id, data: JSON.stringify(mergeLetters(JSON.parse(local.data), JSON.parse(remote.data))) };
    }
    // Picked sentences of a book's version (LYR-237): both devices' picks, this device's where both picked one
    if (local.kind === 'key' && local.id === 'beside_sentence_picks') {
      return { kind: local.kind, id: local.id, data: JSON.stringify({ ...JSON.parse(remote.data), ...JSON.parse(local.data) }) };
    }
    if (local.kind === 'key' && (local.id === 'usage_time' || local.id === 'usage_languages' || local.id === 'usage_kinds' || local.id === 'level_history')) {
      return { kind: local.kind, id: local.id, data: JSON.stringify(mergeUsage(JSON.parse(local.data), JSON.parse(remote.data))) };
    }
  } catch {
    // Text that isn't JSON: keep this device's
  }
  // Settings and lists: this device's
  return local;
}

export interface SyncPlan {
  /** Records to change on this device, to the cloud's or a merge */
  apply: SyncRecord[];
  /** Records to send to the cloud: changed here, merged, or deleted here (data null) */
  push: SyncRecord[];
  /** The hash of every record once the sync is done, by document id */
  hashes: Record<string, string>;
}

/**
 * What one sync does, from this device's records, what the cloud changed since the last pull, and the
 * hashes the last sync saw. With no hashes (the first sync on a device) every record counts as changed
 * here, so whatever both sides have is merged and nothing is lost.
 */
export function planSync(local: SyncRecord[], remote: SyncRecord[], lastHashes: Record<string, string>): SyncPlan {
  const localById = new Map(local.map((r) => [recordDocId(r), r]));
  const hashes: Record<string, string> = { ...lastHashes };
  const apply: SyncRecord[] = [];
  const final = new Map(localById);
  // Records the cloud already has as they are, which don't need sending
  const settled = new Set<string>();

  for (const r of remote) {
    const id = recordDocId(r);
    const remoteHash = hashText(r.data);
    const mine = localById.get(id) ?? { kind: r.kind, id: r.id, data: null };
    const myHash = recordHash(mine);
    if (myHash === remoteHash) {
      settled.add(id);
      hashes[id] = remoteHash;
      continue;
    }
    const lastHash = lastHashes[id] ?? 'deleted';
    // A pull also brings back what this device itself sent last time (each pull starts at the newest
    // record it pulled, before this device's own sends, and overlaps a minute). Such a record didn't
    // change in the cloud, so it mustn't count as an edit there: merging it with a delete made here
    // would keep the "edit" and bring the deleted record back.
    if (lastHash === remoteHash) continue;
    const changedHere = lastHash !== myHash;
    const keep = changedHere || losesNewerText(mine, r) || holdsDeviceTime(mine) ? mergeRecord(mine, r) : r;
    if (hashText(keep.data) !== myHash) {
      apply.push(keep);
      if (keep.data === null) final.delete(id);
      else final.set(id, keep);
    }
    if (hashText(keep.data) === remoteHash) {
      settled.add(id);
      hashes[id] = remoteHash;
    } else if (holdsDeviceTime(keep)) {
      // The cloud lacks some of this device's time: send it, changed here or not
      delete hashes[id];
    }
  }

  const push: SyncRecord[] = [];
  for (const [id, r] of final) {
    const hash = recordHash(r);
    if (!settled.has(id) && hashes[id] !== hash) push.push(r);
    hashes[id] = hash;
  }
  // Deleted here since the last sync
  for (const id of Object.keys(lastHashes)) {
    if (final.has(id) || settled.has(id) || lastHashes[id] === 'deleted') continue;
    const [kind, ...rest] = id.split('~');
    // Lookups are never deleted: one missing here is only a lost cache, still good on the other devices
    if (kind === 'lookup') continue;
    push.push({ kind: kind as RecordKind, id: rest.join('~').replace(/%2F/g, '/'), data: null });
    hashes[id] = 'deleted';
  }
  return { apply, push, hashes };
}
