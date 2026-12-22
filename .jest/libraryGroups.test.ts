import { libraryGroups, linkBooks, unlinkBook } from '../src/utils/books/versions';
import type { Book } from '../src/types';

// LYR-241: linked versions share one card in the Books list

const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id,
  title: id,
  languages: ['English'],
  format: 'epub',
  fileHash: id,
  chapters: [],
  wordCount: 0,
  importedAt: 0,
  position: { chapter: 0, paragraph: 0 },
  ...extra,
});

const ids = (groups: Book[][]) => groups.map((g) => g.map((b) => b.id));

describe('libraryGroups', () => {
  it('puts linked versions in one entry, most recently opened first', () => {
    let books = [
      book('en', { lastOpenedAt: 10 }),
      book('solo', { lastOpenedAt: 30 }),
      book('fr', { lastOpenedAt: 20, languages: ['French'] }),
    ];
    books = linkBooks(books, 'en', 'fr', () => 'g1');
    expect(ids(libraryGroups(books))).toEqual([['solo'], ['fr', 'en']]);
  });

  it('places the entry by its most recent version', () => {
    let books = [book('a', { lastOpenedAt: 5 }), book('b', { lastOpenedAt: 40 }), book('c', { importedAt: 20 })];
    books = linkBooks(books, 'a', 'b', () => 'g1');
    expect(ids(libraryGroups(books))).toEqual([['b', 'a'], ['c']]);
  });

  it('leaves archived books out, and a group with one book left shows it alone', () => {
    let books = [book('a', { lastOpenedAt: 1 }), book('b', { lastOpenedAt: 2, archivedAt: 3 })];
    books = linkBooks(books, 'a', 'b', () => 'g1');
    expect(ids(libraryGroups(books))).toEqual([['a']]);
  });

  it('gives an unlinked book its own entry again', () => {
    let books = [book('a', { lastOpenedAt: 1 }), book('b', { lastOpenedAt: 2 }), book('c', { lastOpenedAt: 3 })];
    books = linkBooks(books, 'a', 'b', () => 'g1');
    books = linkBooks(books, 'c', 'a', () => 'g2');
    expect(ids(libraryGroups(books))).toEqual([['c', 'b', 'a']]);
    books = unlinkBook(books, 'b');
    expect(ids(libraryGroups(books))).toEqual([['c', 'a'], ['b']]);
  });
});
