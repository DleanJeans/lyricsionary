import AsyncStorage from '@react-native-async-storage/async-storage';
import { BOOK_SETTINGS_KEY, keepDeviceSettings, LEARN_SETTINGS_KEY } from '../platformSettings';
import { useBookSettings } from '../../store/useBookSettings';
import { AppState, Platform } from 'react-native';
import {
  collection, doc, getCountFromServer, getDoc, getDocFromServer, getDocs, getDocsFromServer, limit, orderBy, query, serverTimestamp, startAfter, Timestamp, where, writeBatch,
  type QueryConstraint, type QueryDocumentSnapshot, type QuerySnapshot,
} from 'firebase/firestore';
import { create } from 'zustand';
import { withLanguageName } from '../../constants/languages';
import { useStore } from '../../store/useStore';
import { useBooks } from '../../store/useBooks';
import { SNIPPETS_KEY, useSnippets } from '../../store/useSnippets';
import { adoptOrphanedContexts } from '../adoptContexts';
import type { Book, Snippet } from '../../types';
import { flushWrites, hasLoaded, onPersist, persist } from '../storageWrites';
import { forgetHashes, SYNC_STATE_KEY } from './wiped';
import { firestore } from '../firebase';
import { AccountRefused, claimAccount, mayUseAccount, type CloudMark } from '../profiles/accounts';
import { openProfile } from '../profiles/openProfile';
import { canSignIn, onCloudUser, signInWithGoogle, signOutCloud, type CloudUser } from '../cloudAuth';
import { reloadUsage, saveTime } from '../usageTime';
import { useReadingSession } from '../../store/useReadingSession';
import { reloadPersistedKeys } from '../../hooks/usePersistedState';
import { BESIDE_PICKS_KEY, useBesideSentences } from '../../store/useBesideSentences';
import { createBackup } from '../backup';
import { saveSafetyCopy } from '../backupFile';
import { isOfflineError } from '../../utils/accountStatus';
import { CHANGE_DELAY_MS, syncOnAppState } from './schedule';
import { docId, hashText, KEY_PREFIX, localRecords, planSync, PROFILE_MARK, RECORD_KINDS, recordDocId, SYNCED_KEYS, type RecordKind, type RemoteRecord, type SyncRecord } from './records';
import { applySyncedLookups, isKnownLookupKey, knownLookupTexts, loadKnownLookups } from '../../utils/knownLookups';
import { loadReviewState, REVIEW_PROGRESS_SYNC_ID } from '../../utils/reviewProgress';

export { SYNC_STATE_KEY };
export const CACHED_USER_KEY = '@lyricsionary_cached_user';
const SONGS_KEY = '@lyricsionary_songs';
const WORDS_KEY = '@lyricsionary_words';
const BOOKS_KEY = '@lyricsionary_books';
/** Pulls ask again for this much before the last pull, in case a write landed with an earlier server time */
const PULL_OVERLAP_MS = 60_000;
const PAGE_SIZE = 500;
// Small batches, so the progress bar moves often
const BATCH_OPS = 200;
const BATCH_BYTES = 1_000_000;
/** Firestore keeps up to 1 MiB in a document */
const MAX_RECORD_CHARS = 900_000;

interface SyncState {
  uid: string;
  /** The newest server time pulled, in ms */
  cursor: number;
  /** Each record's hash as of the last sync, by document id */
  hashes: Record<string, string>;
  lastSyncAt: number | null;
  /**
   * Every book record was read once (LYR-219). A build before it skipped book records but still moved its cursor
   * past them, so the first sync of this build reads them all instead of only what changed since the cursor
   */
  booksRead?: boolean;
  /** The same for known words' lookups (LYR-467) */
  lookupsRead?: boolean;
  /** And for snippets (LYR-488) */
  snippetsRead?: boolean;
  /**
   * Snippets' hashes, apart from `hashes`: a build before LYR-488 on the same storage (an old web tab, a rolled
   * back update) would take each one for a record deleted here, and delete it in the cloud
   */
  snippetHashes?: Record<string, string>;
}

