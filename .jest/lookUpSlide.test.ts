import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

describe('Look up beside Next (LYR-392)', () => {
  it('slides inside a plain view, so it follows the row when the skills panel grows', () => {
    const source = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(source).toMatch(/<View collapsable=\{false\}>\s*<Animated\.View entering=\{SlideInLeft/);
  });
});
