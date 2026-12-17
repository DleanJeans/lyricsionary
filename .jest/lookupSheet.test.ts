import { SHEET_BACK_LABEL, SHEET_PEEK_HEIGHT } from '../src/constants/lookupSheet';

describe('Look Up sheet header', () => {
  it('is just the handle and the tabs, no taller than 56', () => {
    expect(SHEET_PEEK_HEIGHT).toBeGreaterThanOrEqual(46);
    expect(SHEET_PEEK_HEIGHT).toBeLessThanOrEqual(56);
  });
});

describe('Look Up sheet back button', () => {
  it('is labeled so the way back to the details is clear on web', () => {
    expect(SHEET_BACK_LABEL).toBe('Details');
  });
});