export interface SyncResult {
  /** Records changed on this device by the sync, from the cloud or merged */
  received: number;
  /** Records sent to the cloud */
  sent: number;
}

/** How far a sync is: records downloaded, or characters uploaded */
export interface SyncProgress {
  phase: 'checking' | 'downloading' | 'uploading';
  done: number;
  total: number;
}

interface SyncStatus {
  user: CloudUser | null;
  /** Who was signed in last time, shown until Firebase confirms the sign-in (slow or no internet on launch) */
  cachedUser: CloudUser | null;
  /** Firebase has said whether someone is signed in; false while it's still restoring */
  authReady: boolean;
  syncing: boolean;
  progress: SyncProgress | null;
  lastSyncAt: number | null;
  lastResult: SyncResult | null;
  error: string | null;
}

/** Who is signed in and how the last sync went, for the sidebar's Account card */
export const useSyncStatus = create<SyncStatus>(() => ({
  user: null,
  cachedUser: null,
  // A build that can't sign in has nothing to wait for
  authReady: !canSignIn,
  syncing: false,
  progress: null,
  lastSyncAt: null,
  lastResult: null,
  error: null,
}));

function splitSnippetHashes(all: Record<string, string>) {
  const hashes: Record<string, string> = {};
  const snippetHashes: Record<string, string> = {};
  for (const [doc, hash] of Object.entries(all)) (doc.startsWith('snippet~') ? snippetHashes : hashes)[doc] = hash;
  return { hashes, snippetHashes };
}

async function readState(uid: string): Promise<SyncState> {
  try {
    const json = await AsyncStorage.getItem(SYNC_STATE_KEY);
    const state = json ? (JSON.parse(json) as SyncState) : null;
    // Another account's hashes say nothing about this one's cloud
    if (state?.uid === uid) return { ...state, hashes: { ...state.hashes, ...state.snippetHashes } };
  } catch {
    // Start over
  }
  return { uid, cursor: 0, hashes: {}, lastSyncAt: null };
}

const setProgress = (progress: SyncProgress | null) => useSyncStatus.setState({ progress });

const recordsCollection = (uid: string) => collection(firestore(), 'users', uid, 'records');

async function pull(uid: string, cursor: number): Promise<{ records: RemoteRecord[]; cursor: number }> {
  const records: RemoteRecord[] = [];
  let newest = cursor;
  let last: QueryDocumentSnapshot | null = null;
  const since = Timestamp.fromMillis(Math.max(0, cursor - PULL_OVERLAP_MS));
  // How many to download, for the progress bar; a count costs a read per 1,000 records
  let total = 0;
  try {
    total = (await getCountFromServer(query(recordsCollection(uid), where('serverAt', '>', since)))).data().count;
  } catch {
    // Unknown: the bar shows what's downloaded so far
  }
  let fetched = 0;
  if (total > 0) setProgress({ phase: 'downloading', done: 0, total });
  for (;;) {
    const parts: QueryConstraint[] = [where('serverAt', '>', since), orderBy('serverAt'), ...(last ? [startAfter(last)] : []), limit(PAGE_SIZE)];
    const page: QuerySnapshot = await getDocs(query(recordsCollection(uid), ...parts));
    for (const d of page.docs) {
      const v = d.data();
      const serverAt = v.serverAt instanceof Timestamp ? v.serverAt.toMillis() : 0;
      newest = Math.max(newest, serverAt);
      // Kinds from a newer build are left for that build
      if (!(RECORD_KINDS as readonly string[]).includes(v.kind)) continue;
      records.push({ kind: v.kind as RecordKind, id: String(v.id), data: v.deleted ? null : String(v.data), serverAt });
    }
    fetched += page.docs.length;
    if (total > 0) setProgress({ phase: 'downloading', done: Math.min(fetched, total), total });
    if (page.docs.length < PAGE_SIZE) break;
    last = page.docs[page.docs.length - 1];
  }
  return { records, cursor: newest };
}

