import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Book } from '../src/types';
import { useBooks } from '../src/store/useBooks';
import { useDriveBooks, setImportFolder, setUploadImports } from '../src/services/driveBooks';
import { cancelUpload, DRIVE_UPLOADS_KEY, queueUpload, resumeUploads, useDriveUploads } from '../src/services/driveUpload';
import { DriveError } from '../src/services/drive';
import { driveToken } from '../src/services/driveAuth';
import { mergeBooks } from '../src/services/sync/records';
import { booksNotInFolder, DRIVE_SEEN_KEY, FILE_SCOPE, freeName, readDriveSettings, scopesFor, uploadName } from '../src/utils/books/driveBooks';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'android' } }));
const { copies, drive } = vi.hoisted(() => ({
  copies: new Map<string, Uint8Array>(),
  drive: { files: [] as { id: string; name: string; data: Uint8Array }[], fail: null as null | Error, trashed: [] as string[] },
}));
vi.mock('../src/services/bookText', () => ({
  saveUploadCopy: async (id: string, data: Uint8Array) => void copies.set(id, data),
  loadUploadCopy: async (id: string) => copies.get(id) ?? null,
  deleteUploadCopy: async (id: string) => void copies.delete(id),
  saveBookText: async () => {},
  loadBookText: async () => null,
  deleteBookText: async () => {},
  deleteBookFileRef: async () => {},
}));
vi.mock('../src/services/bookCover', () => ({ saveBookCover: async () => {}, loadBookCover: async () => null, deleteBookCover: async () => {} }));
vi.mock('../src/services/adoptContexts', () => ({ adoptOrphanedContexts: async () => {} }));
vi.mock('../src/services/sync/cloudSync', () => ({ useSyncStatus: create(() => ({ user: { uid: 'u', email: null }, lastSyncAt: 1 })) }));
vi.mock('../src/services/driveAuth', () => ({ canUseDrive: () => true, prepareDriveAuth: async () => {}, driveToken: vi.fn(async () => 'token'), forgetDriveToken: async () => {} }));
vi.mock('../src/services/drive', () => ({
  DriveError: class extends Error {
    constructor(message: string, readonly status: number) {
      super(message);
    }
  },
  listFiles: async () => drive.files.map((f) => ({ id: f.id, name: f.name, size: String(f.data.length) })),
  readFileBytes: async (_t: string, id: string) => drive.files.find((f) => f.id === id)!.data,
  uploadToFolder: async (_t: string, _folder: string, name: string, data: Uint8Array) => {
    if (drive.fail) throw drive.fail;
    const file = { id: `f${drive.files.length + 1}`, name, data };
    drive.files.push(file);
    return file;
  },
  trashFile: async (_t: string, id: string) => void drive.trashed.push(id),
}));

const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id, title: id, languages: ['English'], format: 'epub', fileHash: 'h', chapters: [], wordCount: 0, importedAt: 1, position: { chapter: 0, paragraph: 0 }, ...extra,
});
const only = () => useBooks.getState().books[0];
const bytes = (...n: number[]) => new Uint8Array(n);
const settle = () => resumeUploads().then(() => resumeUploads());

beforeEach(async () => {
  await useBooks.getState().loadBooks();
  await AsyncStorage.clear();
  copies.clear();
  drive.files.length = 0;
  drive.trashed.length = 0;
  drive.fail = null;
  vi.mocked(driveToken).mockReset().mockResolvedValue('token');
  useBooks.setState({ books: [book('a')] });
  useDriveBooks.setState({ settings: { keep: false, folder: { id: 'dir', name: 'Books' }, upload: true } });
  useDriveUploads.setState({ items: {}, notice: null });
});

