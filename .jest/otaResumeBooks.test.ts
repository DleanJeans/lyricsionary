import { BOOK_SCREENS, startsInBooksMode } from '../src/utils/appMode';

describe('update reload resume (LYR-223)', () => {
  it('knows the book screens, which come back without a song', () => {
    expect(BOOK_SCREENS).toEqual(['Books', 'BookLearn', 'Read']);
  });
  it('skips the launch review in Books mode only', () => {
    expect(startsInBooksMode('books')).toBe(true);
    expect(startsInBooksMode('songs')).toBe(false);
  });
});
