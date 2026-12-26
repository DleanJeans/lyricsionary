import { strToU8, zipSync } from 'fflate';
import { adoptOrphanedContexts } from '../src/services/adoptContexts';
import { alreadyImported } from '../src/services/rebuildBook';
import { useBooks } from '../src/store/useBooks';
import { useStore } from '../src/store/useStore';
import { parseEpub } from '../src/utils/books/epub';
import type { WordContext, WordEntry } from '../src/types';

const texts = new Map<string, unknown>();
vi.mock('../src/services/bookCover', () => ({ saveBookCover: async () => {}, loadBookCover: async () => null, deleteBookCover: async () => {} }));
vi.mock('../src/hooks/useBookCover', () => ({ rememberBookCover: () => {}, forgetBookCover: () => {} }));
vi.mock('../src/services/chapterPlaces', () => ({ moveChapterPlaces: async () => {} }));
vi.mock('../src/services/bookText', () => ({
  saveBookText: async (t: { bookId: string }) => void texts.set(t.bookId, t),
  loadBookText: async (id: string) => texts.get(id) ?? null,
  deleteBookText: async (id: string) => void texts.delete(id),
  deleteBookFileRef: async () => {},
}));
vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const epub = (paragraphs: string[]) =>
  parseEpub(
    zipSync({
      'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>'),
      'c.opf': strToU8(
        '<package><metadata><dc:title>Bons</dc:title><dc:language>fr</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
      ),
      'a.xhtml': strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Un</h1>${paragraphs.map((p) => `<p>${p}</p>`).join('')}</body></html>`),
    }),
  );
const parsed = epub(['Elle marche vite.', 'Il chante souvent.']);
const details = { title: 'Bons', languages: ['fr'], fileHash: 'h1' };
const word = (id: string, contexts: WordContext[]) => ({ id, word: id, language: 'fr', contexts }) as unknown as WordEntry;
const from = (bookId: string): WordContext => ({ context: 'Elle marche vite.', bookId, bookTitle: 'Bons' });
const ids = () => useStore.getState().words.map((w) => w.contexts[0].bookId);

describe('Words of a deleted book move to its new import (LYR-405)', () => {
  beforeEach(() => {
    texts.clear();
    useBooks.setState({ books: [], loaded: true });
  });

  it('knows another file of a listed book', async () => {
    const book = await useBooks.getState().addBook(parsed, details);
    expect((await alreadyImported(useBooks.getState().books, epub(['Elle marche vite.', 'Il chante souvent.', 'Fin.']), 'h2'))?.id).toBe(book.id);
    expect(await alreadyImported(useBooks.getState().books, epub(['Autre chose.']), 'h3')).toBeUndefined();
  });

  it('moves them on import', async () => {
    const book = await useBooks.getState().addBook(parsed, details);
    useStore.setState({ words: [word('a', [from('gone')])] });
    await adoptOrphanedContexts({ imported: book.id, booksShared: true });
    expect(ids()).toEqual([book.id]);
  });

  it('at start, only lets the smaller set join the bigger when the books are not shared', async () => {
    const book = await useBooks.getState().addBook(parsed, details);
    useStore.setState({ words: [word('a', [from('gone')])] });
    await adoptOrphanedContexts();
    expect(ids()).toEqual(['gone']);
    useStore.setState({ words: [word('a', [from('gone')]), word('b', [from(book.id)])] });
    await adoptOrphanedContexts();
    expect(ids()).toEqual([book.id, book.id]);
  });
});
