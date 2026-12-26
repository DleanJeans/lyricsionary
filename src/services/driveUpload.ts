import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { markSeen, useDriveBooks, withToken } from './driveBooks';
import { deleteUploadCopy, loadUploadCopy, saveUploadCopy } from './bookText';
import { DriveError, listFiles, readFileBytes, trashFile, uploadToFolder } from './drive';
import { useBooks } from '../store/useBooks';
import { hashBytes } from '../utils/books/epub';
import { freeName, inboxQuery, UPLOAD_SCOPES, uploadName } from '../utils/books/driveBooks';
import { uploadedAsNotice, uploadSkippedNotice, type BooksNotice } from '../utils/books/notices';
import type { Book } from '../types';

/**
 * EPUBs from a device uploaded to the Drive import folder (LYR-484). A copy of the file waits on this device until
 * it's there, so an upload survives being offline or closing the app. Nothing in the folder is ever overwritten.
 */

/** What still has to be uploaded; only about this device */
export const DRIVE_UPLOADS_KEY = '@lyricsionary_drive_uploads';
const RETRY_MS = 30_000;

interface Queued {
  bookId: string;
  name: string;
}

export interface UploadStatus {
  state: 'uploading' | 'waiting' | 'failed' | 'allow' | 'done';
  part?: number;
  error?: string;
}

export const useDriveUploads = create<{ items: Record<string, UploadStatus>; notice: BooksNotice | null }>(() => ({ items: {}, notice: null }));

function setStatus(bookId: string, status: UploadStatus | null) {
  const items = { ...useDriveUploads.getState().items };
  if (status) items[bookId] = status;
  else delete items[bookId];
  useDriveUploads.setState({ items });
}

async function readQueue(): Promise<Queued[]> {
  try {
    const json = await AsyncStorage.getItem(DRIVE_UPLOADS_KEY);
    const list: unknown = json ? JSON.parse(json) : [];
    return Array.isArray(list) ? list.filter((q): q is Queued => typeof q?.bookId === 'string' && typeof q?.name === 'string') : [];
  } catch {
    return [];
  }
}

// One change at a time, so two don't write over each other
let writing: Promise<unknown> = Promise.resolve();
function changeQueue(change: (queue: Queued[]) => Queued[]): Promise<void> {
  const next = writing.then(async () => AsyncStorage.setItem(DRIVE_UPLOADS_KEY, JSON.stringify(change(await readQueue()))));
  writing = next.catch(() => {});
  return next;
}

/** From a click: asks Google to allow adding files to Drive, if it isn't allowed yet */
export const allowUpload = (): Promise<boolean> => withToken(UPLOAD_SCOPES, true, async () => true).then((ok) => !!ok, () => false);

/** Puts a book's EPUB in line for the Drive folder and starts uploading */
export async function queueUpload(book: Pick<Book, 'id' | 'title'>, data: Uint8Array, fileName?: string): Promise<void> {
  try {
    await saveUploadCopy(book.id, data);
    await changeQueue((q) => [...q.filter((x) => x.bookId !== book.id), { bookId: book.id, name: uploadName(fileName, book.title) }]);
  } catch (e) {
    setStatus(book.id, { state: 'failed', error: `The file couldn't be kept for uploading: ${e instanceof Error ? e.message : String(e)}` });
    return;
  }
  setStatus(book.id, { state: 'uploading', part: 0 });
  void resumeUploads();
}

/** Drops a book's waiting upload, e.g. when it's deleted */
export async function cancelUpload(bookId: string): Promise<void> {
  setStatus(bookId, null);
  await changeQueue((q) => q.filter((x) => x.bookId !== bookId));
  await deleteUploadCopy(bookId).catch(() => {});
}

let running: Promise<void> | null = null;
let runAgain = false;
let askAgain = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/** Uploads what waits. With `interactive` (from a click), Google may ask to be allowed */
export function resumeUploads({ interactive = false }: { interactive?: boolean } = {}): Promise<void> {
  if (running) {
    runAgain = true;
    askAgain ||= interactive;
    return running;
  }
  running = (async () => {
    for (const item of await readQueue()) await uploadOne(item, interactive);
  })().finally(() => {
    running = null;
    if (runAgain) {
      const ask = askAgain;
      runAgain = askAgain = false;
      void resumeUploads({ interactive: ask });
    } else if (!retryTimer && Object.values(useDriveUploads.getState().items).some((s) => s.state === 'waiting')) {
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void resumeUploads();
      }, RETRY_MS);
    }
  });
  return running;
}

async function uploadOne({ bookId, name }: Queued, interactive: boolean): Promise<void> {
  await useBooks.getState().loadBooks();
  const book = useBooks.getState().books.find((b) => b.id === bookId);
  const folder = useDriveBooks.getState().settings.folder;
  if (!book) return cancelUpload(bookId);
  // No folder any more, or signed out: it waits
  if (!folder) return;
  const data = await loadUploadCopy(bookId).catch(() => null);
  if (!data) return cancelUpload(bookId);
  try {
    const sent = await withToken(UPLOAD_SCOPES, interactive, async (token) => {
      setStatus(bookId, { state: 'uploading', part: 0 });
      const files = await listFiles(token, { q: inboxQuery(folder.id) });
      const hash = hashBytes(data);
      // The same file, whatever it's called, isn't uploaded twice
      for (const file of files) {
        if (Number(file.size) !== data.length) continue;
        if (hashBytes(await readFileBytes(token, file.id)) !== hash) continue;
        useDriveUploads.setState({ notice: uploadSkippedNotice(book.title) });
        return { id: file.id, uploaded: false };
      }
      const free = freeName(name, files.map((f) => f.name));
      const saved = await uploadToFolder(token, folder.id, free, data, (part) => setStatus(bookId, { state: 'uploading', part }));
      if (free !== name) useDriveUploads.setState({ notice: uploadedAsNotice(name, free) });
      return { id: saved.id, uploaded: true };
    });
    if (!sent) {
      setStatus(bookId, { state: 'allow' });
      return;
    }
    await markSeen(sent.id);
    useBooks.getState().patchBook(bookId, { driveFileId: sent.id, driveFileReplaced: false, driveUploaded: sent.uploaded });
    await changeQueue((q) => q.filter((x) => x.bookId !== bookId));
    await deleteUploadCopy(bookId).catch(() => {});
    setStatus(bookId, { state: 'done' });
  } catch (e) {
    setStatus(bookId, uploadFailure(e));
  }
}

/** Offline waits and tries again by itself; anything Drive turned down says why, with a Retry */
export function uploadFailure(e: unknown): UploadStatus {
  const text = e instanceof Error ? e.message : String(e);
  if (!(e instanceof DriveError) && /network|fetch|timeout|offline/i.test(text)) return { state: 'waiting' };
  // A folder the app may read but not add to answers as if it weren't there
  if (e instanceof DriveError && (e.status === 404 || e.status === 403) && !/quota/i.test(text)) {
    return { state: 'failed', error: `Google didn't let the app add a file to this folder (${text}).` };
  }
  return { state: 'failed', error: text };
}

/** Moves the EPUB the app uploaded for a deleted book to Drive's trash. Call it from a click */
export async function trashUploadedFile(fileId: string): Promise<boolean> {
  return withToken(UPLOAD_SCOPES, true, async (token) => {
    await trashFile(token, fileId);
    return true;
  }).then((ok) => !!ok, () => false);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('online', () => void resumeUploads());
