import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

describe('Look up beside Next (LYR-392)', () => {
  it('slides inside a plain view, so it follows the row when the skills panel grows', () => {
    const source = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(source).toMatch(/<View collapsable=\{false\}>\s*<Animated\.View entering=\{SlideInLeft/);
  });
});

describe('Next moving with Look up (LYR-516)', () => {
  it('keeps the row a native view, so Next\'s layout transition doesn\'t animate the row\'s own moves', () => {
    const source = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(source).toMatch(/<View ref=\{actionsRef\} collapsable=\{false\} style=\{\[styles\.actions/);
  });
});
