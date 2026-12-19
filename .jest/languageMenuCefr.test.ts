import { cefrByLanguage, cefrFor } from '../src/utils/cefr';

const word = (id: string, language: string): any => ({ id, language, text: id, pronunciation: 'x', contexts: [{ context: 'a b' }], audio: [{}] });

// LYR-168: each language in the Words language drop-down shows its level beside its name
describe('cefrFor', () => {
  const words = [word('a', 'German'), word('b', 'French'), word('c', 'Japanese')];

  it('finds a language level by name or by code', () => {
    const levels = cefrByLanguage(words);
    expect(cefrFor(levels, 'German')?.level).toBe('A0');
    expect(cefrFor(levels, 'de')?.language).toBe('German');
    expect(cefrFor(levels, 'fr')?.language).toBe('French');
  });

  it('has no level for a language left out of the level, or with no words', () => {
    const levels = cefrByLanguage(words, undefined, (l) => l === 'Japanese');
    expect(cefrFor(levels, 'Japanese')).toBeUndefined();
    expect(cefrFor(levels, 'Spanish')).toBeUndefined();
  });
});
