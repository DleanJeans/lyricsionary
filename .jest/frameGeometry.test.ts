import { describe, expect, it } from 'vitest';
import { frameHeight, frameSide, spaceBetween, TIGHT_SIDE } from '../src/utils/frameGeometry';
import { FRAME_PADDING_DEFAULT, FRAME_PADDING_MAX, FRAME_PADDING_MIN } from '../src/utils/framePadding';

const BORDER = 1.5;
/** Google Sans: where the line's middle, the baseline, the top of é and the bottom of p are */
const inside = (letters: string, fontSize: number, lineHeight: number, padding: number, top = 0.736, under = 0) => {
  const baseline = lineHeight / 2 + 0.34 * fontSize;
  const frame = frameHeight({ letters, fontSize, lineHeight, padding });
  const bottom = lineHeight - frame.bottom;
  return {
    over: baseline - top * fontSize - (bottom - frame.height) - BORDER,
    below: bottom - BORDER - (baseline + under * fontSize),
  };
};

describe('the frame around a selected word (LYR-463)', () => {
  it('stays clear of the letters, with the same room over them as under, at every line spacing', () => {
    for (const fontSize of [14, 18, 24, 32]) {
      for (const ratio of [1.3, 1.6, 2]) {
        for (const padding of [FRAME_PADDING_MIN, FRAME_PADDING_DEFAULT, FRAME_PADDING_MAX]) {
          const plain = inside('aliénée', fontSize, fontSize * ratio, padding);
          const low = inside('pays', fontSize, fontSize * ratio, padding, 0.736, 0.232);
          for (const { over, below } of [plain, low]) {
            expect(over).toBeGreaterThan(0.5);
            expect(Math.abs(over - below)).toBeLessThan(0.6);
          }
        }
      }
    }
  });

  it('reaches over an accented capital', () => {
    expect(inside('École', 20, 32, FRAME_PADDING_DEFAULT, 0.901).over).toBeGreaterThan(0.5);
  });

  it('keeps its sides between the word and its neighbors, whatever the slider says', () => {
    for (const fontSize of [14, 18, 24, 32]) {
      const space = spaceBetween(fontSize, false);
      expect(frameSide(FRAME_PADDING_MAX, space)).toBeLessThan(space);
      expect(frameSide(FRAME_PADDING_DEFAULT, space) - BORDER).toBeGreaterThanOrEqual(0);
    }
    expect(frameSide(FRAME_PADDING_MAX, spaceBetween(20, true))).toBe(FRAME_PADDING_MAX);
    expect(frameSide(FRAME_PADDING_MAX, 0)).toBe(TIGHT_SIDE);
  });
});
