import { foldBookLineCopies, savedLineIndex, withSavedPlace } from '../src/utils/savedLine';
import type { WordContext, WordEntry } from '../src/types';

const line = 'L’idée que toutes nos parties sont les bienvenues.';
const book: WordContext = { context: line, bookId: 'b1', bookTitle: 'Pourquoi', bookAt: { chapter: 1, paragraph: 2, sentence: 0 }, definition: 'welcomes', fromSong: true };
const copy: WordContext = { context: line, fromSong: true };
const word = (contexts: WordContext[]) => ({ id: 'w', word: 'bienvenues', contexts }) as WordEntry;

describe('savedLineIndex (LYR-408)', () => {
  it('finds a book line looked up with no book given, before a sourceless copy', () => {
    expect(savedLineIndex([copy, book], { context: line })).toBe(1);
    expect(savedLineIndex([book], { context: ` ${line} ` })).toBe(0);
  });

  it('finds the line at another occurrence when none is given, and only that one when it is', () => {
    const second: WordContext = { context: line, songId: 's1', occurrence: 2 };
    expect(savedLineIndex([second], { context: line, songId: 's1' })).toBe(0);
    expect(savedLineIndex([second], { context: line, songId: 's1', occurrence: 1 })).toBe(-1);
  });

  it('keeps another song or book apart', () => {
    expect(savedLineIndex([book], { context: line, bookId: 'b2' })).toBe(-1);
    expect(savedLineIndex([book], { context: line, songId: 's1' })).toBe(-1);
    expect(savedLineIndex([book], { context: '' })).toBe(-1);
  });
});

describe('withSavedPlace (LYR-408)', () => {
  it('gives a quiz’s Look up the book of its line', () => {
    expect(withSavedPlace({ word: 'bienvenues', lyricsLine: line }, [book])).toMatchObject({ bookId: 'b1', bookTitle: 'Pourquoi', bookAt: book.bookAt, occurrence: 1 });
  });

  it('leaves an unsaved line as it was', () => {
    const params = { lyricsLine: 'Other', songId: 's1' };
    expect(withSavedPlace(params, [book])).toBe(params);
  });
});

describe('foldBookLineCopies (LYR-408)', () => {
  it('folds a copy into the book context, keeping what only the copy had', () => {
    const [folded] = foldBookLineCopies([word([book, { ...copy, emoji: '🇫🇷', definition: 'welcomes' }])]);
    expect(folded.contexts).toEqual([{ ...book, emoji: '🇫🇷' }]);
  });

  it('takes the copy’s meaning when the book context has none', () => {
    const [folded] = foldBookLineCopies([word([{ ...book, definition: undefined }, { ...copy, definition: 'welcome', partOfSpeech: 'noun' }])]);
    expect(folded.contexts).toHaveLength(1);
    expect(folded.contexts[0]).toMatchObject({ bookId: 'b1', definition: 'welcome', partOfSpeech: 'noun' });
  });

  it('keeps a copy with another meaning, a song line and a word with no copy', () => {
    const other = word([book, { ...copy, definition: 'something else' }]);
    const song = word([book, { ...copy, songId: 's1' }]);
    const words = [other, song, word([copy])];
    foldBookLineCopies(words).forEach((w, i) => expect(w).toBe(words[i]));
  });
});
