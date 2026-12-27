import { isLearnFrom, learnFromFirst, learnFromFor, NO_LEARN_FROM, pickedLearnFrom, setCurrentLearnFrom, withException, withoutException, writeStartPair } from '../src/utils/learnFrom';
import { pickTranslationLanguage } from '../src/utils/nowPlaying';
import { besideVersion } from '../src/utils/books/versions';
import { lineTranslation } from '../src/utils/wordOfTheDay';
import { SYNCED_KEYS } from '../src/services/sync/records';
import type { Book, Song } from '../src/types';

const viForEnglish = withException(NO_LEARN_FROM, 'English', 'Vietnamese');

// LYR-499
describe('learnFrom', () => {
  afterEach(() => setCurrentLearnFrom(NO_LEARN_FROM));

  it('uses the exception, then the default, then English', () => {
    expect(learnFromFor('English', viForEnglish)).toBe('Vietnamese');
    expect(learnFromFor('en', viForEnglish)).toBe('Vietnamese');
    expect(learnFromFor('German', viForEnglish)).toBe('English');
    expect(learnFromFor('German', { ...viForEnglish, default: 'French' })).toBe('French');
  });
  it('picks nothing until set, nor the language itself', () => {
    expect(pickedLearnFrom('German', viForEnglish)).toBeUndefined();
    expect(pickedLearnFrom('French', { default: 'French', except: [] })).toBeUndefined();
    expect(pickedLearnFrom(undefined, viForEnglish)).toBeUndefined();
  });
  it('changes and removes an exception', () => {
    expect(withException(viForEnglish, 'English', 'French').except).toEqual([{ language: 'English', from: 'French' }]);
    expect(withoutException(viForEnglish, 'English')).toEqual(NO_LEARN_FROM);
  });
  // LYR-540
  it('keeps a language on the default until its From is picked', () => {
    const added = withException({ default: 'French', except: [] }, 'German', '');
    expect(isLearnFrom(added)).toBe(true);
    expect(learnFromFor('German', added)).toBe('French');
    expect(learnFromFor('German', withException(NO_LEARN_FROM, 'German', ''))).toBe('English');
    expect(withException(added, 'German', 'Vietnamese').except).toEqual([{ language: 'German', from: 'Vietnamese' }]);
  });
  it('validates and syncs the saved setting', () => {
    expect(isLearnFrom(viForEnglish)).toBe(true);
    expect(isLearnFrom({ except: [{ language: 'English' }] })).toBe(false);
    expect(isLearnFrom([])).toBe(false);
    expect(SYNCED_KEYS).toContain('learn_from');
  });
  it('puts the picked language first, else keeps the list', () => {
    const list = [{ language: 'French' }, { language: 'Vietnamese' }, { language: 'German' }];
    expect(learnFromFirst(list, 'English', viForEnglish).map((t) => t.language)).toEqual(['Vietnamese', 'French', 'German']);
    expect(learnFromFirst(list, 'German', viForEnglish)).toBe(list);
  });
  it('translates new songs into it, over the most used language', () => {
    const songs = [{ translations: [{ language: 'French' }] }];
    expect(pickTranslationLanguage(songs, ['English'], 'Vietnamese')).toBe('Vietnamese');
    expect(pickTranslationLanguage(songs, ['English'])).toBe('French');
    expect(pickTranslationLanguage(songs, ['English', 'Vietnamese'], 'Vietnamese')).toBe('French');
  });
  it('shows its translation first in quizzes', () => {
    const song = { originalLyrics: 'Hello', originalLanguages: ['English'], translations: [{ language: 'French', lyrics: 'Bonjour' }, { language: 'Vietnamese', lyrics: 'Xin chào' }] } as unknown as Song;
    expect(lineTranslation(song, 'Hello')).toBe('Bonjour / Xin chào');
    setCurrentLearnFrom(viForEnglish);
    expect(lineTranslation(song, 'Hello')).toBe('Xin chào / Bonjour');
  });
  it('puts its version beside a book, unless another was picked', () => {
    const book = (id: string, language: string, lastOpenedAt: number, more = {}) => ({ id, languages: [language], versionGroup: 'g', importedAt: 0, lastOpenedAt, ...more }) as unknown as Book;
    const versions = [book('fr', 'French', 3), book('vi', 'Vietnamese', 1)];
    expect(besideVersion([book('en', 'English', 5), ...versions], 'en')?.id).toBe('fr');
    expect(besideVersion([book('en', 'English', 5), ...versions], 'en', viForEnglish)?.id).toBe('vi');
    expect(besideVersion([book('en', 'English', 5, { besideVersionId: 'fr', webBesideVersionId: 'fr' }), ...versions], 'en', viForEnglish)?.id).toBe('fr');
  });
  it('starts Write on the song language and the one it is learned from', () => {
    expect(writeStartPair('en', viForEnglish)).toEqual({ from: 'Vietnamese', to: 'English' });
    expect(writeStartPair('German', viForEnglish)).toBeUndefined();
  });
});
