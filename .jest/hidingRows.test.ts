import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hiddenAfter, scrolledTo } from '../src/utils/hidingRows';

const read = (path: string) => readFileSync(path, 'utf8');

describe('Library rows that hide on scroll (LYR-553)', () => {
  it('leave as the list scrolls down and come back with any scroll up', () => {
    expect(hiddenAfter(0, 0, 50, 150)).toBe(50);
    expect(hiddenAfter(50, 50, 600, 150)).toBe(150);
    expect(hiddenAfter(150, 600, 560, 150)).toBe(110);
    expect(hiddenAfter(110, 560, 300, 150)).toBe(0);
  });

  it('never leave a gap at the top of the list', () => {
    expect(hiddenAfter(0, 400, 450, 150)).toBe(50);
    expect(hiddenAfter(150, 200, 40, 150)).toBe(0);
    expect(hiddenAfter(150, 160, 100, 150)).toBe(90);
  });

  it('ignore the bounce past either end', () => {
    expect(scrolledTo(-30, 2000, 600)).toBe(0);
    expect(scrolledTo(1500, 2000, 600)).toBe(1400);
    expect(scrolledTo(10, 300, 600)).toBe(0);
  });

  // LibraryBody takes the screen's padding away, so what slides has to give it back
  it('keep the side padding of the lists', () => {
    expect(read('src/components/LibraryBody.tsx')).toContain('marginHorizontal: -SCREEN_PADDING');
    expect(read('src/navigation/librarySlide.tsx')).toContain('fill: { flex: 1, paddingHorizontal: SCREEN_PADDING }');
  });

  it('are on all four Library lists', () => {
    for (const file of ['src/screens/LibraryScreen.tsx', 'src/screens/SongsScreen.tsx', 'src/screens/BooksScreen.tsx', 'src/components/SnippetsTab.tsx']) {
      expect(read(file)).toContain('{...hiding.listProps}');
    }
  });
});
