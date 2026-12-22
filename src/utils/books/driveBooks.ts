import type { Book } from '../../types';

/**
 * Books on Google Drive (LYR-219), the parts with no network or storage: which books still need saving, the
 * files' names in the app's hidden Drive folder, and which EPUBs in the import folder are new.
 */

/** The app's own hidden Drive folder: only Lyricsionary sees it, and Google treats it as a non-sensitive scope */
export const APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
/** Reading the import folder: Google lets an app see files a person drops into a folder only with this one */
export const READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

/** The Drive settings, synced as a storage key so every device signed in to the account follows them */
export interface DriveBooksSettings {
  /** Each book's text and cover are kept in the app's Drive folder */
  keep: boolean;
  /** EPUBs in this folder are imported when the app opens */
  folder?: { id: string; name: string };
}

export const DRIVE_SETTINGS_KEY = '@lyricsionary_drive_books';
export const DRIVE_SEEN_KEY = '@lyricsionary_drive_inbox_seen';

export function readDriveSettings(json: string | null): DriveBooksSettings {
  try {
    const v = json ? (JSON.parse(json) as Partial<DriveBooksSettings>) : null;
    if (!v || typeof v !== 'object') return { keep: false };
    const folder = v.folder && typeof v.folder.id === 'string' && typeof v.folder.name === 'string' ? { id: v.folder.id, name: v.folder.name } : undefined;
    return { keep: v.keep === true, ...(folder ? { folder } : {}) };
  } catch {
    return { keep: false };
  }
}

/** The scopes the settings need */
export function scopesFor(settings: DriveBooksSettings): string[] {
  return settings.folder ? [APPDATA_SCOPE, READONLY_SCOPE] : [APPDATA_SCOPE];
}

const safeId = (bookId: string) => bookId.replace(/[^\w-]/g, '_');
export const textFileName = (bookId: string) => `book-${safeId(bookId)}.json`;
export const coverFileName = (bookId: string) => `book-${safeId(bookId)}.cover.txt`;

/** The book id a file in the app's folder belongs to, or null for a file that isn't a book's */
export function bookIdOfFile(name: string): string | null {
  const m = /^book-([\w-]+)\.(?:json|cover\.txt)$/.exec(name);
  return m ? m[1] : null;
}

/** What a book on this device still has to send to Drive: its text, its cover, both or nothing */
export function driveWork(book: Book): { text: boolean; cover: boolean } {
  if (book.notHere) return { text: false, cover: false };
  const hasCover = !!(book.hasCover || book.cover);
  return {
    // A text rebuilt after it was saved (LYR-227) goes again
    text: !book.driveAt || (book.textAt ?? 0) > book.driveAt,
    cover: hasCover && (book.driveCoverAt ?? -1) < (book.coverAt ?? 0),
  };
}

export const needsSaving = (book: Book) => {
  const work = driveWork(book);
  return work.text || work.cover;
};

/** A file in the import folder, as Drive lists it */
export interface InboxFile {
  id: string;
  name: string;
  size?: string;
}

/** The import folder's EPUBs not imported or seen yet, oldest name first so a series comes in order */
export function newInboxFiles(files: InboxFile[], seen: Iterable<string>, books: Pick<Book, 'driveFileId'>[]): InboxFile[] {
  const known = new Set(seen);
  for (const b of books) if (b.driveFileId) known.add(b.driveFileId);
  return files.filter((f) => /\.epub$/i.test(f.name) && !known.has(f.id)).sort((a, b) => a.name.localeCompare(b.name));
}

/** Drive's query for a folder's EPUBs. Folder ids are letters, digits, - and _, but quotes are escaped anyway */
export function inboxQuery(folderId: string): string {
  const id = folderId.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `'${id}' in parents and trashed = false and (mimeType = 'application/epub+zip' or name contains '.epub')`;
}

/** Drive's query for the folders in a folder ('root' is My Drive) */
export function foldersQuery(parentId: string): string {
  const id = parentId.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `'${id}' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'`;
}

/** The one request body Drive takes to create a file with its name, folder and content */
export function multipartBody(metadata: object, content: string, contentType: string, boundary: string): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${contentType}`,
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/** "4.1 MB", "640 KB" */
export function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
