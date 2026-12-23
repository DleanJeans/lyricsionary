import { bookReviewSetup, isBookWord } from '../src/utils/bookReview';
import { counterpartTab, modeOfTab, tabInMode, webAddressKeepsTab } from '../src/utils/appMode';
import { sidebarRoutes } from '../src/navigation/sidebarOrder';
import type { WordEntry } from '../src/types';

const word = (id: string, context: object): WordEntry =>
  ({ id, word: id, language: 'french', contexts: [{ context: `a ${id} b`, definition: 'x', ...context }], createdAt: 0, updatedAt: 0 }) as unknown as WordEntry;

describe("Books' Learn (LYR-267)", () => {
  const words = [word('livre', { bookId: 'b1' }), word('chanson', { songId: 's1' })];
  const state = { words, songs: [], excludedLanguages: [] };

  it('asks only words saved from books unless Songs are included', () => {
    expect(words.filter(isBookWord).map((w) => w.id)).toEqual(['livre']);
    const books = bookReviewSetup(state, false);
    expect(books.dueTotals).toEqual({ french: 1 });
    expect(books.wordsForLanguage('french').map((w) => w.id)).toEqual(['livre']);
    expect(words.filter(books.wordFilter!).map((w) => w.id)).toEqual(['livre']);
    const all = bookReviewSetup(state, true);
    expect(all.dueTotals).toEqual({ french: 2 });
    expect(all.wordFilter).toBeUndefined();
  });

  it('is the Learn tab of Books mode, in the middle of the bar', () => {
    expect(tabInMode('BookLearn', 'books')).toBe(true);
    expect(tabInMode('BookLearn', 'songs')).toBe(false);
    expect(tabInMode('Learn', 'books')).toBe(false);
    expect(modeOfTab('BookLearn')).toBe('books');
    expect(counterpartTab('BookLearn', 'songs')).toBe('Learn');
    expect(webAddressKeepsTab('/book-learn')).toBe(true);
    const tabs = ['Web', 'Books', 'BookLearn', 'Read', 'Words'];
    expect(sidebarRoutes(tabs.map((name) => ({ name })))[0].name).toBe('BookLearn');
  });
});
