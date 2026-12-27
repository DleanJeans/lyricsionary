import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// LYR-560: a shorter word of the day taking its turn moved everything in the sidebar while the quiz above was used
describe("the word of the day's card", () => {
  const source = readFileSync('src/components/WordOfTheDay.tsx', 'utf8');

  it("draws every language's word on top of each other, so its height is the tallest one's", () => {
    expect(source).toMatch(/picks\.map\(\(p, i\) => \(\s*<View\s+key=\{p\.language\}\s+style=\{\[styles\.wordBody, i !== current && styles\.unseen\]\}/);
    expect(source).toContain("wordBody: { width: '100%', marginRight: '-100%', gap: 3 }");
    expect(source).toContain('unseen: { opacity: 0 }');
  });

  it('reads only the word on screen out', () => {
    expect(source).toContain('accessibilityElementsHidden={i !== current}');
  });
});

it('shows the meaning and line whole', () => {
  expect(readFileSync('src/components/WordOfTheDay.tsx', 'utf8')).not.toContain('numberOfLines');
});
