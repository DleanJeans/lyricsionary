import { readFileSync } from 'fs';
import type { WordEntry } from '../src/types';
import { fetchSynonyms, peekSynonyms, getMeaningSynonyms, sensesOf, synonymHeadwords } from '../src/utils/meaningSynonyms';
import { loadSynonymPages, parseEnglishSenses, parseVietnameseSenses, resetSynonymPagesForTests } from '../src/utils/synonymPages';
import { flushWrites } from '../src/services/storageWrites';
import { guessMatches } from '../src/utils/meaningGuess';
import { buildMeaningQuiz } from '../src/utils/wordQuiz';
import { findMeaningHighlight, pickDefinition } from '../src/utils/definitionHighlight';
import { fetchPageHtml } from '../src/utils/wiktionary';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('../src/utils/wiktionary', async (original) => ({ ...(await original<object>()), fetchPageHtml: vi.fn() }));

const page = (name: string) => readFileSync(`.jest/fixtures/wiktionary/${name}.html`, 'utf8');

describe('synonyms of the meaning are right too (LYR-557)', () => {
  it("reads English Wiktionary's, leaving out out-of-use senses and Thesaurus links", () => {
    const found = sensesOf(parseEnglishSenses(page('synonyms-eternal')), 'adjective').flatMap((s) => s.words);
    expect(found).toEqual(expect.arrayContaining(['endless', 'everlasting', 'unending', 'timeless']));
    expect(found).not.toContain('awful');
    expect(found.some((word) => word.includes(':'))).toBe(false);
    expect(guessMatches('endless', found)).toBe(true);
  });

  it("reads Vietnamese Wiktionary's", () => {
    const found = sensesOf(parseVietnameseSenses(page('synonyms-vui')), 'adjective').flatMap((s) => s.words);
    expect(found).toEqual(['vui vẻ', 'phấn khích', 'phấn khởi', 'phấn chấn']);
    expect(guessMatches('phấn khởi', found)).toBe(true);
  });

  it('looks up the words of an answer, not explanations', () => {
    expect(synonymHeadwords('to sin; to err (old)', false)).toEqual(['sin', 'err']);
    expect(synonymHeadwords('used to stress what was just said', false)).toEqual([]);
    expect(synonymHeadwords('vĩnh cửu', true)).toEqual(['vĩnh cửu']);
  });

  it('looks each meaning up once and keeps it, and asks again after a failure', async () => {
    const fetched = vi.mocked(fetchPageHtml);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetched.mockRejectedValueOnce(new Error('offline'));
    expect(await getMeaningSynonyms('eternal', 'adjective', 'French')).toEqual([]);
    fetched.mockResolvedValue(page('synonyms-eternal'));
    expect(await getMeaningSynonyms('eternal', 'adjective', 'French')).toContain('endless');
    await flushWrites();
    resetSynonymPagesForTests();
    expect(await getMeaningSynonyms('eternal', 'adjective', 'French')).toContain('endless');
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('never offers a synonym as a wrong choice', () => {
    const word = (name: string, definition: string) => ({ id: name, word: name, language: 'French', contexts: [{ context: name, definition }], createdAt: 1, updatedAt: 1 }) as unknown as WordEntry;
    const entry = word('éternel', 'eternal');
    const words = [entry, word('a', 'endless'), word('b', 'dog'), word('c', 'house'), word('d', 'river')];
    const quiz = buildMeaningQuiz({ entry, answer: 'eternal', synonyms: ['endless'] }, words)!;
    expect(quiz.options).not.toContain('endless');
  });
});

describe('a translation is matched by synonyms when it has none of the meanings (LYR-561)', () => {
  const suggestions = [{ text: 'eternal', partOfSpeech: 'Adjective' }, { text: 'timeless', partOfSpeech: 'Adjective' }];
  const synonyms = [{ text: 'endless', partOfSpeech: 'adjective' }];

  it('fills in the synonym the translation has', () => {
    expect(pickDefinition(suggestions, 'Under endless skies', synonyms)).toBe('endless');
    expect(pickDefinition([suggestions[0]], 'Under endless skies', synonyms)).toBe('endless');
  });

  it('lets an exact meaning win, and keeps the only meaning when nothing is there', () => {
    expect(pickDefinition(suggestions, 'Endless, eternal skies', synonyms)).toBe('eternal');
    expect(pickDefinition([suggestions[0]], 'Under the skies', synonyms)).toBe('eternal');
    expect(pickDefinition(suggestions, 'Under the skies', synonyms)).toBeNull();
  });

  it("highlights a synonym, a verb's in its other forms too, only without the meaning itself", () => {
    expect(findMeaningHighlight('Under endless skies', ['eternal'], synonyms)).toEqual([[6, 13]]);
    expect(findMeaningHighlight('Endless and eternal', ['eternal'], synonyms)).toEqual([[12, 19]]);
    expect(findMeaningHighlight('She abandoned me', ['to leave'], [{ text: 'to abandon' }])).toEqual([[4, 13]]);
  });

  it('gives the kept synonyms without asking Wiktionary, none for function words', async () => {
    resetSynonymPagesForTests();
    const fetched = vi.mocked(fetchPageHtml);
    fetched.mockClear();
    peekSynonyms([{ text: 'eternal', partOfSpeech: 'Adjective' }], 'French');
    await loadSynonymPages();
    expect(peekSynonyms([{ text: 'eternal', partOfSpeech: 'Adjective' }], 'French').map((s) => s.text)).toContain('endless');
    expect(peekSynonyms([{ text: 'to', partOfSpeech: 'Preposition' }], 'French')).toEqual([]);
    await fetchSynonyms([{ text: 'it', partOfSpeech: 'Pronoun' }], 'French');
    expect(fetched).not.toHaveBeenCalled();
  });
});
