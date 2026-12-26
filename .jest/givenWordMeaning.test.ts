import { givenWordMeaning } from '../src/utils/meaningDisplay';
import { pickResultOptions } from '../src/utils/pickResult';

const word = (w: string, language: string, definition: string, partOfSpeech?: string) =>
  ({ id: w, word: w, language, contexts: [{ definition, partOfSpeech }], definitions: [] } as any);

describe('givenWordMeaning', () => {
  const words = [word('schauen', 'German', 'to look; to watch', 'verb'), word('schauen', 'French', 'wrong language')];
  it('gives the meaning of a saved wrong word, ignoring case', () => {
    expect(givenWordMeaning('Schauen', 'de', words)).toBe('look');
  });
  // LYR-414
  it('keeps the "to" of a meaning with no type', () => {
    expect(givenWordMeaning('iusques', 'French', [word('iusques', 'French', 'to the')])).toBe('to the');
  });
  it('is empty for an unsaved word or a blank one', () => {
    expect(givenWordMeaning('schau', 'German', words)).toBe('');
    expect(givenWordMeaning('  ', 'German', words)).toBe('');
  });

  // LYR-395: "muss" showed the noun's "a must"
  const german = [word('Muss', 'German', 'a must'), word('muss', 'German', 'have to'), word('musst', 'German', 'have to')];
  it('keeps a German verb apart from the noun spelled like it', () => {
    expect(givenWordMeaning('muss', 'German', german)).toBe('have to');
    expect(givenWordMeaning('Muss', 'German', german)).toBe('a must');
    expect(givenWordMeaning('muss', 'German', [german[0]])).toBe('');
  });

  it('notes the answer with the meaning the quiz asked', () => {
    const entry = { word: 'muss', language: 'German', contexts: [{ definition: 'to have to; must', partOfSpeech: 'verb' }] } as any;
    const options = pickResultOptions(['muss', 'musst'], 0, 1, 'lyric', entry, german, {}, 'to have to; must');
    expect(options[0].note).toBe('have to');
    expect(options[1].note).toBe('have to');
  });
});
