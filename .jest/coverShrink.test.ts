import { imageWidth, tooWide } from '../src/utils/books/coverSize';
import { shrinkPage } from '../src/utils/books/shrinkPage';
import { shrinkCover, useShrinkJobs } from '../src/services/coverShrink';
import { COVERS_SHRUNK_KEY, shrinkStoredCovers } from '../src/services/coverMigration';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
const storage = (await import('@react-native-async-storage/async-storage')).default;
vi.mock('../src/store/useBooks', async () => ({
  useBooks: (await import('zustand')).create(() => ({ books: [], loadBooks: async () => {}, patchBook: () => {} })),
}));
const books = (await import('../src/store/useBooks')).useBooks as any;
vi.mock('../src/hooks/useBookCover', () => ({ rememberBookCover: () => {} }));
const covers = new Map<string, string>();
vi.mock('../src/services/bookCover', () => ({
  saveBookCover: async (id: string, cover: string) => (covers.set(id, cover), cover),
  loadBookCover: async (id: string) => covers.get(id) ?? null,
}));

const uri = (type: string, bytes: number[]) => `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`;
const png = (width: number) => uri('png', [0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, width >> 8, width & 255, 0, 0, 0, 1]);
// A JPEG with an APP1 segment before its start of frame
const jpeg = (width: number) => uri('jpeg', [0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 7, 8, width >> 8, width & 255, 3]);
const answer = (small: string | null) => useShrinkJobs.getState().jobs[0].done(small);
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  await storage.clear();
  covers.clear();
  books.setState({ books: [], patchBook: vi.fn() });
  useShrinkJobs.setState({ jobs: [] });
});

describe('Covers kept 600 px wide (LYR-309)', () => {
  it("reads a picture's width from its header", () => {
    expect(imageWidth(png(1200))).toBe(1200);
    expect(imageWidth(jpeg(1250))).toBe(1250);
    expect(imageWidth(uri('gif', [...Buffer.from('GIF89a'), 0x20, 0x03, 1, 0]))).toBe(800);
    expect(imageWidth('data:image/svg+xml;base64,PHN2Zy8+')).toBeNull();
    expect(tooWide(jpeg(600))).toBe(false);
    expect(tooWide(jpeg(601))).toBe(true);
  });

  it('leaves a cover alone that is small enough or unreadable', async () => {
    for (const cover of [png(600), 'data:image/png;base64,AAAA']) expect(await shrinkCover(cover)).toBe(cover);
    expect(useShrinkJobs.getState().jobs).toHaveLength(0);
  });

  it('takes the smaller picture from the WebView, one cover at a time, and keeps one it cannot draw', async () => {
    const a = shrinkCover(png(1200));
    const b = shrinkCover(png(900));
    answer(png(600));
    expect(await a).toBe(png(600));
    answer(null);
    expect(await b).toBe(png(900));
  });

  it('gives up on a WebView that does not answer, so it can be tried again', async () => {
    vi.useFakeTimers();
    const result = shrinkCover(png(1200)).catch((e) => e.message);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await result).toContain('in time');
    expect(useShrinkJobs.getState().jobs).toHaveLength(0);
    vi.useRealTimers();
  });

  it('shrinks the stored covers once', async () => {
    books.setState({ books: [{ id: 'a' }, { id: 'old', cover: png(1000) }] });
    covers.set('a', png(1200));
    const done = shrinkStoredCovers();
    for (const width of [599, 600]) {
      await tick();
      answer(png(width));
    }
    await done;
    expect(covers.get('a')).toBe(png(599));
    expect(books.getState().patchBook).toHaveBeenCalledWith('old', { cover: png(600) });
    expect(await storage.getItem(COVERS_SHRUNK_KEY)).toBe('1');
  });

  it('tries again at the next start when a cover could not be shrunk', async () => {
    books.setState({ books: [{ id: 'a' }] });
    covers.set('a', png(1200));
    const done = shrinkStoredCovers();
    await tick();
    useShrinkJobs.getState().jobs[0].failed(new Error('gone'));
    await done;
    expect(covers.get('a')).toBe(png(1200));
    expect(await storage.getItem(COVERS_SHRUNK_KEY)).toBeNull();
  });

  it('keeps a cover from breaking out of the WebView page script', () => {
    expect(shrinkPage('data:image/png;base64,</script>')).not.toContain('</script>"');
  });
});
