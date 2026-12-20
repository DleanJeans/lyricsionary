import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

describe('no clipped text (LYR-185)', () => {
  it('time tracker table never truncates or fixes column widths', () => {
    const src = readFileSync('src/components/UsageTime.tsx', 'utf8');
    expect(src).not.toMatch(/numberOfLines|ellipsizeMode/);
    expect(src).not.toMatch(/(today|week): \{ width:/);
    expect(src).toMatch(/minWidth: TODAY_WIDTH/);
  });
});
