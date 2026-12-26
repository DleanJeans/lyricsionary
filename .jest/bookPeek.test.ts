import { readFileSync } from 'node:fs';
import { closesIntoPeek, peekParams, sentenceShare } from '../src/utils/books/peek';
import { peekPathFromState } from '../src/navigation/wordUrl';

const at = { chapter: 2, paragraph: 5, sentence: 1 };
const lookup = { word: 'contraintes' };
const tabs = (name: string, params?: object) => ({ index: 0, routes: [{ name, params }] });

describe("a look at a book sentence from a saved context's header", () => {
  it('opens the reader at the sentence and remembers where it started', () => {
    expect(peekParams('b1', at, tabs('WordLookup', lookup), 7)).toEqual({ bookId: 'b1', at, openKey: 7, peek: true, from: { name: 'WordLookup', params: lookup } });
  });

  it('has nowhere else to go back to when it starts on the reader, and keeps the first start on a second look', () => {
    expect(peekParams('b1', at, tabs('Read', { bookId: 'b1' }), 1).from).toBeUndefined();
    const first = peekParams('b1', at, tabs('WordLookup', lookup), 1);
    expect(peekParams('b2', at, tabs('Read', first), 2).from).toEqual(first.from);
  });

  it('closes Word Details back into the look only when it was opened during it', () => {
    const look = peekParams('b1', at, tabs('WordLookup', lookup), 1);
    expect(closesIntoPeek(tabs('Read', look), 'b1', { word: 'douleur' })).toBe(true);
    // The page the look started from closes to the reading place, as does another book's, or with no look on
    expect(closesIntoPeek(tabs('Read', look), 'b1', lookup)).toBe(false);
    expect(closesIntoPeek(tabs('Read', look), 'b2', { word: 'douleur' })).toBe(false);
    expect(closesIntoPeek(tabs('Read', { bookId: 'b1' }), 'b1', { word: 'douleur' })).toBe(false);
  });

  it('has the plain reader address, so a reload opens the reading place', () => {
    expect(peekPathFromState(tabs('Read', peekParams('b1', at, undefined, 1)))).toBe('/read');
    expect(peekPathFromState(tabs('Read', { bookId: 'b1' }))).toBeUndefined();
    expect(peekPathFromState(tabs('Words'))).toBeUndefined();
  });

  it('scrolls down a long paragraph to the sentence', () => {
    expect(sentenceShare(['aaaa', 'bbbb', 'cc'], 0)).toBe(0);
    expect(sentenceShare(['aaaa', 'bbbb', 'cc'], 2)).toBeCloseTo(0.8);
    expect(sentenceShare([], 3)).toBe(0);
  });

  it('saves nothing in the reader: not the current book, the scrolled place or a chapter change', () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(source).toMatch(/!route\.params\?\.peek && route\.params\?\.bookId/);
    expect(source).toMatch(/scrollTarget\.current !== null \|\| peeking\.current\) return;/);
    expect(source).toMatch(/if \(book && !peeking\.current\) \{\s*placeSaver\.forget/);
  });

  it('marks the context of a deleted book, whose header no longer opens', () => {
    const list = readFileSync('src/components/WordSenseList.tsx', 'utf8');
    expect(list).toMatch(/bookDeleted: booksLoaded && !book,/);
    expect(list).toMatch(/bookLink: book && block\.bookAt/);
    expect(readFileSync('src/components/WordSenseCard.tsx', 'utf8')).toMatch(/>DELETED</);
  });
});
