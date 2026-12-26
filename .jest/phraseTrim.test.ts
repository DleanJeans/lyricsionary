import { describe, expect, it } from 'vitest';
import { isSelectedPhrase, phraseWordAt, toggleWord, trimPhrase } from '../src/utils/phraseTrim';
import { joinLineWords } from '../src/utils/splitPhrases';

// "Sie gibt das Buch zurück." with "gibt das Buch zurück" dragged across
const tokens = ['gibt', ' ', 'das', ' ', 'Buch', ' ', 'zurück.'];
const ends = [8, 9, 12, 13, 17, 18, 25];

describe('leaving words out of a dragged phrase (LYR-471)', () => {
  const phrase = trimPhrase(tokens, ends);

  it('keeps the words and where each is in the line', () => {
    expect(phrase.words).toEqual(['gibt', 'das', 'Buch', 'zurück']);
    expect(phrase.spans[1]).toEqual([9, 12]);
    expect(phraseWordAt(phrase, 13)).toBe(2);
    expect(phraseWordAt(phrase, 0)).toBe(-1);
  });

  it('leaves a middle word out and puts it back', () => {
    const next = toggleWord(phrase, 1)!;
    expect(joinLineWords(next.kept)).toBe('gibt … Buch … zurück');
    const dropped = { ...phrase, dropped: next.dropped };
    expect(isSelectedPhrase(dropped, joinLineWords(next.kept))).toBe(true);
    expect(isSelectedPhrase(dropped, 'gibt')).toBe(false);
    expect(toggleWord(dropped, 1)!.dropped).toEqual([]);
  });

  it('never leaves out the last word', () => {
    expect(toggleWord({ ...phrase, dropped: [0, 1, 2] }, 3)).toBeNull();
  });
});
