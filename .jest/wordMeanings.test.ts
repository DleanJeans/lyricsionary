import { meaningKey, wordMeanings } from '../src/utils/wordMeanings';

describe('Word Details Meanings section', () => {
  const wer = [
    { partOfSpeech: 'Pronoun', text: 'who' },
    { partOfSpeech: 'Pronoun', text: 'whoever, anyone who' },
    { partOfSpeech: 'Pronoun', text: '(colloquial) someone, somebody' },
  ];

  it('shows each saved meaning once with how many contexts use it', () => {
    const { saved } = wordMeanings(
      [{ definition: 'someone' }, { definition: 'who' }, { definition: ' Who ' }, { definition: '' }],
      []
    );
    expect(saved).toEqual([
      { key: 'who', text: 'who', count: 2 },
      { key: 'someone', text: 'someone', count: 1 },
    ]);
  });

  it('suggests only the Wiktionary meanings no context uses', () => {
    const { suggested } = wordMeanings([{ definition: 'someone' }, { definition: 'who' }], wer);
    expect(suggested).toEqual([{ text: 'whoever, anyone who', partOfSpeech: 'pronoun' }]);
  });

  it('keeps a qualifier but ignores it when matching', () => {
    const { suggested } = wordMeanings([{ definition: 'who' }], wer);
    expect(suggested.map((s) => s.text)).toEqual(['whoever, anyone who', '(colloquial) someone, somebody']);
  });

  it('counts a sense as used when a context uses any of its synonyms', () => {
    const { suggested } = wordMeanings([{ definition: 'somebody' }], wer);
    expect(suggested.map((s) => s.text)).toEqual(['who', 'whoever, anyone who']);
  });

  it('drops a verb\'s "to" from suggestions and repeats', () => {
    const { suggested } = wordMeanings([], [
      { partOfSpeech: 'Verb', text: 'to hold' },
      { partOfSpeech: 'Verb', text: 'to hold' },
    ]);
    expect(suggested).toEqual([{ text: 'hold', partOfSpeech: 'verb' }]);
  });

  it('groups a verb with and without its "to"', () => {
    expect(meaningKey('to take')).toBe(meaningKey('take'));
    const { saved } = wordMeanings([{ definition: 'to take', partOfSpeech: 'verb' }, { definition: 'take' }]);
    expect(saved).toEqual([{ key: 'take', text: 'take', count: 2 }]);
  });

  it('has no key for an empty definition', () => {
    expect(meaningKey('  ')).toBe('');
    expect(meaningKey(undefined)).toBe('');
  });
});
