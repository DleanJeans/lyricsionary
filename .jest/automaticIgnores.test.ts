import type { WordEntry } from '../src/types';
import { makeIgnoredWordChecker, useStore } from '../src/store/useStore';
import { isAutomaticallyIgnored, isKnownLanguageLine, isKnownLanguageWord, setAutomaticIgnoreEnv } from '../src/utils/automaticIgnores';
import { isSameLanguage } from '../src/constants/languages';
import { countWordOccurrences } from '../src/utils/wordFrequency';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));

const ignoredOf = (line: string, language: string, place?: { languages?: string[]; line?: string }) =>
  line.split(' ').filter((w) => isAutomaticallyIgnored(w, language, place));
const saved = (word: string, language: string, forms?: string[]) => ({ id: word, word, language, forms, contexts: [], pronunciation: '', lastLookedUp: 0 }) as WordEntry;
const learns = (native: string[], learning: string[]) =>
  setAutomaticIgnoreEnv({ languagesFor: () => native, isLearning: (l) => learning.some((x) => isSameLanguage(x, l)) });

beforeEach(() => {
  useStore.setState({ words: [], knownLists: {}, ignoredWords: [] });
  learns(['English'], ['German', 'French']);
});

describe('names and known words ignored on their own (LYR-641)', () => {
  it('ignores English words in German, French, Spanish, Italian and Portuguese lyrics', () => {
    for (const language of ['German', 'French', 'Spanish', 'Italian', 'Portuguese', 'de', 'fr']) {
      expect(ignoredOf("you the your know everything don't I'm we're lovin' yeah", language)).toHaveLength(10);
    }
  });

  it('leaves the words of the language alone, also ones English has', () => {
    expect(ignoredOf('ich die war Hand Kind so in was fast Gift Rose Mutter will not all wer Wolf Tag am Rat Wand Not Herbst Stein Klein', 'German')).toEqual([]);
    expect(ignoredOf('je suis pour comment main chat son court pain ma la pierre rose chance place nous sale car fin or an lie les', 'French')).toEqual([]);
    expect(ignoredOf('me sin once come son pan red mayo de la mar sol dice sale pie rosa vive', 'Spanish')).toEqual([]);
    expect(ignoredOf('sole mare cane dove come fare more due male estate amore stare fine', 'Italian')).toEqual([]);
  });

  it('leaves German nouns alone, whatever their capital, and slang no dictionary has', () => {
    expect(ignoredOf("Liebe Nacht Herz Freiheit Montag August Deutschland Digga krass nix hab' Babo Zorn Krebs Richter Hals Faust Bart Horn Adler Frau Mann", 'German')).toEqual([]);
  });

  it('ignores names, with their endings, but not ones that are words too', () => {
    expect(ignoredOf('Anna Peter Annas Berlin Sophie Paris', 'German')).toEqual(['Anna', 'Peter', 'Annas', 'Berlin', 'Sophie', 'Paris']);
    expect(ignoredOf("Michael d'Anna Berlin", 'French')).toEqual(['Michael', "d'Anna", 'Berlin']);
    expect(ignoredOf('Pierre Rose', 'French')).toEqual([]);
    expect(ignoredOf('Анна Москва любовь мир вера', 'Russian')).toContain('Анна');
    expect(ignoredOf('любовь мир вера надежда', 'Russian')).toEqual([]);
  });

  it('ignores English in lyrics in another script', () => {
    expect(isAutomaticallyIgnored('love', 'Korean')).toBe(true);
    expect(isAutomaticallyIgnored('사랑', 'Korean')).toBe(false);
    expect(isAutomaticallyIgnored('baby', 'Russian')).toBe(true);
  });

  it('guesses nothing for a language with no word list', () => {
    expect(ignoredOf('the love Anna', 'Swedish')).toEqual([]);
  });

  it('goes by the native language', () => {
    learns(['French'], ['German']);
    expect(ignoredOf('toujours the', 'German')).toEqual(['toujours']);
    expect(ignoredOf('toujours', 'French')).toEqual([]);
  });

  it('leaves saved words and the known list alone', () => {
    useStore.setState({ words: [saved('love', 'German'), saved('Anna', 'de', ['Annas'])], knownLists: { german: ['you'] } });
    expect(ignoredOf('love Anna Annas you your', 'German')).toEqual(['your']);
    useStore.setState({ words: [] });
    expect(ignoredOf('love', 'German')).toEqual(['love']);
  });
});

