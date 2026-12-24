import { rankInSeenList, type WordFrequency } from '../src/utils/wordFrequency';
import { languageKey } from '../src/constants/languages';

// LYR-148: Review's "Top #n seen" pill must match the number Words › Top › Seen shows for the word
const f = (word: string, count: number, language = 'French'): WordFrequency => ({ word, language, count, songCount: 1, sentenceCount: 1 });

describe('rankInSeenList', () => {
  // Sorted by appearances, as countWordOccurrences returns them; "le" and "y" are not saved
  const list = [f('le', 397), f('ich', 300, 'German'), f('je', 395), f('y', 66), f('veux', 64), f('veut', 20)];

  it('counts unsaved words ahead of it, like the Seen list does', () => {
    expect(rankInSeenList({ word: 'veux', language: 'French' }, list, languageKey)).toBe(4);
  });

  it('numbers each language on its own', () => {
    expect(rankInSeenList({ word: 'ich', language: 'German' }, list, languageKey)).toBe(1);
    expect(rankInSeenList({ word: 'je', language: 'fr' }, list, languageKey)).toBe(2);
  });

  it('ignores case and falls back to the best merged form', () => {
    expect(rankInSeenList({ word: 'Veux', language: 'French' }, list, languageKey)).toBe(4);
    expect(rankInSeenList({ word: 'vouloir', language: 'French', forms: ['veut', 'veux'] }, list, languageKey)).toBe(4);
  });

  it('gives none for a word not in the lyrics', () => {
    expect(rankInSeenList({ word: 'tout à fait', language: 'French' }, list, languageKey)).toBeNull();
  });
});
