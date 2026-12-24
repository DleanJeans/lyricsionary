import { SHEET_PEEK_HEIGHT } from '../src/constants/lookupSheet';

describe('Look Up sheet header', () => {
  it('is just the handle and the tabs, no taller than 56', () => {
    expect(SHEET_PEEK_HEIGHT).toBeGreaterThanOrEqual(46);
    expect(SHEET_PEEK_HEIGHT).toBeLessThanOrEqual(56);
  });
});
