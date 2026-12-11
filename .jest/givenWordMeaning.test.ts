import { givenWordMeaning } from '../src/utils/meaningDisplay';

const word = (w: string, language: string, definition: string) =>
  ({ id: w, word: w, language, contexts: [{ definition }], definitions: [] } as any);

describe('givenWordMeaning', () => {
  const words = [word('schauen', 'German', 'to look; to watch'), word('schauen', 'French', 'wrong language')];
  it('gives the meaning of a saved wrong word, ignoring case', () => {
    expect(givenWordMeaning('Schauen', 'de', words)).toBe('look');
  });
  it('is empty for an unsaved word or a blank one', () => {
    expect(givenWordMeaning('schau', 'German', words)).toBe('');
    expect(givenWordMeaning('  ', 'German', words)).toBe('');
  });
});
