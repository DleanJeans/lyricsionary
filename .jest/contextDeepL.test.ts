import { getSentenceTranslation, readSentenceTranslations, withSentenceTranslation } from '../src/store/useSentenceTranslations';

declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
const read = (p: string) => fs.readFileSync(path.join(__dirname, '../src', p), 'utf8');

describe('Context card DeepL translation (LYR-224)', () => {
  it('is kept by sentence, so another word from the same sentence shows it', () => {
    const saved = withSentenceTranslation({}, 'La thérapie  IFS nous permet', 'Therapy lets us');
    expect(getSentenceTranslation(saved, ' La thérapie IFS nous permet ')).toBe('Therapy lets us');
    expect(getSentenceTranslation(saved, 'Autre phrase')).toBeUndefined();
  });

  it('is removed for every word when deleted', () => {
    const saved = withSentenceTranslation({ 'a b': 'x' }, 'a  b', '');
    expect(getSentenceTranslation(saved, 'a b')).toBeUndefined();
  });

  it('reads saved data safely', () => {
    expect(readSentenceTranslations('{"a":"b","c":3}')).toEqual({ a: 'b' });
    expect(readSentenceTranslations('nope')).toEqual({});
    expect(readSentenceTranslations(null)).toEqual({});
  });

  it('puts Explain in Google and Translate in DeepL on one row', () => {
    const card = read('components/WordSenseCard.tsx');
    expect(card).toMatch(/<View style=\{styles\.actionRow\}>[\s\S]*Explain in Google[\s\S]*Translate in DeepL[\s\S]*Delete translation/);
  });
});
