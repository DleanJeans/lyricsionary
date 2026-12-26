import { readFileSync } from 'node:fs';
import type { BookChapter, WordContext, WordEntry } from '../src/types';
import { moveToBook, orphanedBooks, sentenceFinder, titleKey } from '../src/utils/books/adopt';

const chapters: BookChapter[] = [
  { title: 'Un', paragraphs: [['Elle marche.'], ['Nous sommes bons.', 'Il chante souvent.']] },
  { title: 'Deux', paragraphs: [['Il chante souvent.']] },
];
const context = (bookId: string, text: string, more: Partial<WordContext> = {}): WordContext => ({ context: text, bookId, bookTitle: 'Pourquoi nous sommes bons', fromSong: true, ...more });
const word = (id: string, contexts: WordContext[]) => ({ id, word: id, contexts, correct: 3, masteryLevel: 'Recalled' }) as unknown as WordEntry;
const to = { id: 'new', title: 'Pourquoi nous sommes bons' };
const find = sentenceFinder(chapters);

describe('Words move to the reimported book (LYR-405)', () => {
  it('matches titles past case and punctuation', () => {
    expect(titleKey('Pourquoi nous sommes, bons !')).toBe(titleKey('pourquoi  NOUS sommes bons'));
  });

  it('lists the books that words point at but are gone', () => {
    const words = [word('a', [context('old', 'Elle marche.'), context('new', 'Il chante souvent.')]), word('b', [{ context: 'la', songId: 's' }])];
    const orphans = orphanedBooks(words, [{ id: 'new' }]);
    expect([...orphans.keys()]).toEqual(['old']);
    expect(orphans.get('old')!.wordIds).toEqual(new Set(['a']));
  });

  it('finds each sentence again, the one nearest its old place', () => {
    expect(find(context('old', 'Il chante souvent.', { bookAt: { chapter: 1, paragraph: 0 } }))).toEqual({ chapter: 1, paragraph: 0, sentence: 0 });
    expect(find(context('old', 'Il chante souvent.', { bookAt: { chapter: 0, paragraph: 0 } }))).toEqual({ chapter: 0, paragraph: 1, sentence: 1 });
    expect(find(context('old', 'Elle marche.12'))).toEqual({ chapter: 0, paragraph: 0, sentence: 0 });
    expect(find(context('old', 'Pas ici.'))).toBeNull();
  });

  it('moves the contexts and keeps progress', () => {
    const before = [word('a', [context('old', 'Elle marche.', { bookAt: { chapter: 9, paragraph: 9 }, definition: 'walks' })]), word('b', [{ context: 'la', songId: 's' }])];
    const [a, b] = moveToBook(before, 'old', to, find);
    expect(b).toBe(before[1]);
    expect(a.masteryLevel).toBe('Recalled');
    expect(a.contexts).toEqual([context('new', 'Elle marche.', { bookAt: { chapter: 0, paragraph: 0, sentence: 0 }, definition: 'walks', movedFrom: ['old'] })]);
  });

  it('keeps a sentence saved from both only once, and drops a place it cannot find', () => {
    const [a] = moveToBook(
      [word('a', [context('old', 'Elle marche.', { emoji: '🚶' }), context('new', 'Elle marche.'), context('old', 'Pas ici.', { bookAt: { chapter: 0, paragraph: 0 } })])],
      'old',
      to,
      find,
    );
    expect(a.contexts.map((c) => [c.bookId, c.context, c.emoji, c.bookAt])).toEqual([
      ['new', 'Elle marche.', '🚶', { chapter: 0, paragraph: 0, sentence: 0 }],
      ['new', 'Pas ici.', undefined, undefined],
    ]);
  });

  it('does not pass a context back to the book it was moved from', () => {
    const words = [word('a', [context('new', 'Elle marche.', { movedFrom: ['old'] })])];
    expect(moveToBook(words, 'new', { id: 'old', title: to.title }, find, true)[0]).toBe(words[0]);
    expect(moveToBook(words, 'new', { id: 'old', title: to.title }, find)[0].contexts[0].bookId).toBe('old');
  });

  it('runs after imports, at start and after a sync', () => {
    expect(readFileSync('src/screens/BooksScreen.tsx', 'utf8').match(/adoptOrphanedContexts\(\{ imported: book\.id, booksShared \}\)/g)).toHaveLength(2);
    for (const file of ['App.tsx', 'src/services/sync/cloudSync.ts', 'src/services/driveBooks.ts']) expect(readFileSync(file, 'utf8')).toContain('adoptOrphanedContexts(');
  });
});