/** Every record of a kind in the cloud, for the first sync of a build that syncs it (see SyncState.booksRead) */
async function pullAll(uid: string, kind: RecordKind): Promise<RemoteRecord[]> {
  const page = await getDocs(query(recordsCollection(uid), where('kind', '==', kind)));
  return page.docs.map((d) => {
    const v = d.data();
    return { kind, id: String(v.id), data: v.deleted ? null : String(v.data), serverAt: v.serverAt instanceof Timestamp ? v.serverAt.toMillis() : 0 };
  });
}

async function push(uid: string, records: SyncRecord[]): Promise<number> {
  const db = firestore();
  let sent = 0;
  let batch = writeBatch(db);
  let ops = 0;
  let bytes = 0;
  const sendable = records.filter((r) => (r.data?.length ?? 0) <= MAX_RECORD_CHARS);
  // Deletes weigh a little, so a run of them still moves the bar
  const weight = (r: SyncRecord) => (r.data?.length ?? 0) + 100;
  const total = sendable.reduce((sum, r) => sum + weight(r), 0);
  let uploaded = 0;
  let pending = 0;
  if (sendable.length > 0) setProgress({ phase: 'uploading', done: 0, total });
  const commit = async () => {
    if (ops === 0) return;
    await batch.commit();
    sent += ops;
    uploaded += pending;
    pending = 0;
    setProgress({ phase: 'uploading', done: uploaded, total });
    batch = writeBatch(db);
    ops = 0;
    bytes = 0;
  };
  for (const r of records) {
    const size = r.data?.length ?? 0;
    if (size > MAX_RECORD_CHARS) {
      console.warn(`Cloud sync: ${r.kind} ${r.id} is too big to sync (${size} characters)`);
      continue;
    }
    if (ops >= BATCH_OPS || bytes + size > BATCH_BYTES) await commit();
    batch.set(doc(db, 'users', uid, 'records', recordDocId(r)), {
      kind: r.kind,
      id: r.id,
      data: r.data,
      deleted: r.data === null,
      updatedAt: Date.now(),
      serverAt: serverTimestamp(),
    });
    ops++;
    bytes += size;
    pending += weight(r);
  }
  await commit();
  return sent;
}

/**
 * What a sync did to the review left half way (LYR-204): another device's review came in, to carry on
 * here, or the review was finished or closed on another device. `wasLive`: a review still in time to carry
 * on was saved here before it went.
 */
export type SyncedReviewChange = { kind: 'came' } | { kind: 'gone'; wasLive: boolean };

const reviewListeners = new Set<(change: SyncedReviewChange) => void>();

/** Calls back when a sync brings another device's review left half way, or takes the one here away */
export function onSyncedReview(listener: (change: SyncedReviewChange) => void): () => void {
  reviewListeners.add(listener);
  return () => reviewListeners.delete(listener);
}

/** Puts records from the cloud (or merged) into the app's data and storage */
let applying = false;

async function applyRecords(records: SyncRecord[]): Promise<void> {
  const review = records.find((r) => r.kind === 'key' && r.id === REVIEW_PROGRESS_SYNC_ID);
  // Read before it's replaced, to know whether a review that could still be carried on was here
  const wasLive = review?.data === null ? (await loadReviewState()) !== null : false;
  applying = true;
  try {
    await applyRecordsNow(records);
  } finally {
    applying = false;
  }
  if (!review) return;
  const change: SyncedReviewChange = review.data === null ? { kind: 'gone', wasLive } : { kind: 'came' };
  reviewListeners.forEach((listener) => {
    try {
      listener(change);
    } catch (e) {
      console.warn('Taking over the synced review failed', e);
    }
  });
}

