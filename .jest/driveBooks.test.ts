import { create } from 'zustand';
import type { Book } from '../src/types';
import { bookRecordData, docId, hashText, localRecords, mergeBooks, mergeRecord, planSync, RECORD_KINDS } from '../src/services/sync/records';
import {
  APPDATA_SCOPE, bookIdOfFile, coverFileName, driveWork, inboxQuery, multipartBody, needsSaving, newInboxFiles, READONLY_SCOPE, readDriveSettings,
  scopesFor, textFileName,
} from '../src/utils/books/driveBooks';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'android' } }));
const savedTexts = new Map<string, unknown>();
vi.mock('../src/services/bookText', () => ({
  saveBookText: async (text: { bookId: string }) => void savedTexts.set(text.bookId, text),
  loadBookText: async (id: string) => savedTexts.get(id) ?? null,
  deleteBookFileRef: async () => {},
  deleteBookText: async (id: string) => void savedTexts.delete(id),
  pickBookFile: async () => null,
}));
const savedCovers = new Map<string, string>();
vi.mock('../src/services/bookCover', () => ({
  saveBookCover: async (id: string, cover: string) => void savedCovers.set(id, cover),
  loadBookCover: async (id: string) => savedCovers.get(id) ?? null,
  deleteBookCover: async (id: string) => void savedCovers.delete(id),
}));
const syncStatus = create(() => ({ user: { uid: 'u', email: 'a@b.c' } as { uid: string; email: string } | null, lastSyncAt: null as number | null }));
vi.mock('../src/services/sync/cloudSync', () => ({ useSyncStatus: syncStatus }));
vi.mock('../src/services/driveAuth', () => ({
  canUseDrive: () => true,
  prepareDriveAuth: async () => {},
  driveToken: vi.fn(async () => 'token'),
  forgetDriveToken: async () => {},
}));
// Drive's app folder, in memory
const driveFiles = new Map<string, { id: string; name: string; text: string }>();
vi.mock('../src/services/drive', () => ({
  DriveError: class extends Error {},
  listAppFiles: async () => [...driveFiles.values()].map(({ id, name, text }) => ({ id, name, size: String(text.length) })),
  listFiles: async () => [],
  saveAppFile: async (_t: string, name: string, text: string, _c: string, existingId?: string) => {
    const id = existingId ?? `f-${name}`;
    driveFiles.set(id, { id, name, text });
    return { id, name, size: String(text.length) };
  },
  readFileText: async (_t: string, id: string) => driveFiles.get(id)!.text,
  readFileBytes: async () => new Uint8Array(),
  deleteFile: async (_t: string, id: string) => void driveFiles.delete(id),
}));

const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id, title: id, languages: ['German'], format: 'epub', fileHash: `h-${id}`, chapters: [{ title: 'One', paragraphs: 3 }], wordCount: 10,
  importedAt: 1, position: { chapter: 0, paragraph: 0 }, ...extra,
});

describe('Books in cloud sync (LYR-219)', () => {
  it('reads book records, a kind builds before it skip', () => {
    expect(RECORD_KINDS).toContain('book');
  });

  it("syncs a book's entry without what's only about this device, and an old book's cover goes to Drive instead", () => {
    const data = JSON.parse(bookRecordData(book('b', { notHere: true, cover: 'data:image/png;base64,AAAA', driveAt: 5 })));
    expect(data.notHere).toBeUndefined();
    expect(data.cover).toBeUndefined();
    expect(data.hasCover).toBe(true);
  });

  it('syncs only books saved to Drive, which another device can download', () => {
    const records = localRecords([], [], {}, [book('saved', { driveAt: 5 }), book('local')]);
    expect(records.map((r) => r.id)).toEqual(['saved']);
  });

  it('keeps the book changed last, the newest Drive copy and the opens of both', () => {
    const local = book('b', { updatedAt: 10, position: { chapter: 2, paragraph: 4 }, openCount: 5, driveAt: 3, textBytes: 100 });
    const remote = book('b', { updatedAt: 20, position: { chapter: 3, paragraph: 0 }, openCount: 2, driveAt: 1 });
    const merged = mergeBooks(local, remote);
    expect(merged.position).toEqual({ chapter: 3, paragraph: 0 });
    expect(merged.openCount).toBe(5);
    expect(merged.driveAt).toBe(3);
    expect(merged.textBytes).toBe(100);
  });

  it('merges book records changed on both devices', () => {
    const local = { kind: 'book' as const, id: 'b', data: bookRecordData(book('b', { updatedAt: 30, driveAt: 1 })) };
    const remote = { kind: 'book' as const, id: 'b', data: bookRecordData(book('b', { updatedAt: 10, driveAt: 2 })) };
    const merged = JSON.parse(mergeRecord(local, remote).data!);
    expect(merged.updatedAt).toBe(30);
    expect(merged.driveAt).toBe(2);
  });

  it('keeps the import folder files seen on either device', () => {
    const local = { kind: 'key' as const, id: 'drive_inbox_seen', data: '["a","b"]' };
    const remote = { kind: 'key' as const, id: 'drive_inbox_seen', data: '["b","c"]' };
    expect(JSON.parse(mergeRecord(local, remote).data!).sort()).toEqual(['a', 'b', 'c']);
  });

  it('takes a book from another device, and deletes one deleted there', () => {
    const remote = [{ kind: 'book' as const, id: 'new', data: bookRecordData(book('new', { driveAt: 1 })) }];
    expect(planSync([], remote, {}).apply.map((r) => r.id)).toEqual(['new']);
    const mine = localRecords([], [], {}, [book('gone', { driveAt: 1 })]);
    const hashes = { [docId('book', 'gone')]: hashText(mine[0].data) };
    const plan = planSync(mine, [{ kind: 'book', id: 'gone', data: null }], hashes);
    expect(plan.apply).toEqual([{ kind: 'book', id: 'gone', data: null }]);
  });
});

