import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { isIdle } from '../src/utils/usageTime';
import { HEADER_PILL, phoneReaderPills, readerHeaderLayout } from '../src/utils/books/readerHeader';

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

  it('has an arrow on each side of the name, which fills the room so neither moves (LYR-517)', () => {
    const src = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    for (const [from, to, what] of [['const chapterRow =', 'const snippetRow =', 'chapter'], ['const snippetRow =', 'const navRow =', 'snippet']]) {
      const row = src.slice(src.indexOf(from), src.indexOf(to));
      const name = row.indexOf('<ChapterSelectButton header');
      expect(row.indexOf(`"Previous ${what}"`)).toBeLessThan(name);
      expect(row.indexOf(`"Next ${what}"`)).toBeGreaterThan(name);
    }
    // As wide as its text would push the next arrow around
    expect(readFileSync('src/components/ChapterSelectButton.tsx', 'utf8')).toContain('[styles.button, styles.fill,');
  });
});

describe('Reading timer icon (LYR-443)', () => {
  it('is idle 30 seconds after the last touch, but not while the book is read aloud', () => {
    expect(isIdle(30_000, 0, 'books', false)).toBe(false);
    expect(isIdle(30_001, 0, 'books', false)).toBe(true);
    expect(isIdle(90_000, 0, 'books', true)).toBe(false);
  });
});

describe('phone chapter row (LYR-494)', () => {
  const book = { width: 328, versions: true, quick: true };

  it('fits the pills beside the chapter, narrower ones when the name needs the room', () => {
    expect(phoneReaderPills({ width: 398, versions: true, quick: true })).toEqual({ beside: true, pill: 44 });
    expect(phoneReaderPills({ ...book, width: 358 })).toEqual({ beside: true, pill: 36 });
    expect(phoneReaderPills({ width: 328, versions: false, quick: false })).toEqual({ beside: true, pill: 44 });
  });

  it('gives the pills their own line when the name would be squeezed', () => {
    expect(phoneReaderPills(book)).toEqual({ beside: false, pill: 44 });
    expect(phoneReaderPills({ ...book, width: 358, fontScale: 1.3 })).toEqual({ beside: false, pill: 44 });
  });

  it('has the switch, listen, search and settings on top, and the timer beside the title', () => {
    const src = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    const top = src.slice(src.indexOf('const switchRow ='), src.indexOf('const listenSettings ='));
    expect(top).toContain('<LearnModeSwitch mode="song" reading={readKind}');
    expect(top.indexOf('{listenPill}')).toBeLessThan(top.indexOf('{searchPill}'));
    expect(top.indexOf('{searchPill}')).toBeLessThan(top.indexOf('{settingsPill}'));
    expect(src).toContain('{isWide ? headerParts.beside && headerParts.timer === \'pills\' && pills : timerButton}');
  });
});
