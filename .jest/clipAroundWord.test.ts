import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { charsForWidth, clipAroundWord } from '../src/utils/clipAroundWord';

const long = `${'avant '.repeat(40)}normalité ${'après '.repeat(40)}`.trim();

describe('book sentences on Words (LYR-532)', () => {
  it('leaves a short sentence whole', () => {
    expect(clipAroundWord('La normalité est un mythe', 'normalité', 90)).toBe('La normalité est un mythe');
  });

  it('cuts a long one around the word, between words', () => {
    const cut = clipAroundWord(long, 'normalité', 90);
    expect(cut).toMatch(/^…\s(avant )+normalité (après ?)+\s…$/);
    expect(cut.length).toBeLessThanOrEqual(94);
    expect(Math.abs(cut.indexOf('normalité') - cut.length / 2)).toBeLessThan(20);
  });

  it('gives the room to one side when the word is at an end', () => {
    expect(clipAroundWord(`normalité ${'après '.repeat(40)}`, 'normalité', 90)).toMatch(/^normalité (après ?){12,}\s…$/);
    expect(clipAroundWord(`${'avant '.repeat(40)}normalité`, 'normalité', 90)).toMatch(/^…\s(avant ){12,}normalité$/);
  });

  it('fits three lines of the width', () => {
    expect(charsForWidth(260)).toBeLessThan(3 * 40);
    expect(charsForWidth(520)).toBeGreaterThan(charsForWidth(260));
  });

  it('is used for book sentences in the table and on cards', () => {
    expect(readFileSync('src/components/WordCard.tsx', 'utf8').match(/<BookSentence /g)).toHaveLength(2);
  });
});