describe('Drive book files (LYR-219)', () => {
  it('names each book its own files, and tells which book a file is', () => {
    expect(textFileName('a-1')).toBe('book-a-1.json');
    expect(coverFileName('a-1')).toBe('book-a-1.cover.txt');
    expect(bookIdOfFile('book-a-1.cover.txt')).toBe('a-1');
    expect(bookIdOfFile('other.json')).toBeNull();
  });

  it('sends the text once and the cover again after it changes, and nothing for a book not here', () => {
    expect(driveWork(book('b'))).toEqual({ text: true, cover: false });
    expect(driveWork(book('b', { driveAt: 1, hasCover: true, coverAt: 9, driveCoverAt: 5 }))).toEqual({ text: false, cover: true });
    expect(driveWork(book('b', { driveAt: 1, hasCover: true, driveCoverAt: 0 }))).toEqual({ text: false, cover: false });
    expect(needsSaving(book('b', { notHere: true }))).toBe(false);
  });

  it('builds the body Drive takes to create a file', () => {
    const body = multipartBody({ name: 'x', parents: ['appDataFolder'] }, '{"a":1}', 'application/json', 'B');
    expect(body).toBe('--B\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"x","parents":["appDataFolder"]}\r\n--B\r\nContent-Type: application/json\r\n\r\n{"a":1}\r\n--B--\r\n');
  });

  it('reads the Drive settings, dropping what is broken, and asks to read Drive only with a folder', () => {
    expect(readDriveSettings(null)).toEqual({ keep: false });
    expect(readDriveSettings('{bad')).toEqual({ keep: false });
    expect(readDriveSettings('{"keep":true,"folder":{"id":"f"}}')).toEqual({ keep: true });
    expect(scopesFor({ keep: true })).toEqual([APPDATA_SCOPE]);
    expect(scopesFor({ keep: true, folder: { id: 'f', name: 'Books' } })).toEqual([APPDATA_SCOPE, READONLY_SCOPE]);
  });
});

describe('Drive import folder (LYR-219)', () => {
  it('imports only EPUBs not seen or imported yet, in name order', () => {
    const files = [
      { id: '3', name: 'b.epub' },
      { id: '1', name: 'seen.epub' },
      { id: '2', name: 'notes.txt' },
      { id: '4', name: 'A.EPUB' },
      { id: '5', name: 'mine.epub' },
    ];
    expect(newInboxFiles(files, ['1'], [{ driveFileId: '5' }]).map((f) => f.id)).toEqual(['4', '3']);
  });

  it("quotes the folder id in Drive's query", () => {
    expect(inboxQuery("a'b")).toBe("'a\\'b' in parents and trashed = false and (mimeType = 'application/epub+zip' or name contains '.epub')");
  });
});

