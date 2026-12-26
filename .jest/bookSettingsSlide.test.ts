import { columnShift } from '../src/utils/books/margins';

describe('Book settings sliding in (LYR-459)', () => {
  it('moves a centered column by half the panel while there is room on both sides', () => {
    expect(columnShift(1600, 440, 820)).toBe(220);
  });

  it('moves it only as far as its margin when the panel leaves no room beside it', () => {
    expect(columnShift(1188, 440, 820)).toBe(184);
  });

  it('keeps a full-width page, and a column that already filled the page, where they are', () => {
    expect(columnShift(1600, 440, '100%')).toBe(0);
    expect(columnShift(800, 440, 820)).toBe(0);
  });
});
