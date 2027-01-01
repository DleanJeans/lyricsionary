import { readFileSync } from 'fs';
import { join } from 'path';
import { lineSpelling, opensLine } from '../src/utils/lineSpelling';
import { getWiktionaryDefinitions, type WiktionaryDefinition } from '../src/utils/wiktionary';

vi.mock('../src/utils/wiktionary', () => ({ getWiktionaryDefinitions: vi.fn() }));
vi.mock('../src/utils/meaningSynonyms', () => ({ peekSynonyms: () => [] }));

const read = vi.mocked(getWiktionaryDefinitions);
const defs = (partOfSpeech: string, ...texts: string[]): WiktionaryDefinition[] => texts.map((text) => ({ partOfSpeech, text }));

const PAGES: Record<string, WiktionaryDefinition[]> = {
  lange: defs('Adverb', 'long', 'for a long time'),
  liebe: defs('Verb', 'to love'),
  morgen: defs('Adverb', 'tomorrow'),
  dann: defs('Adverb', 'then'),
};
const Lange = defs('Proper noun', 'a common surname transferred from the nickname');
const Liebe = defs('Noun', 'love', 'sex');
const Morgen = defs('Noun', 'morning', 'tomorrow');

const spelled = async (word: string, written: WiktionaryDefinition[], translation: string | undefined, atStart: boolean) =>
  (await lineSpelling(word, 'German', written, translation, atStart)).spelling;

describe('the spelling of a capitalized word that its line means', () => {
  beforeEach(() => {
    read.mockReset();
    read.mockImplementation(async (word) => PAGES[word] ?? []);
  });

  it('is the lowercase one when the translation has its meaning and not the capitalized one\'s', async () => {
    expect(await spelled('Lange', Lange, 'Long nights without pu...', true)).toBe('lower');
    expect(await spelled('Lange', Lange, 'I waited a long time', false)).toBe('lower');
    expect(await spelled('Morgen', Morgen, 'See you tomorrow', true)).toBe('lower');
  });

  it('is the capitalized one when only that fits', async () => {
    expect(await spelled('Morgen', Morgen, 'The morning comes', true)).toBe('written');
    expect(await spelled('Liebe', Liebe, 'Love is all', false)).toBe('written');
    // Nothing more to ask Wiktionary mid-line
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('takes a surname-only page as lowercase at the start of a line', async () => {
    expect(await spelled('Lange', Lange, undefined, true)).toBe('lower');
    expect(await spelled('Lange', Lange, 'Endless nights', true)).toBe('lower');
    expect(await spelled('Lange', Lange, 'Endless nights', false)).toBeNull();
    expect(await spelled('Lange', Lange, undefined, false)).toBeNull();
  });

  it('leaves the word alone when nothing tells', async () => {
    expect(await spelled('Liebe', Liebe, 'Something else', false)).toBeNull();
    expect(await spelled('Liebe', Liebe, undefined, true)).toBeNull();
    // No entry of its own: the meanings are the lowercase word's already
    expect(await spelled('Dann', PAGES.dann, 'And then', true)).toBeNull();
    read.mockClear();
    expect(await spelled('lange', PAGES.lange, 'long', true)).toBeNull();
    expect(await spelled('LANGE', Lange, 'long', true)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('knows when a word opens its line', () => {
    expect(opensLine('Lange Nächte ohne', 'Lange')).toBe(true);
    expect(opensLine('"Lange Nächte', 'Lange')).toBe(true);
    expect(opensLine('So lange', 'lange')).toBe(false);
    expect(opensLine(undefined, 'Lange')).toBe(false);
  });

  it('is asked by Learn, a tapped word and Word Editor', () => {
    for (const file of ['screens/LearnScreen.tsx', 'hooks/useTapAutoSave.ts', 'screens/WordLookupScreen.tsx']) {
      expect(readFileSync(join(__dirname, '../src', file), 'utf8')).toContain('await lineSpelling(');
    }
  });
});