describe('Uploading imported EPUBs to the Drive folder (LYR-484)', () => {
  it('uploads the file, remembers it as this book and never imports it back', async () => {
    await queueUpload(only(), bytes(1, 2, 3), 'msf:100');
    await settle();
    expect(drive.files.map((f) => f.name)).toEqual(['a.epub']);
    expect(only()).toMatchObject({ driveFileId: 'f1', driveUploaded: true });
    expect(JSON.parse((await AsyncStorage.getItem(DRIVE_SEEN_KEY))!)).toContain('f1');
    expect(copies.size).toBe(0);
    expect(useDriveUploads.getState().items.a.state).toBe('done');
  });

  it("doesn't upload a file the folder already has, and doesn't offer to delete it", async () => {
    drive.files.push({ id: 'mine', name: 'other.epub', data: bytes(1, 2, 3) });
    await queueUpload(only(), bytes(1, 2, 3), 'a.epub');
    await settle();
    expect(drive.files).toHaveLength(1);
    expect(only()).toMatchObject({ driveFileId: 'mine', driveUploaded: false });
    expect(useDriveUploads.getState().notice?.title).toBe('Already in the Drive folder');
  });

  it('gives a different file with the same name a new one', async () => {
    drive.files.push({ id: 'old', name: 'a.epub', data: bytes(9, 9, 9) });
    await queueUpload(only(), bytes(1, 2, 3), 'a.epub');
    await settle();
    expect(drive.files.map((f) => f.name)).toEqual(['a.epub', 'a (2).epub']);
  });

  it('waits when offline, keeping the file, and finishes later', async () => {
    drive.fail = new TypeError('Network request failed');
    await queueUpload(only(), bytes(1), 'a.epub');
    await settle();
    expect(useDriveUploads.getState().items.a.state).toBe('waiting');
    expect(copies.size).toBe(1);
    drive.fail = null;
    await resumeUploads();
    expect(only().driveFileId).toBe('f1');
  });

  it('says why Google turned it down', async () => {
    drive.fail = new DriveError('File not found: dir', 404);
    await queueUpload(only(), bytes(1), 'a.epub');
    await settle();
    expect(useDriveUploads.getState().items.a).toMatchObject({ state: 'failed' });
    expect(useDriveUploads.getState().items.a.error).toContain("didn't let the app add a file");
  });

  it('asks to be allowed when there is no token', async () => {
    vi.mocked(driveToken).mockResolvedValue(null);
    await queueUpload(only(), bytes(1), 'a.epub');
    await settle();
    expect(useDriveUploads.getState().items.a.state).toBe('allow');
    expect(copies.size).toBe(1);
  });

  it('forgets a cancelled upload', async () => {
    vi.mocked(driveToken).mockResolvedValue(null);
    await queueUpload(only(), bytes(1), 'a.epub');
    await settle();
    await cancelUpload('a');
    expect(copies.size).toBe(0);
    expect(JSON.parse((await AsyncStorage.getItem(DRIVE_UPLOADS_KEY))!)).toEqual([]);
  });

  it('keeps the upload choice with the folder, and asks for the file scope only then', async () => {
    useDriveBooks.setState({ settings: { keep: false, upload: true } });
    await setImportFolder(null);
    expect(useDriveBooks.getState().settings.upload).toBe(true);
    const settings = readDriveSettings('{"folder":{"id":"d","name":"B"},"upload":true}');
    expect(scopesFor(settings)).toContain(FILE_SCOPE);
    setUploadImports(false);
    expect(useDriveBooks.getState().settings.upload).toBeUndefined();
    expect(scopesFor({ keep: false, folder: { id: 'd', name: 'B' } })).not.toContain(FILE_SCOPE);
  });

  it('keeps the uploaded file when another device changed the book later', () => {
    const merged = mergeBooks(book('a', { driveFileId: 'f1', driveUploaded: true, updatedAt: 1 }), book('a', { updatedAt: 9 }));
    expect(merged).toMatchObject({ driveFileId: 'f1', driveUploaded: true, updatedAt: 9 });
  });

  it('names files and lists what the folder is missing', () => {
    expect(uploadName('Dune.epub', 'x')).toBe('Dune.epub');
    expect(uploadName(undefined, 'A: B/C')).toBe('A B C.epub');
    expect(freeName('a.epub', ['A.epub', 'a (2).epub'])).toBe('a (3).epub');
    const books = [book('a'), book('b', { driveFileId: 'f' }), book('c', { driveFileId: 'f', driveFileReplaced: true }), book('d', { notHere: true })];
    expect(booksNotInFolder(books).map((b) => b.id)).toEqual(['a', 'c']);
  });
});
