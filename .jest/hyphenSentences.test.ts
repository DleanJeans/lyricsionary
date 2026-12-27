import { describe, expect, it } from 'vitest';
import { cleanLyricWord, isLyricWord, splitDashedWords, splitLyricTokens } from '../src/utils/cleanLyrics';
import { findDefinitionHighlight } from '../src/utils/definitionHighlight';
import { checkDictation } from '../src/utils/dictation';
import { canJustify } from '../src/utils/books/readSettings';

const words = (line: string) => splitLyricTokens(line).map(cleanLyricWord).filter(isLyricWord);
const english = 'conducive to a never-ever-smoking-weed-again approach';

describe('a sentence written with hyphens (LYR-496)', () => {
  it('splits into its words, keeping the text as written', () => {
    const line = 'tu-ne-fumeras-plus-jamais-d’herbe...';
    expect(words(line)).toEqual(['tu', 'ne', 'fumeras', 'plus', 'jamais', "d'herbe"]);
    expect(splitLyricTokens(line).join('')).toBe(line);
  });

  it('leaves hyphenated words, spelled-out letters and stutters whole', () => {
    for (const word of ['peut-être', 'arc-en-ciel', 'state-of-the-art', 'je-ne-sais-quoi', 'b-e-a-u-t-y', 'la-la-la-la-la', '1-800-555-12-12']) {
      expect(splitLyricTokens(word)).toEqual([word]);
    }
  });

  it('splits the translation too, so each word can be picked and highlighted', () => {
    const tokens = splitDashedWords(english);
    expect(tokens.map((t) => t.text)).toEqual(['conducive', 'to', 'a', 'never-', 'ever-', 'smoking-', 'weed-', 'again', 'approach']);
    tokens.forEach((t) => expect(english.slice(t.start, t.start + t.text.length)).toBe(t.text));
    const at = english.indexOf('never');
    expect(findDefinitionHighlight(english, ['never'])).toEqual([[at, at + 5]]);
  });

  it('does not ask for the hyphens when the line is typed', () => {
    const result = checkDictation('tu-ne-fumeras-plus-jamais', 'tu ne fumeras plus jamais');
    expect(JSON.stringify(result)).not.toContain('"-"');
  });
});

describe('a hyphen sentence in a book', () => {
  it('is not justified, so no space spreads after its hyphens', () => {
    expect(canJustify(['du tu-ne-fumeras-plus-jamais-d’herbe... Je ne'])).toBe(false);
    expect(canJustify(['un peut-être - arc-en-ciel'])).toBe(true);
  });
});
