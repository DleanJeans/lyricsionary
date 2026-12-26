import type { Book } from '../types';
import { canReadQuietly, deleteBookFileRef, loadBookFileRef, readBookFile } from './bookText';
import { readDriveFolderFile } from './driveBooks';

/**
 * A book's EPUB read again without asking for it (LYR-359): the file picked for it on this device, else the Drive
 * file it was imported from. Null when there is neither, or it's gone: then Reimport opens the file picker.
 * Call it from a click, since Drive and the web may have to ask to be allowed.
 */
export async function readSavedBookFile(book: Book): Promise<Uint8Array | null> {
  const ref = await loadBookFileRef(book.id).catch(() => null);
  if (ref) {
    try {
      return await readBookFile(ref);
    } catch (e) {
      console.warn("Reading the book's saved file failed", e);
      await forgetBookFile(book.id);
    }
  }
  return book.driveFileId && !book.driveFileReplaced ? readDriveFolderFile(book.driveFileId) : null;
}

/** The same without ever asking for anything: null when it would take a click. Nothing is forgotten. */
export async function readSavedBookFileQuietly(book: Book): Promise<Uint8Array | null> {
  const ref = await loadBookFileRef(book.id).catch(() => null);
  if (ref && (await canReadQuietly(ref))) {
    const data = await readBookFile(ref).catch(() => null);
    if (data) return data;
  }
  return book.driveFileId && !book.driveFileReplaced ? readDriveFolderFile(book.driveFileId, { interactive: false }).catch(() => null) : null;
}

/** A saved file that can't be read, or isn't this book: the next Reimport asks for one */
export const forgetBookFile = (bookId: string) => deleteBookFileRef(bookId).catch(() => {});
