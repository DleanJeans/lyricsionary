import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { isIdle } from '../src/utils/usageTime';
import { HEADER_PILL, readerHeaderLayout } from '../src/utils/books/readerHeader';

const book = { title: 'La maison aux fenêtres bleues', icons: 6, quick: true, mini: false };

describe('Read header layout (LYR-443)', () => {
  it('puts the pills and the timer at the right of the title and the chapter on a wide page', () => {
    expect(readerHeaderLayout({ ...book, width: 1170 })).toEqual({ beside: true, timer: 'pills' });
    expect(readerHeaderLayout({ ...book, width: 1170, mini: true })).toEqual({ beside: true, timer: 'pills' });
  });

  it('moves the timer to the chapter row with a panel open, then the pills under the title', () => {
    expect(readerHeaderLayout({ ...book, width: 730 })).toEqual({ beside: true, timer: 'chapter' });
    expect(readerHeaderLayout({ ...book, width: 560 })).toEqual({ beside: false, timer: 'pills' });
  });

  it('never runs the pills off a phone: the timer goes to the chapter row when they fill theirs', () => {
    expect(readerHeaderLayout({ ...book, width: 328 })).toEqual({ beside: false, timer: 'chapter' });
    expect(readerHeaderLayout({ ...book, width: 328, icons: 5, quick: false })).toEqual({ beside: false, timer: 'pills' });
    // Listen, versions, search, pick words, settings and hide menus, with the quick pill
    expect(6 * HEADER_PILL.minWidth + 6 * 6 + 66).toBeLessThanOrEqual(328);
  });

  it('keeps the arrows before the name, so they stay still when it changes', () => {
    const src = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    const row = src.slice(src.indexOf('const chapterRow ='), src.indexOf('const pills ='));
    expect(row.indexOf('"Next chapter"')).toBeLessThan(row.indexOf('<ChapterSelectButton hug'));
  });
});

describe('Reading timer icon (LYR-443)', () => {
  it('is idle 30 seconds after the last touch, but not while the book is read aloud', () => {
    expect(isIdle(30_000, 0, 'books', false)).toBe(false);
    expect(isIdle(30_001, 0, 'books', false)).toBe(true);
    expect(isIdle(90_000, 0, 'books', true)).toBe(false);
  });
});