describe('Books store and Drive (LYR-219)', () => {
  beforeEach(async () => {
    const { useBooks } = await import('../src/store/useBooks');
    await useBooks.getState().loadBooks();
    useBooks.setState({ books: [] });
    savedTexts.clear();
    savedCovers.clear();
    driveFiles.clear();
  });

  it("lists a book from another device without its text, and keeps this device's own state on later changes", async () => {
    const { useBooks } = await import('../src/store/useBooks');
    await useBooks.getState().applyRemoteBooks([{ id: 'r', book: book('r', { driveAt: 1 }) }]);
    expect(useBooks.getState().books[0].notHere).toBe(true);
    useBooks.getState().patchBook('r', { notHere: false });
    await useBooks.getState().applyRemoteBooks([{ id: 'r', book: book('r', { driveAt: 1, position: { chapter: 1, paragraph: 2 } }) }]);
    expect(useBooks.getState().books[0]).toMatchObject({ notHere: false, position: { chapter: 1, paragraph: 2 } });
  });

  it("deletes a book deleted on another device, with its text, and keeps a removed book's entry", async () => {
    const { useBooks } = await import('../src/store/useBooks');
    useBooks.setState({ books: [book('a', { driveAt: 1 }), book('b', { driveAt: 1 })] });
    savedTexts.set('a', { bookId: 'a', chapters: [] });
    savedTexts.set('b', { bookId: 'b', chapters: [] });
    await useBooks.getState().applyRemoteBooks([{ id: 'a', book: null }]);
    expect(useBooks.getState().books.map((b) => b.id)).toEqual(['b']);
    expect(savedTexts.has('a')).toBe(false);
    await useBooks.getState().removeFromDevice('b');
    expect(useBooks.getState().books[0].notHere).toBe(true);
    expect(savedTexts.has('b')).toBe(false);
  });

  it("moves a reading place as an edit, but marks what's saved to Drive without one", async () => {
    const { useBooks } = await import('../src/store/useBooks');
    useBooks.setState({ books: [book('a', { updatedAt: 1 })] });
    useBooks.getState().patchBook('a', { driveAt: 5 });
    expect(useBooks.getState().books[0].updatedAt).toBe(1);
    useBooks.getState().setPosition('a', { chapter: 0, paragraph: 2 });
    expect(useBooks.getState().books[0].updatedAt).toBeGreaterThan(1);
  });

  it('saves the text and cover to Drive, and another device downloads them', async () => {
    const { useBooks } = await import('../src/store/useBooks');
    const drive = await import('../src/services/driveBooks');
    drive.useDriveBooks.setState({ settings: { keep: true } });
    useBooks.setState({ books: [book('a', { hasCover: true, coverAt: 3 })] });
    savedTexts.set('a', { bookId: 'a', chapters: [{ title: 'One', paragraphs: [['Hallo.']] }] });
    savedCovers.set('a', 'data:image/png;base64,AAAA');
    await drive.saveBooksToDrive();
    expect([...driveFiles.values()].map((f) => f.name).sort()).toEqual(['book-a.cover.txt', 'book-a.json']);
    expect(useBooks.getState().books[0]).toMatchObject({ driveCoverAt: 3 });
    expect(useBooks.getState().books[0].driveAt).toBeGreaterThan(0);

    // The other device: the entry came by sync, the text is in Drive
    await useBooks.getState().removeFromDevice('a');
    expect(savedTexts.has('a')).toBe(false);
    expect(await drive.downloadBook('a')).toBe(true);
    expect(savedTexts.get('a')).toMatchObject({ bookId: 'a', chapters: [{ title: 'One' }] });
    expect(savedCovers.get('a')).toBe('data:image/png;base64,AAAA');
    expect(useBooks.getState().books[0].notHere).toBe(false);
  });

  it('deletes a book everywhere from Drive too', async () => {
    const drive = await import('../src/services/driveBooks');
    driveFiles.set('t', { id: 't', name: 'book-a.json', text: '{}' });
    driveFiles.set('c', { id: 'c', name: 'book-a.cover.txt', text: 'x' });
    driveFiles.set('o', { id: 'o', name: 'book-b.json', text: '{}' });
    await drive.deleteBookFromDrive('a');
    expect([...driveFiles.keys()]).toEqual(['o']);
  });

  it('keeps books on the device when Drive is off', async () => {
    const { useBooks } = await import('../src/store/useBooks');
    const drive = await import('../src/services/driveBooks');
    drive.useDriveBooks.setState({ settings: { keep: false } });
    useBooks.setState({ books: [book('a')] });
    savedTexts.set('a', { bookId: 'a', chapters: [] });
    await drive.saveBooksToDrive();
    expect(driveFiles.size).toBe(0);
  });
});

describe("Drive's covers shrunk (LYR-309)", () => {
  it('replaces a wide cover file where it is, once, and leaves the small ones', async () => {
    const png = (width: number) => `data:image/png;base64,${Buffer.from([0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, width >> 8, width & 255, 0, 0, 0, 1]).toString('base64')}`;
    const { shrinkDriveCovers, useDriveBooks, DRIVE_COVERS_SHRUNK_KEY } = await import('../src/services/driveBooks');
    const { useShrinkJobs } = await import('../src/services/coverShrink');
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    await storage.removeItem(DRIVE_COVERS_SHRUNK_KEY);
    driveFiles.clear();
    driveFiles.set('big', { id: 'big', name: coverFileName('big'), text: png(1200) });
    driveFiles.set('small', { id: 'small', name: coverFileName('small'), text: png(300) });
    useDriveBooks.setState({ settings: { keep: true } });
    const stop = useShrinkJobs.subscribe(({ jobs }) => void (jobs[0] && queueMicrotask(() => jobs[0].done(png(600)))));
    await shrinkDriveCovers();
    stop();
    expect(driveFiles.get('big')!.text).toBe(png(600));
    expect(driveFiles.get('small')!.text).toBe(png(300));
    expect(driveFiles.size).toBe(2);
    expect(await storage.getItem(DRIVE_COVERS_SHRUNK_KEY)).toBe('1');
  });
});
