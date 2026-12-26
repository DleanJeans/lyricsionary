import AsyncStorage from '@react-native-async-storage/async-storage';
import { perfTime } from '../utils/perfLog';

// AsyncStorage has no transaction primitive. Serialize writes so a slower
// earlier operation cannot finish after and overwrite a newer in-memory state.
let storageWriteQueue: Promise<void> = Promise.resolve();

/**
 * How long a write waits, so a tap's change is drawn first and turning its data (thousands of saved
 * words) into text doesn't hold the screen up; changes to the same key in the meantime are written once
 */
const WRITE_DELAY_MS = 400;

const pending = new Map<string, { serialize: () => string; waiters: { resolve: () => void; reject: (e: unknown) => void }[] }>();
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Saves a value under a key a moment later, with the latest value given for the key by then. Pass a
 * function to turn the value into text only when it's written. Resolves once it's written.
 */
const persistListeners = new Set<(key: string) => void>();

/** Calls back with the key of each save, e.g. for cloud sync to send changes */
export function onPersist(listener: (key: string) => void): () => void {
  persistListeners.add(listener);
  return () => persistListeners.delete(listener);
}

/** Tells the save listeners (cloud sync) about a key written straight to storage, without persist */
export function notifyStored(key: string): void {
  persistListeners.forEach((listener) => listener(key));
}

/**
 * Keys whose saved value couldn't be read (LYR-476). What the app holds for one is empty, so saving it would
 * replace the stored data with next to nothing: persist skips them until a read works.
 */
const unread = new Set<string>();
const read = new Set<string>();

export function noteLoaded(key: string): void {
  read.add(key);
  unread.delete(key);
}

export function noteLoadFailed(key: string): void {
  // A later read that fails leaves what was read before, which is safe to save
  if (!read.has(key)) unread.add(key);
}

/** The stored text could be read this time, so what's made from it may be written back while loading goes on */
export function allowWrites(key: string): void {
  unread.delete(key);
}

export const hasLoaded = (key: string) => read.has(key);
export const loadFailed = (key: string) => unread.has(key);

export function persist(key: string, value: string | (() => string)): Promise<void> {
  if (unread.has(key)) {
    console.warn(`Not saving ${key}: what's stored couldn't be read, and would be lost`);
    return Promise.resolve();
  }
  persistListeners.forEach((listener) => listener(key));
  return new Promise((resolve, reject) => {
    const waiters = pending.get(key)?.waiters ?? [];
    waiters.push({ resolve, reject });
    pending.set(key, { serialize: typeof value === 'string' ? () => value : value, waiters });
    if (!timer) timer = setTimeout(flushWrites, WRITE_DELAY_MS);
  });
}

/** Resolves once the values waiting now are written, without hurrying them */
export function writesDone(): Promise<void> {
  const waiting = [...pending.values()].map(({ waiters }) => new Promise<void>((resolve) => waiters.push({ resolve, reject: () => resolve() })));
  return Promise.all(waiting).then(() => storageWriteQueue);
}

/** Writes every waiting value now, e.g. before a backup reads storage or the app goes to the background */
export function flushWrites(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const writes = [...pending].map(([key, { serialize, waiters }]) => {
    const write = storageWriteQueue.then(() => AsyncStorage.setItem(key, perfTime(`write ${key.replace('@lyricsionary_', '')}`, serialize)));
    storageWriteQueue = write.catch(() => {});
    write.then(
      () => waiters.forEach((w) => w.resolve()),
      (e) => waiters.forEach((w) => w.reject(e))
    );
    return write.catch(() => {});
  });
  pending.clear();
  return Promise.all(writes).then(() => {});
}
