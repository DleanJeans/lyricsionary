import type { BookText } from '../types';
import { createWebStore } from './webStore';
import { resplitBookText } from '../utils/books/sentences';

/**
 * A book's text on web (Books mode, LYR-187), in its own IndexedDB database. Not in the app's key-value store
 * (webAsyncStorage), which reads everything into memory at start: a novel is about 0.3 to 1 MB of text.
 */

const store = createWebStore('lyricsionary-books', 'texts');

export async function saveBookText(text: BookText): Promise<void> {
  await store.put(text.bookId, JSON.stringify(text));
}

export async function loadBookText(bookId: string): Promise<BookText | null> {
  const json = await store.get(bookId);
  return json ? resplitBookText(JSON.parse(json) as BookText) : null;
}

export async function deleteBookText(bookId: string): Promise<void> {
  await store.remove(bookId);
}

// The books' ranked words (services/bookCounts), beside the texts under a key no book has
const COUNTS_KEY = '__word-counts';

export async function saveBookCounts(json: string): Promise<void> {
  await store.put(COUNTS_KEY, json);
}

export async function loadBookCounts(): Promise<string | null> {
  return store.get(COUNTS_KEY);
}

// A copy of an EPUB kept until it's uploaded to the Drive folder (LYR-484), so an upload can be tried again later
const uploads = createWebStore<Uint8Array>('lyricsionary-book-uploads', 'files');

export async function saveUploadCopy(bookId: string, data: Uint8Array): Promise<void> {
  await uploads.put(bookId, data);
}

export async function loadUploadCopy(bookId: string): Promise<Uint8Array | null> {
  return uploads.get(bookId);
}

export async function deleteUploadCopy(bookId: string): Promise<void> {
  await uploads.remove(bookId);
}

/**
 * A picked EPUB that can be read again (LYR-359): the browser's handle on the file. Only Chrome and Edge give one
 * (the File System Access API); elsewhere every read asks for the file again. No copy of the EPUB is kept.
 */
export type PickedBookFile = { name: string; data: Uint8Array; ref?: BookFileRef };
export type BookFileRef = FileSystemFileHandle;

const files = createWebStore<BookFileRef>('lyricsionary-book-files', 'handles');

export async function saveBookFileRef(bookId: string, ref: BookFileRef): Promise<void> {
  await files.put(bookId, ref);
}

export async function loadBookFileRef(bookId: string): Promise<BookFileRef | null> {
  return files.get(bookId);
}

export async function deleteBookFileRef(bookId: string): Promise<void> {
  await files.remove(bookId);
}

type ReadPermission = { mode: 'read' };
type PermissionHandle = BookFileRef & {
  queryPermission?: (d: ReadPermission) => Promise<PermissionState>;
  requestPermission?: (d: ReadPermission) => Promise<PermissionState>;
};

/** Whether the browser still allows reading the file without asking */
export async function canReadQuietly(ref: BookFileRef): Promise<boolean> {
  const handle = ref as PermissionHandle;
  if (!handle.queryPermission) return true;
  return (await handle.queryPermission({ mode: 'read' }).catch(() => 'denied')) === 'granted';
}

/** The bytes of a file picked before; throws when it was moved or deleted, or the browser doesn't allow it */
export async function readBookFile(ref: BookFileRef): Promise<Uint8Array> {
  const handle = ref as PermissionHandle;
  // After the browser restarts it asks once more, which needs the click that led here
  if (handle.queryPermission && (await handle.queryPermission({ mode: 'read' })) !== 'granted') {
    if ((await handle.requestPermission?.({ mode: 'read' })) !== 'granted') throw new Error("The browser didn't allow reading the file.");
  }
  return new Uint8Array(await (await handle.getFile()).arrayBuffer());
}

type OpenFilePicker = (options: { types: { description: string; accept: Record<string, string[]> }[] }) => Promise<BookFileRef[]>;

/** Asks for an EPUB file and returns its bytes and name, or null when nothing was picked */
export async function pickBookFile(): Promise<PickedBookFile | null> {
  const openPicker = (globalThis as { showOpenFilePicker?: OpenFilePicker }).showOpenFilePicker;
  if (openPicker) {
    try {
      const [ref] = await openPicker({ types: [{ description: 'EPUB books', accept: { 'application/epub+zip': ['.epub'] } }] });
      const file = await ref.getFile();
      return { name: file.name, data: new Uint8Array(await file.arrayBuffer()), ref };
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name === 'AbortError') return null;
      // Too long since the click (after the saved file couldn't be read): the next click opens the picker
      if (name === 'SecurityError') throw new Error("The saved file couldn't be opened. Choose Reimport again to pick it.");
      throw e;
    }
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.epub,application/epub+zip';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.arrayBuffer().then((buffer) => resolve({ name: file.name, data: new Uint8Array(buffer) }), reject);
    };
    // Closing the dialog without a file
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
