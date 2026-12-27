import { readFileSync } from 'node:fs';
import { isReimporting, setReimportPart } from '../src/store/useReimports';

const read = (file: string) => readFileSync(file, 'utf8');

describe("A book doesn't open while it's being reimported (LYR-468)", () => {
  it('is locked from the start of the reimport until it ends, and no other book is', () => {
    setReimportPart('a', 0);
    expect(isReimporting('a')).toBe(true);
    expect(isReimporting('b')).toBe(false);
    setReimportPart('a', null);
    expect(isReimporting('a')).toBe(false);
  });

  it('lifts the lock when the reimport fails or is cancelled', () => {
    const screen = read('src/screens/BooksScreen.tsx');
    const reimport = screen.slice(screen.indexOf('const reimport = async'), screen.indexOf('const open = (book'));
    expect(reimport).toMatch(/finally \{\s*setReimportPart\(book\.id, null\);/);
  });

  it("doesn't open from its card, and says why there", () => {
    const screen = read('src/screens/BooksScreen.tsx');
    const opener = read('src/navigation/openText.ts');
    const open = opener.slice(opener.indexOf('function openBookCard'), opener.indexOf('openSnippetCard ='));
    expect(screen).toContain('openBookCard(book, navigation)');
    expect(open.indexOf('isReimporting(book.id)) return')).toBeGreaterThan(-1);
    expect(open.indexOf('isReimporting(book.id)) return')).toBeLessThan(open.indexOf('openBook(book.id)'));
    expect(screen).toContain('opens when done');
  });

  it('shows no page in the reader, for every other way into it', () => {
    const reader = read('src/screens/ReadScreen.tsx');
    expect(reader).toContain('if (!reimporting && !route.params?.peek');
    expect(reader).toMatch(/if \(reimporting\) return;[^;]*?loadBookText\(bookId\)/);
    expect(reader).toContain('if (reimporting) {');
  });
});
