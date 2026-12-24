import type { WordEntry } from '../src/types';
import { isLineInLanguage, lineLanguagesOf, lineWordFinder, wordLanguagesOf, wordsNeedingMeanings } from '../src/utils/lineLanguage';
import { clearMeanings, noteMeanings } from '../src/utils/translationLanguage';

const entry = (word: string, language: string): WordEntry => ({
  id: `${language}-${word}`,
  word,
  language,
  pronunciation: '',
  contexts: [],
  lastLookedUp: 0,
});

// DJ's Italian and French song (LYR-13)
const lines = [
  'Per me, sei la Nesta del mio Maldini',
  'Per te, je refuserai le paradis',
  'Per te, je couperais même mes spaghetti',
  "Pourquoi t'en aller ?",
  'Pourquoi me laisser ?',
];
const song = { originalLanguages: ['Italian', 'French'], originalLyrics: lines.join('\n') };
// Words saved so far, some in the wrong language for the line: me, te and la saved as Italian
const saved = [
  ...['per', 'me', 'te', 'la', 'sei'].map((w) => entry(w, 'Italian')),
  ...['je', 'le', 'paradis', 'pourquoi'].map((w) => entry(w, 'French')),
];

describe.each([
  ['with saved words', saved],
  ['with no saved words', [] as WordEntry[]],
])('Italian and French song lines %s', (_, words) => {
  const lineLanguage = (line: string) => lineLanguagesOf(song, line, words)?.[0];
  const wordLanguage = (line: string, word: string) => wordLanguagesOf(song, line, word, words)?.[0];

  it('an Italian line is Italian', () => {
    expect(lineLanguage(lines[0])).toBe('Italian');
    expect(wordLanguage(lines[0], 'Maldini')).toBe('Italian');
  });

  it('a line mostly in French is French, its Italian start Italian', () => {
    expect(lineLanguage(lines[1])).toBe('French');
    for (const w of ['Per', 'te']) expect(wordLanguage(lines[1], w)).toBe('Italian');
    for (const w of ['je', 'refuserai', 'le', 'paradis']) expect(wordLanguage(lines[1], w)).toBe('French');
  });

  it('spaghetti stays Italian in a French line', () => {
    expect(lineLanguage(lines[2])).toBe('French');
    expect(wordLanguage(lines[2], 'spaghetti')).toBe('Italian');
    for (const w of ['couperais', 'même', 'mes']) expect(wordLanguage(lines[2], w)).toBe('French');
  });

  it('the last two lines are French, even with me saved as Italian', () => {
    expect(lineLanguage(lines[3])).toBe('French');
    expect(lineLanguage(lines[4])).toBe('French');
    expect(wordLanguage(lines[4], 'me')).toBe('French');
    expect(wordLanguage(lines[4], 'laisser')).toBe('French');
  });
});

describe('quizzes on mixed lines', () => {
  it('a French word of a mostly Italian line counts as in French', () => {
    const line = 'Per te, amore mio, je refuserai';
    const words = [entry('refuserai', 'French'), entry('amore', 'Italian')];
    expect(lineLanguagesOf(song, line, words)?.[0]).toBe('Italian');
    expect(isLineInLanguage(song, line, 'French', words)).toBe(false);
    expect(isLineInLanguage(song, line, 'French', words, 'refuserai')).toBe(true);
    expect(isLineInLanguage(song, line, 'Italian', words, 'refuserai')).toBe(false);
    expect(isLineInLanguage(song, line, 'Italian', words, 'amore')).toBe(true);
  });

  it('a line set to a language keeps every word in it', () => {
    const set = { ...song, lineLanguages: { [lines[1]]: 'Italian' } };
    expect(wordLanguagesOf(set, lines[1], 'je', saved)).toEqual(['Italian']);
  });

  it('a song in one language is unchanged', () => {
    expect(wordLanguagesOf({ originalLanguages: ['French'] }, lines[1], 'Per', [])).toEqual(['French']);
  });
});

describe("a word isn't quizzed in a line in another language (LYR-37)", () => {
  it('a word saved as French is not in a Swiss German line', () => {
    const swiss = { originalLanguages: ['German', 'French'], originalLyrics: 'Han kei luck, shit isch tough\nJ’ai pas de chance' };
    const words = [entry('shit', 'French')];
    expect(isLineInLanguage(swiss, 'Han kei luck, shit isch tough', 'French', words, 'shit')).toBe(false);
    expect(isLineInLanguage(swiss, 'Han kei luck, shit isch tough', 'German', words, 'shit')).toBe(true);
  });

  it('works for languages with no common words listed, by the other saved words', () => {
    const song2 = { originalLanguages: ['Dutch', 'Swedish'], originalLyrics: 'ik wil fika met jou\nvi ses i morgon' };
    const words = [entry('fika', 'Swedish'), ...['ik', 'wil', 'met', 'jou'].map((w) => entry(w, 'Dutch'))];
    expect(isLineInLanguage(song2, 'ik wil fika met jou', 'Swedish', words, 'fika')).toBe(false);
    expect(isLineInLanguage(song2, 'ik wil fika met jou', 'Dutch', words, 'ik')).toBe(true);
  });

  it('with nothing else saved in the line, the nearest line tells', () => {
    const song2 = { originalLanguages: ['Swedish', 'Dutch'], originalLyrics: 'ik wil fika met jou\nik hou van jou' };
    const words = [entry('fika', 'Swedish'), ...['hou', 'van'].map((w) => entry(w, 'Dutch'))];
    expect(isLineInLanguage(song2, 'ik wil fika met jou', 'Swedish', words, 'fika')).toBe(false);
  });
});

