import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { chapterLabelFont } from '../src/utils/books/chapterLabel';

describe('chapter selector label (LYR-356)', () => {
  it('stays within the 40px button, however long the chapter name is', () => {
    for (const [length, lines] of [[29, 2], [44, 2], [90, 3]]) {
      const { lineHeight } = chapterLabelFont(length, 192);
      expect(lines * lineHeight + 4).toBeLessThanOrEqual(40);
    }
  });

  it('keeps the normal size unless two lines cannot hold the name', () => {
    expect(chapterLabelFont(44, 192).fontSize).toBe(14);
    expect(chapterLabelFont(90, 192).fontSize).toBe(11);
    expect(chapterLabelFont(90, 700).fontSize).toBe(14);
    expect(chapterLabelFont(90, 0).fontSize).toBe(14);
  });

  it('shows the whole name, with the chevron at the right edge', () => {
    const src = readFileSync('src/components/ChapterSelectButton.tsx', 'utf8');
    expect(src).not.toMatch(/numberOfLines|ellipsizeMode/);
    expect(src).toMatch(/text: \{[^}]*flex: 1/);
  });
});