async function applyRecordsNow(records: SyncRecord[]): Promise<void> {
  const songs = records.filter((r) => r.kind === 'song');
  const words = records.filter((r) => r.kind === 'word');
  const keys = records.filter((r) => r.kind === 'key');
  applySyncedLookups(records.flatMap((r) => (r.kind === 'lookup' && r.data !== null ? [r.data] : [])));
  const books = records.filter((r) => r.kind === 'book');
  const snippets = records.filter((r) => r.kind === 'snippet');

  const replace = <T extends { id: string }>(items: T[], changes: SyncRecord[]): T[] => {
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const r of changes) {
      if (r.data === null) byId.delete(r.id);
      else byId.set(r.id, JSON.parse(r.data) as T);
    }
    return [...byId.values()];
  };
  if (songs.length > 0) {
    const next = replace(useStore.getState().songs, songs);
    useStore.setState({ songs: next });
    void persist(SONGS_KEY, () => JSON.stringify(useStore.getState().songs));
  }
  if (words.length > 0) {
    // Another device may still send a language as a code (LYR-681)
    const next = replace(useStore.getState().words, words).map(withLanguageName);
    useStore.setState({ words: next });
    void persist(WORDS_KEY, () => JSON.stringify(useStore.getState().words));
  }
  if (books.length > 0) {
    await useBooks.getState().loadBooks();
    await useBooks.getState().applyRemoteBooks(books.map((r) => ({ id: r.id, book: r.data === null ? null : (JSON.parse(r.data) as Book) })));
  }
  if (snippets.length > 0) {
    await useSnippets.getState().loadSnippets();
    await useSnippets.getState().applyRemote(snippets.map((r) => ({ id: r.id, snippet: r.data === null ? null : (JSON.parse(r.data) as Snippet) })));
  }
  if (keys.length > 0) {
    // This device keeps its own display settings before the synced ones change
    await keepDeviceSettings(LEARN_SETTINGS_KEY);
    await keepDeviceSettings(BOOK_SETTINGS_KEY);
    await flushWrites();
    for (const r of keys) {
      if (r.data === null) await AsyncStorage.removeItem(KEY_PREFIX + r.id);
      else await AsyncStorage.setItem(KEY_PREFIX + r.id, r.data);
    }
    // Settings the app holds in memory read their keys again; the rest are read when their screen opens
    const store = useStore.getState();
    await Promise.all([
      store.loadIgnoredWords(),
      store.loadKnownLists(),
      store.loadExcludedLanguages(),
      store.loadCompoundSplits(),
      store.loadLearnSettings(),
      keys.some((r) => r.id.startsWith('book_settings')) ? useBookSettings.getState().reload() : undefined,
      store.loadActivity(),
      reloadUsage(),
      keys.some((r) => r.id === 'reading_timer') ? useReadingSession.getState().reload() : undefined,
      reloadPersistedKeys(keys.map((r) => KEY_PREFIX + r.id)),
      // Picked sentences of a book's version (LYR-237), so another device's picks show at once
      keys.some((r) => KEY_PREFIX + r.id === BESIDE_PICKS_KEY) ? useBesideSentences.getState().reload() : undefined,
    ]);
  }
}

async function readLocalRecords(): Promise<SyncRecord[]> {
  // The time counted since its last save goes too
  await saveTime();
  await flushWrites();
  const entries = await AsyncStorage.multiGet(SYNCED_KEYS.map((k) => KEY_PREFIX + k));
  const keys: Record<string, string | null> = {};
  for (const [key, value] of entries) keys[key.slice(KEY_PREFIX.length)] = value;
  const { songs, words } = useStore.getState();
  // A lookup missing here is never a delete, so a failed read of them does no harm
  await loadKnownLookups();
  return localRecords(songs, words, keys, useBooks.getState().books, knownLookupTexts(), useSnippets.getState().snippets);
}

/**
 * Songs, words and books are sent from what the app holds, so each must have been read: an empty list from a
 * failed load would count as everything deleted here (LYR-476). One that failed is tried again first.
 */
async function loadForSync(): Promise<void> {
  if (!hasLoaded(SONGS_KEY)) await useStore.getState().loadSongs();
  if (!hasLoaded(WORDS_KEY)) await useStore.getState().loadWords();
  await useBooks.getState().loadBooks().catch(() => {});
  await useSnippets.getState().loadSnippets().catch(() => {});
  const failed = [[SONGS_KEY, 'songs'], [WORDS_KEY, 'words'], [BOOKS_KEY, 'books'], [SNIPPETS_KEY, 'snippets']].filter(([key]) => !hasLoaded(key)).map(([, name]) => name);
  if (failed.length > 0) {
    throw new Error(`The ${failed.join(' and ')} saved on this device couldn't be read, so nothing was synced. Restart the app to try again.`);
  }
}

