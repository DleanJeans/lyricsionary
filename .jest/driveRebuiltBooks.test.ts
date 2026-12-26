import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Book, BookChapter } from '../src/types';
import { bookRecordData, docId, hashText, planSync } from '../src/services/sync/records';
import { useBooks } from '../src/store/useBooks';
import { DRIVE_RESTAMPED_KEY, downloadBook, refreshRebuiltBooks, restampLostReimports, saveBooksToDrive, useDriveBooks } from '../src/services/driveBooks';
import { driveToken } from '../src/services/driveAuth';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'web' } }));
const { texts, drive } = vi.hoisted(() => ({ texts: new Map<string, any>(), drive: { files: new Map<string, string>(), whileSaving: null as null | (() => void) } }));
vi.mock('../src/services/bookText', () => ({
  saveBookText: async (text: { bookId: string }) => void texts.set(text.bookId, text),
  loadBookText: async (id: string) => texts.get(id) ?? null,
  deleteBookFileRef: async () => {},
  deleteBookText: async (id: string) => void texts.delete(id),
  pickBookFile: async () => null,
}));
vi.mock('../src/services/bookCover', () => ({ saveBookCover: async () => {}, loadBookCover: async () => null, deleteBookCover: async () => {} }));
vi.mock('../src/services/adoptContexts', () => ({ adoptOrphanedContexts: async () => {} }));
vi.mock('../src/services/sync/cloudSync', () => ({ useSyncStatus: create(() => ({ user: { uid: 'u', email: null }, lastSyncAt: 1 })) }));
vi.mock('../src/services/driveAuth', () => ({ canUseDrive: () => true, prepareDriveAuth: async () => {}, driveToken: vi.fn(async () => 'token'), forgetDriveToken: async () => {} }));
vi.mock('../src/services/drive', () => ({
  DriveError: class extends Error {},
  listAppFiles: async () => [...drive.files].map(([name, text]) => ({ id: name, name, size: String(text.length) })),
  saveAppFile: async (_t: string, name: string, text: string) => {
    drive.files.set(name, text);
    drive.whileSaving?.();
    return { id: name, name, size: String(text.length) };
  },
  readFileText: async (_t: string, id: string) => drive.files.get(id)!,
}));

const plain: BookChapter[] = [{ title: 'One', paragraphs: [['Title'], ['Quote.']] }];
const styled: BookChapter[] = [{ ...plain[0], styles: [{ paragraph: 1, box: 'start' }] }];
const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id, title: id, languages: ['English'], format: 'epub', fileHash: 'h', chapters: [{ title: 'One', paragraphs: 2 }], wordCount: 2,
  importedAt: 1, driveAt: 10, position: { chapter: 0, paragraph: 0 }, ...extra,
});
const only = () => useBooks.getState().books[0];

beforeEach(async () => {
  await useBooks.getState().loadBooks();
  await AsyncStorage.clear();
  texts.clear();
  drive.files.clear();
  drive.whileSaving = null;
  vi.mocked(driveToken).mockReset().mockResolvedValue('token');
  useDriveBooks.setState({ settings: { keep: true }, error: null, downloading: {} });
});

describe('A reimported book reaches the other devices with its formatting (LYR-442)', () => {
  it('replaces the old copy by itself, and leaves books that were never downloaded', async () => {
    useBooks.setState({ books: [book('a')] });
    texts.set('a', { bookId: 'a', chapters: plain });
    for (const id of ['a', 'b']) drive.files.set(`book-${id}.json`, JSON.stringify({ bookId: id, chapters: styled }));
    await useBooks.getState().applyRemoteBooks([{ id: 'a', book: book('a', { textAt: 20, driveAt: 21 }) }, { id: 'b', book: book('b', { driveAt: 21 }) }]);
    await refreshRebuiltBooks();
    expect(only().notHere).toBe(false);
    expect(texts.get('a').chapters).toEqual(styled);
    expect(texts.has('b')).toBe(false);
  });

  it('waits for the upload, and without a token for a click, which brings the other books too', async () => {
    useBooks.setState({ books: [book('c', { notHere: true, textAt: 20, driveAt: 10 }), book('d', { notHere: true, textAt: 20, driveAt: 21 })] });
    for (const id of ['c', 'd']) {
      texts.set(id, { bookId: id, chapters: plain });
      drive.files.set(`book-${id}.json`, JSON.stringify({ bookId: id, chapters: styled }));
    }
    vi.mocked(driveToken).mockImplementation(async (_s, o) => (o?.interactive ? 'token' : null));
    await refreshRebuiltBooks();
    expect(useBooks.getState().books.map((b) => b.notHere)).toEqual([true, true]);
    expect(useDriveBooks.getState().error).toBeNull();
    vi.mocked(driveToken).mockResolvedValue('token');
    useBooks.getState().patchBook('c', { driveAt: 22 });
    expect(await downloadBook('c')).toBe(true);
    await vi.waitFor(() => expect(useBooks.getState().books.map((b) => b.notHere)).toEqual([false, false]));
  });

  it("isn't undone by an older record another device sent meanwhile", async () => {
    const mine = book('a', { textAt: 20, chapters: [{ title: 'New', paragraphs: 2 }], position: { chapter: 0, paragraph: 1 } });
    const theirs = book('a', { textAt: 5, updatedAt: 99, title: 'Renamed' });
    const record = (b: Book) => ({ kind: 'book' as const, id: 'a', data: bookRecordData(b) });
    // Nothing changed here since the last sync, which sent the reimport
    const plan = planSync([record(mine)], [record(theirs)], { [docId('book', 'a')]: hashText(bookRecordData(mine)) });
    const expected = { title: 'Renamed', textAt: 20, chapters: mine.chapters, position: mine.position };
    expect(JSON.parse(plan.apply[0].data!)).toMatchObject(expected);
    expect(JSON.parse(plan.push[0].data!)).toMatchObject(expected);
    // Reimported while the sync ran
    useBooks.setState({ books: [mine] });
    await useBooks.getState().applyRemoteBooks([{ id: 'a', book: theirs }]);
    expect(only()).toMatchObject(expected);
    expect(only().notHere).toBeFalsy();
  });

  it('goes to Drive again when it was rebuilt while the old text uploaded', async () => {
    useBooks.setState({ books: [book('a', { driveAt: undefined })] });
    texts.set('a', { bookId: 'a', chapters: plain });
    drive.whileSaving = () => {
      drive.whileSaving = null;
      texts.set('a', { bookId: 'a', chapters: styled });
      useBooks.getState().updateBook('a', { textAt: Date.now() + 1 });
    };
    await saveBooksToDrive();
    await new Promise((r) => setTimeout(r, 5));
    await saveBooksToDrive();
    expect(JSON.parse(drive.files.get('book-a.json')!).chapters).toEqual(styled);
  });

  it('finds a formatted text whose record was put back to an older one, once', async () => {
    useBooks.setState({ books: [book('a', { textAt: 5, position: { chapter: 9, paragraph: 9 } }), book('b', { textAt: 5 })] });
    texts.set('a', { bookId: 'a', chapters: styled });
    texts.set('b', { bookId: 'b', chapters: plain });
    await restampLostReimports();
    expect(only().textAt).toBeGreaterThan(5);
    expect(only().position).toEqual({ chapter: 0, paragraph: 1 });
    expect(useBooks.getState().books[1].textAt).toBe(5);
    expect(await AsyncStorage.getItem(DRIVE_RESTAMPED_KEY)).toBe('1');
  });
});
