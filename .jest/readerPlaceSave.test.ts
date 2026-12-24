import { readFileSync } from 'node:fs';
import { createPlaceSaver, PLACE_SAVE_DELAY_MS } from '../src/utils/books/placeSaver';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('../src/services/bookText', () => ({ saveBookText: async () => {}, loadBookText: async () => null, deleteBookText: async () => {}, pickBookFile: async () => null }));
vi.mock('../src/services/bookCover', () => ({ saveBookCover: async () => {}, loadBookCover: async () => null, deleteBookCover: async () => {} }));

import { bookLabels } from '../src/store/useBooks';
import type { Book } from '../src/types';

describe('the reader saves its place once the page stays still (LYR-303)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saves only the last place of a scroll, once', () => {
    const save = vi.fn();
    const saver = createPlaceSaver(save);
    for (let p = 0; p < 30; p++) {
      saver.note('b1', { chapter: 2, paragraph: p });
      vi.advanceTimersByTime(250);
    }
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PLACE_SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('b1', { chapter: 2, paragraph: 29 });
  });

  it("keeps each book's place, the book and the version beside it", () => {
    const save = vi.fn();
    const saver = createPlaceSaver(save);
    saver.note('b1', { chapter: 1, paragraph: 4 });
    saver.note('b2', { chapter: 1, paragraph: 6 });
    vi.advanceTimersByTime(PLACE_SAVE_DELAY_MS);
    expect(save.mock.calls).toEqual([['b1', { chapter: 1, paragraph: 4 }], ['b2', { chapter: 1, paragraph: 6 }]]);
  });

  it('saves at once on flush (leaving the reader, the app in the background), and nothing after', () => {
    const save = vi.fn();
    const saver = createPlaceSaver(save);
    saver.note('b1', { chapter: 0, paragraph: 3 });
    saver.flush();
    expect(save).toHaveBeenCalledWith('b1', { chapter: 0, paragraph: 3 });
    vi.advanceTimersByTime(PLACE_SAVE_DELAY_MS * 2);
    expect(save).toHaveBeenCalledTimes(1);
    saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('drops a waiting place when the chapter changes and saves its own at once', () => {
    const save = vi.fn();
    const saver = createPlaceSaver(save);
    saver.note('b1', { chapter: 0, paragraph: 9 });
    saver.forget('b1');
    vi.advanceTimersByTime(PLACE_SAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
  });

  it('is wired into the reader: no save on each scroll step, flushed on blur, background and another book', () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    const effect = source.slice(source.indexOf('const placeSaver ='), source.indexOf('const goToChapter'));
    expect(effect).toMatch(/placeSaver\.note\(currentBook\.current\.id/);
    expect(effect.replace('useBooks.getState().setPosition(id, place)', '')).not.toMatch(/\bsetPosition\(/);
    expect(effect).toMatch(/addListener\('blur', \(\) => placeSaver\.flush\(\)\)/);
    expect(effect).toMatch(/AppState\.addEventListener\('change'/);
    expect(effect).toMatch(/\[bookId, placeSaver\]/);
  });
});

describe("Word Details reads only the books' labels (LYR-303)", () => {
  const book = (id: string, paragraph: number): Book => ({
    id, title: `T${id}`, languages: ['french'], format: 'epub', fileHash: 'h', chapters: [{ title: 'One', paragraphs: 9 }], wordCount: 1, importedAt: 0, position: { chapter: 0, paragraph },
  });

  it('gives the same list when only a reading place moved', () => {
    const books = [book('a', 0), book('b', 0)];
    const first = bookLabels(books);
    const moved = books.map((b) => (b.id === 'a' ? { ...b, position: { chapter: 0, paragraph: 5 } } : b));
    expect(bookLabels(moved)).toBe(first);
  });

  it('gives a new list when a title changes', () => {
    const books = [book('a', 0)];
    const first = bookLabels(books);
    const renamed = [{ ...books[0], title: 'New' }];
    expect(bookLabels(renamed)).not.toBe(first);
    expect(bookLabels(renamed)[0].title).toBe('New');
  });

  it('is what WordSenseList reads', () => {
    const source = readFileSync('src/components/WordSenseList.tsx', 'utf8');
    expect(source).toMatch(/useBooks\(\(s\) => bookLabels\(s\.books\)\)/);
    expect(source).not.toMatch(/useBooks\(\(s\) => s\.books\)/);
  });
});

describe('the reader behind other screens (LYR-304)', () => {
  it("holds the words and lists while another screen shows, so a quiz answer doesn't draw it again", () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    for (const key of ['words', 'ignoredWords', 'knownLists', 'compoundSplits']) {
      expect(source).toMatch(new RegExp(`useStoreWhileShown\\(\\(s\\) => s\\.${key}\\)`));
      expect(source).not.toMatch(new RegExp(`useStore\\(\\(s\\) => s\\.${key}\\)`));
    }
  });
});