/**
 * A synced list or setting that was here at the last sync and isn't stored at all now was wiped, not deleted: it
 * comes back from the cloud (LYR-476). The review left half way is removed when it ends, so that one is a delete.
 */
async function forgetWiped(state: SyncState): Promise<void> {
  const stored = await AsyncStorage.multiGet([SONGS_KEY, WORDS_KEY, BOOKS_KEY, SNIPPETS_KEY, ...SYNCED_KEYS.map((k) => KEY_PREFIX + k)]);
  let forgot = false;
  for (const [key, value] of stored) {
    if (value !== null) continue;
    const id = key.slice(KEY_PREFIX.length);
    if (key === SONGS_KEY) forgot = forgetHashes(state.hashes, 'song') || forgot;
    else if (key === WORDS_KEY) forgot = forgetHashes(state.hashes, 'word') || forgot;
    else if (key === BOOKS_KEY) forgot = forgetHashes(state.hashes, 'book') || forgot;
    else if (key === SNIPPETS_KEY) forgot = forgetHashes(state.hashes, 'snippet') || forgot;
    else if (id !== REVIEW_PROGRESS_SYNC_ID) forgot = forgetHashes(state.hashes, 'key', id) || forgot;
  }
  // Everything is pulled again, to bring back what's missing
  if (forgot) state.cursor = 0;
}

/** What the cloud says of an account no profile here has yet (LYR-602). Asked of the server, never of what's cached */
const cloudMark = (uid: string): CloudMark => ({
  isAdded: async () => (await getDocFromServer(doc(firestore(), 'users', uid, 'records', recordDocId(PROFILE_MARK)))).exists(),
  hasRecords: async () => !(await getDocsFromServer(query(recordsCollection(uid), limit(1)))).empty,
  // Of a kind older builds skip, and never deleted, so another device knows whose account it is
  markAdded: async () => {
    await push(uid, [PROFILE_MARK]);
    setProgress(null);
  },
});

let running: Promise<SyncResult | null> | null = null;
let again = false;

/** Sends this device's changes to the cloud and takes the cloud's, merging what both changed */
export function syncNow(): Promise<SyncResult | null> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let result: SyncResult | null = null;
    do {
      again = false;
      result = await syncOnce();
    } while (again);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}

