import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/components/LevelBar.tsx', 'utf8');

describe('Words screen level bar labels (LYR-312)', () => {
  it('puts each count, in its level color, over the score range', () => {
    const count = source.indexOf('[styles.count, { color: getMasteryLevelColor(level) }');
    expect(count).toBeGreaterThan(-1);
    expect(source.indexOf('>{LEVEL_RANGES[level]}</Text>')).toBeGreaterThan(count);
  });

  it('has equal columns, no dots and no cut-off text', () => {
    expect(source).toMatch(/label: \{\s+flex: 1,/);
    expect(source).not.toContain('styles.dot');
    expect(source).not.toContain('numberOfLines');
  });

  it('keeps the counts close under the bar', () => {
    expect(source).toMatch(/labels: \{[^}]*marginTop: 2,/);
  });
});
