import { readFileSync } from 'fs';
import type { WordContext } from '../src/types';
import { wordsLineContext } from '../src/utils/textSource';

const song: WordContext = { context: 'a lyric', songId: 's1', songName: 'Song' };
const book: WordContext = { context: 'a sentence', bookId: 'b1', bookTitle: 'Book' };

describe('Words under Books (LYR-466)', () => {
  it("shows a book's sentence under Books and a song's line under Songs", () => {
    expect(wordsLineContext([song, book], 'books')).toBe(book);
    expect(wordsLineContext([book, song], 'songs')).toBe(song);
    expect(wordsLineContext([song], 'books')).toBe(song);
    expect(wordsLineContext([book], 'songs')).toBe(book);
  });

  it('heads the columns Context and Source for every source, and names the book on its rows (LYR-532)', () => {
    const head = readFileSync('src/components/WordsTableHead.tsx', 'utf8');
    expect(head).toContain('>Context</Text>');
    expect(head).toContain('>Source</Text>');
    expect(readFileSync('src/components/WordCard.tsx', 'utf8')).toContain('lineBook?.title ?? context.bookTitle');
  });

  it('highlights the word in its context in white (LYR-532)', () => {
    expect(readFileSync('src/components/WordCard.tsx', 'utf8')).toMatch(/wordsLineWord: \{\s*color: Colors\.text,/);
  });
});