async function syncOnce(): Promise<SyncResult | null> {
  const user = useSyncStatus.getState().user;
  if (!user) return null;
  // Each account syncs one profile only (LYR-602): asked before every sync, since another tab may have changed it
  if (!(await mayUseAccount(user.uid))) {
    dirty = true;
    useSyncStatus.setState({ error: "This account isn't linked with this profile, so nothing was synced." });
    return null;
  }
  useSyncStatus.setState({ syncing: true, error: null, progress: { phase: 'checking', done: 0, total: 0 } });
  try {
    dirty = false;
    await loadForSync();
    const local = await readLocalRecords();
    const state = await readState(user.uid);
    await forgetWiped(state);
    // The first sync on this device merges with the cloud; keep what was here, in case
    if (state.lastSyncAt === null && local.length > 0) {
      try {
        await saveSafetyCopy(JSON.stringify(await createBackup('Before first cloud sync')));
      } catch {
        // No file system (web): the merge keeps everything anyway
      }
    }
    const pulled = await pull(user.uid, state.cursor);
    // A first sync (no cursor) has just read every kind
    const unread: RecordKind[] = state.cursor === 0 ? [] : [...(state.booksRead ? [] : ['book' as const]), ...(state.lookupsRead ? [] : ['lookup' as const]), ...(state.snippetsRead ? [] : ['snippet' as const])];
    for (const kind of unread) {
      const pulledIds = new Set(pulled.records.filter((r) => r.kind === kind).map((r) => r.id));
      pulled.records.push(...(await pullAll(user.uid, kind)).filter((r) => !pulledIds.has(r.id)));
    }
    const plan = planSync(local, pulled.records, state.hashes);
    if (plan.apply.length > 0) await applyRecords(plan.apply);
    const sent = await push(user.uid, plan.push);
    const now = Date.now();
    const next: SyncState = { uid: user.uid, cursor: pulled.cursor, ...splitSnippetHashes(plan.hashes), lastSyncAt: now, booksRead: true, lookupsRead: true, snippetsRead: true };
    await AsyncStorage.setItem(SYNC_STATE_KEY, JSON.stringify(next));
    const result = { received: plan.apply.length, sent };
    // Words or books from another device may leave words on a book that isn't listed here (LYR-405)
    if (plan.apply.some((r) => r.kind === 'word' || r.kind === 'book')) void adoptOrphanedContexts();
    useSyncStatus.setState({ syncing: false, progress: null, lastSyncAt: now, lastResult: result });
    return result;
  } catch (e) {
    console.warn('Cloud sync failed', e);
    // What wasn't sent goes with the next sync
    dirty = true;
    useSyncStatus.setState({ syncing: false, progress: null, error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

let changeTimer: ReturnType<typeof setTimeout> | null = null;
/** Something was saved since the last sync started */
let dirty = false;

const scheduleState = () => ({ dirty, lastSyncAt: useSyncStatus.getState().lastSyncAt, now: Date.now() });

/** Syncs a little after a save (a quiz answer, a song or word saved or edited), once saves stop coming */
function syncSoon() {
  dirty = true;
  if (!useSyncStatus.getState().user) return;
  if (changeTimer) clearTimeout(changeTimer);
  changeTimer = setTimeout(() => {
    changeTimer = null;
    void syncNow();
  }, CHANGE_DELAY_MS);
}

const REVIEW_DOC = docId('key', REVIEW_PROGRESS_SYNC_ID);
const TIMER_DOC = docId('key', 'reading_timer');
/** The quick look at one of the cloud's records, at most this often */
const LOOK_MS = 10_000;
const lastLooks: Record<string, number> = {};

async function lookFor(id: string): Promise<void> {
  const user = useSyncStatus.getState().user;
  const now = Date.now();
  if (!user || running || now - (lastLooks[id] ?? 0) < LOOK_MS) return;
  lastLooks[id] = now;
  try {
    const snap = await getDoc(doc(firestore(), 'users', user.uid, 'records', id));
    if (!snap.exists()) return;
    const v = snap.data();
    const cloudHash = hashText(v.deleted ? null : String(v.data));
    const state = await readState(user.uid);
    if (cloudHash !== (state.hashes[id] ?? 'deleted')) void syncNow();
  } catch {
    // Offline: the next sync brings it
  }
}

/**
 * Coming back to the app (or, on the web, to its window) soon after a sync doesn't sync again, but a review
 * may have moved on another device meanwhile, or the reading timer: one document read each tells, and only
 * then does it sync (LYR-204, LYR-556)
 */
function lookElsewhere(): void {
  void lookFor(REVIEW_DOC);
  void lookFor(TIMER_DOC);
}

/** The reader is opened: the session may have gone on, or ended, on another device */
export const lookForTimerElsewhere = () => void lookFor(TIMER_DOC);

let started = false;

/** Starts syncing whenever someone is signed in: now, on changes, and when the app comes back or goes away */
export function startCloudSync(): void {
  if (started || !canSignIn) return;
  started = true;
  // The sign-in is the open profile's, so it waits until that's known
  void openProfile().then(startSyncing, (e) => {
    started = false;
    console.warn('Cloud sync: the open profile is unknown', e);
  });
}

function startSyncing(): void {
  void (async () => {
    const json = await AsyncStorage.getItem(SYNC_STATE_KEY).catch(() => null);
    const saved = json ? (JSON.parse(json) as SyncState) : null;
    if (saved) useSyncStatus.setState({ lastSyncAt: saved.lastSyncAt });
  })();
  void AsyncStorage.getItem(CACHED_USER_KEY)
    .then((json) => {
      // Only until Firebase answers; its answer wins
      if (json && !useSyncStatus.getState().authReady) useSyncStatus.setState({ cachedUser: JSON.parse(json) as CloudUser });
    })
    .catch(() => {});
  let restored = true;
  onCloudUser((user) => {
    // The first answer is the sign-in this profile had; later ones are new
    const first = restored;
    restored = false;
    if (!user) {
      useSyncStatus.setState({ user: null, authReady: true, cachedUser: null });
      rememberUser(null);
      return;
    }
    // A refusal is shown by whoever asked to sign in
    void settleUser(user, first).catch(() => {});
  });
  useStore.subscribe((state, prev) => {
    if (!applying && (state.songs !== prev.songs || state.words !== prev.words)) syncSoon();
  });
  useBooks.subscribe((state, prev) => {
    if (!applying && state.loaded && state.books !== prev.books) syncSoon();
  });
  useSnippets.subscribe((state, prev) => {
    if (!applying && state.loaded && state.snippets !== prev.snippets) syncSoon();
  });
  const synced = new Set(SYNCED_KEYS.map((k) => KEY_PREFIX + k));
  onPersist((key) => {
    if (applying) return;
    if (synced.has(key)) syncSoon();
    // Lookups come in one after another as a song scrolls: they wait for the next change, or for leaving the app
    else if (isKnownLookupKey(key)) dirty = true;
  });
  AppState.addEventListener('change', (appState) => {
    if (!useSyncStatus.getState().user) return;
    if (!syncOnAppState(appState, scheduleState())) {
      if (appState === 'active') lookElsewhere();
      return;
    }
    if (changeTimer) clearTimeout(changeTimer);
    changeTimer = null;
    void syncNow();
  });
  // The web page can stay visible while another window (or the phone) is used: coming back to it looks too
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('focus', lookElsewhere);

}

/** Keeps who is signed in, so the next launch can show them before the network answers */
function rememberUser(user: CloudUser | null): void {
  const { uid, displayName, email, photoURL } = user ?? {};
  const save = user ? AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify({ uid, displayName, email, photoURL })) : AsyncStorage.removeItem(CACHED_USER_KEY);
  void save.catch(() => {});
}

let settling: { uid: string; done: Promise<void> } | null = null;

/**
 * Takes a signed-in account as the open profile's, once it's linked with it (LYR-602). Until then nobody counts as
 * signed in, so nothing syncs. One that belongs to another profile, or can't be checked, is signed out again. Both
 * Firebase and the Sign in button come here, so one check answers both.
 */
function settleUser(user: CloudUser, restored: boolean): Promise<void> {
  if (settling?.uid === user.uid) return settling.done;
  const done = (async () => {
    try {
      await claimAccount(user, cloudMark(user.uid), { restored });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // The sign-in this profile already had stays: only a check that failed, tried again at the next start
      if (restored && !(e instanceof AccountRefused)) {
        useSyncStatus.setState({ user: null, authReady: true, error: message });
        throw e;
      }
      await signOutCloud().catch(() => {});
      useSyncStatus.setState({ user: null, cachedUser: null, authReady: true });
      rememberUser(null);
      throw e instanceof AccountRefused ? e : new Error(isOfflineError(`${message} ${(e as { code?: string }).code ?? ''}`) ? "This account couldn't be checked without internet. Try again when you're online." : message);
    }
    useSyncStatus.setState({ user, cachedUser: user, authReady: true, error: null });
    rememberUser(user);
    void syncNow();
  })();
  settling = { uid: user.uid, done };
  const forget = () => {
    if (settling?.done === done) settling = null;
  };
  done.then(forget, forget);
  return done;
}

export async function signIn(): Promise<void> {
  await settleUser(await signInWithGoogle(), false);
}

/** Resolves once no sync is running, e.g. before another profile is opened */
export const syncDone = async (): Promise<void> => {
  while (running) await running.catch(() => null);
};

/** Signs out, keeping this device's data; the next sign-in merges with the cloud again */
export async function signOut(): Promise<void> {
  await signOutCloud();
  useSyncStatus.setState({ user: null, cachedUser: null, lastSyncAt: null, lastResult: null, error: null });
  rememberUser(null);
}