describe('lines all in a known language', () => {
  const line = "I'm not the only one";
  it('tells them from lines of the song', () => {
    expect(isKnownLanguageLine(line, ['German'])).toBe(true);
    expect(isKnownLanguageLine('Put your hands up in the air', ['French'])).toBe(true);
    expect(isKnownLanguageLine('Baby, ich will not the only one', ['German'])).toBe(false);
    expect(isKnownLanguageLine('Das war so warm im Wind', ['German'])).toBe(false);
    expect(isKnownLanguageLine('Oh baby', ['German'])).toBe(false);
  });

  it('ignores the words both languages have only there', () => {
    const isIgnored = makeIgnoredWordChecker([]);
    expect(isIgnored('not', 'German')).toBe(false);
    expect(isIgnored('not', 'German', { languages: ['German'], line })).toBe(true);
    expect(countWordOccurrences([{ originalLyrics: `${line}\nIch bin in Not`, originalLanguages: ['German'] }], isIgnored).map((w) => w.word).sort()).toEqual(['Ich', 'Not', 'bin', 'in'].sort());
  });
});

describe('a song in several languages', () => {
  const place = { languages: ['English', 'German'] };
  it('ignores the part in a native language', () => {
    expect(isAutomaticallyIgnored('hand', 'English', place)).toBe(true);
    expect(isAutomaticallyIgnored('hand', 'German', { languages: ['German', 'English'] })).toBe(false);
  });
  it('leaves a part in a language being learned', () => {
    learns(['Vietnamese', 'English'], ['German', 'English']);
    expect(isAutomaticallyIgnored('hand', 'English', place)).toBe(false);
    expect(isAutomaticallyIgnored('love', 'German', { languages: ['German', 'English'] })).toBe(false);
    expect(isAutomaticallyIgnored('love', 'German', { languages: ['German'] })).toBe(true);
  });
  it('leaves a song all in the native language', () => {
    expect(isAutomaticallyIgnored('love', 'English', { languages: ['English'] })).toBe(false);
  });
});

describe('undoing it', () => {
  const isIgnored = (word: string) => makeIgnoredWordChecker(useStore.getState().ignoredWords)(word, 'German');
  it('unignores and ignores again', async () => {
    const { toggleIgnoredWord } = useStore.getState();
    expect(isIgnored('Anna')).toBe(true);
    await toggleIgnoredWord('Anna', 'German');
    expect(isIgnored('Anna')).toBe(false);
    await toggleIgnoredWord('Anna', 'German');
    expect(isIgnored('Anna')).toBe(true);
    expect(useStore.getState().ignoredWords).toEqual([{ word: 'anna', language: 'German' }]);
  });
  it('still ignores and unignores other words', async () => {
    const { toggleIgnoredWord, ignoreWords } = useStore.getState();
    await toggleIgnoredWord('Haus', 'German');
    expect(isIgnored('Haus')).toBe(true);
    await toggleIgnoredWord('Haus', 'German');
    expect(useStore.getState().ignoredWords).toEqual([]);
    await toggleIgnoredWord('love', 'German');
    await ignoreWords(['love'], 'German');
    expect(isIgnored('love')).toBe(true);
  });
  it('ignores a saved name by hand before it is deleted', async () => {
    useStore.setState({ words: [saved('Anna', 'German')] });
    await useStore.getState().toggleIgnoredWord('Anna', 'German');
    expect(isIgnored('Anna')).toBe(true);
  });
});

it('only asks for the meaning of words that are the song’s', () => {
  expect(isKnownLanguageWord('love', 'German')).toBe(true);
  expect(isKnownLanguageWord('Liebe', 'German')).toBe(false);
});
