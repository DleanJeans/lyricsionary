import { BOOK_SCREENS } from '../src/utils/appMode';

describe('update reload resume (LYR-223)', () => {
  it('knows the book screens, which come back without a song', () => {
    expect(BOOK_SCREENS).toEqual(['Books', 'Read']);
  });
});