describe('each word of a mixed line found in its own language (LYR-13)', () => {
  it('te is found among Italian words and paradis among French ones, both saved in both', () => {
    const words = [entry('te', 'Italian'), entry('te', 'French'), entry('paradis', 'French'), entry('paradis', 'Italian')];
    const finder = lineWordFinder(song, lines[1], words);
    expect(finder.languageOf('te')).toBe('Italian');
    expect(finder.findEntry('te')?.language).toBe('Italian');
    expect(finder.languageOf('paradis')).toBe('French');
    expect(finder.findEntry('paradis')?.language).toBe('French');
  });

  it('a word saved only in the other language is still found', () => {
    const finder = lineWordFinder(song, lines[1], [entry('je', 'Italian')]);
    expect(finder.findEntry('je')?.language).toBe('Italian');
  });

  it('a song in one language finds every word in it', () => {
    const finder = lineWordFinder({ originalLanguages: ['French'] }, lines[1], [entry('per', 'French')]);
    expect(finder.languageOf('per')).toBe('French');
    expect(finder.findEntry('per')?.language).toBe('French');
  });
});

describe("a word's meanings in the line's translation tell its language (LYR-13)", () => {
  const line = "Ma tu sei l'isola sur laquelle je veux m'échouer";
  const mixed = {
    originalLanguages: ['French', 'Italian'],
    originalLyrics: line,
    translations: [{ language: 'English', lyrics: 'But you are the island on which I want to run aground' }],
  } as any;
  const wordLanguage = (word: string) => wordLanguagesOf(mixed, line, word, [])?.[0];

  beforeEach(() => {
    clearMeanings();
    noteMeanings('ma', 'Italian', ['but', 'however']);
    noteMeanings('ma', 'French', ['feminine singular of mon', 'my']);
    noteMeanings('isola', 'Italian', ['island']);
    noteMeanings('isola', 'French', []);
  });
  afterAll(() => clearMeanings());

  it('ma and isola are Italian, tu between Italian words too', () => {
    expect(wordLanguage('Ma')).toBe('Italian');
    expect(wordLanguage('isola')).toBe('Italian');
    expect(wordLanguage("l'isola")).toBe('Italian');
    expect(wordLanguage('tu')).toBe('Italian');
    expect(wordLanguage('sei')).toBe('Italian');
  });

  it("tu goes by its Italian neighbors even when only French tu's meaning is in the translation", () => {
    noteMeanings('tu', 'French', ['you (singular)', 'past participle of taire']);
    noteMeanings('tu', 'Italian', ['thou']);
    expect(wordLanguage('tu')).toBe('Italian');
    expect(wordLanguage('Ma')).toBe('Italian');
  });

  it('the French end of the line stays French', () => {
    for (const w of ['sur', 'laquelle', 'je', 'veux']) expect(wordLanguage(w)).toBe('French');
  });

  it("asks for the meanings of words nothing else tells, in the languages they aren't read in", () => {
    clearMeanings();
    const asked = wordsNeedingMeanings(mixed, line);
    expect(asked.map((a) => a.word)).toEqual(expect.arrayContaining(['Ma', 'isola']));
    expect(asked.map((a) => a.word)).not.toContain('sei');
    noteMeanings('isola', 'Italian', ['island']);
    expect(wordsNeedingMeanings(mixed, line).find((a) => a.word === 'isola')?.languages).toEqual(['French']);
  });

  it('a line with no English translation asks nothing', () => {
    clearMeanings();
    expect(wordsNeedingMeanings({ ...mixed, translations: [] }, line)).toEqual([]);
  });
});

// DJ's German and Italian song (LYR-195): in is Italian as well as German, so it follows the German words around it
describe('German and Italian song', () => {
  const line = "Ich kam ma' rüber, wollt was sagen, spielte mir nicht in die Karten";
  const song = { originalLanguages: ['German', 'Italian'], originalLyrics: line };

  it.each([[[] as WordEntry[]], [[entry('in', 'Italian')]]])('in is German in a German line', (words) => {
    expect(lineLanguagesOf(song, line, words)?.[0]).toBe('German');
    for (const w of ['in', 'die', 'nicht', 'mir', 'Karten']) expect(wordLanguagesOf(song, line, w, words)?.[0]).toBe('German');
  });

  it('in stays Italian in an Italian line', () => {
    const italian = 'Sono in una città che non conosco';
    const it2 = { originalLanguages: ['German', 'Italian'], originalLyrics: italian };
    expect(wordLanguagesOf(it2, italian, 'in', [])?.[0]).toBe('Italian');
  });
});
