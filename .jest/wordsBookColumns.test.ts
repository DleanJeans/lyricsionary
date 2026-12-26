import { readFileSync } from 'fs';
import type { WordContext } from '../src/types';
import { wordsLineContext } from '../src/utils/wordsSource';

const song: WordContext = { context: 'a lyric', songId: 's1', songName: 'Song' };
const book: WordContext = { context: 'a sentence', bookId: 'b1', bookTitle: 'Book' };

describe('Words in Book mode (LYR-466)', () => {
  it("shows a book's sentence in Book mode and a song's line otherwise", () => {
    expect(wordsLineContext([song, book], true)).toBe(book);
    expect(wordsLineContext([book, song], false)).toBe(song);
    expect(wordsLineContext([song], true)).toBe(song);
    expect(wordsLineContext([book], false)).toBe(book);
  });

  it('heads the columns Sentence and Book, and names the book on its rows', () => {
    const head = readFileSync('src/components/WordsTableHead.tsx', 'utf8');
    expect(head).toContain("books ? 'Sentence' : 'Lyric line'");
    expect(head).toContain("books ? 'Book' : 'Song'");
    expect(readFileSync('src/components/WordCard.tsx', 'utf8')).toContain('lineBook?.title ?? context.bookTitle');
  });
});
