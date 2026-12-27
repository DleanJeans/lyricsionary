import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { keyboardVisible } from '../src/utils/sheetDrag';

const src = (p: string) => readFileSync(`src/${p}`, 'utf8');

describe('the word sheet moving with the keyboard (LYR-537)', () => {
  it('keeps its own height while the keyboard is away', () => {
    expect(keyboardVisible(600, 300, 0, 320, 700)).toBe(600);
  });

  it('moves in step with the keyboard to the top part sitting on it', () => {
    expect(keyboardVisible(700, 200, 160, 320, 700)).toBe(610);
    expect(keyboardVisible(700, 200, 320, 320, 700)).toBe(520);
    expect(keyboardVisible(400, 300, 160, 320, 700)).toBe(510);
  });

  it('follows a keyboard that grows while open, up to the sheet itself', () => {
    expect(keyboardVisible(700, 200, 360, 320, 700)).toBe(560);
    expect(keyboardVisible(700, 500, 320, 320, 700)).toBe(700);
  });

  it('the meaning guess marks where the keyboard may start covering, and closes it on Check', () => {
    const quiz = src('components/MeaningGuess.tsx');
    expect(quiz).toMatch(/<SheetFold \/>\s*<KnownWord/);
    expect(quiz).toMatch(/Keyboard\.dismiss\(\);\s*if \(Platform\.OS !== 'web'\) await/);
    expect(src('components/WordSheet.tsx')).toContain('SheetFoldContext.Provider');
  });
});
