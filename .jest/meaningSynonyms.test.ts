import { readFileSync } from 'fs';
import type { WordEntry } from '../src/types';
import { getMeaningSynonyms, parseEnglishMeaningSynonyms, parseVietnameseMeaningSynonyms, resetMeaningSynonymsForTests, synonymHeadwords } from '../src/utils/meaningSynonyms';
import { guessMatches } from '../src/utils/meaningGuess';
import { buildMeaningQuiz } from '../src/utils/wordQuiz';
import { fetchPageHtml } from '../src/utils/wiktionary';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('../src/utils/wiktionary', async (original) => ({ ...(await original<object>()), fetchPageHtml: vi.fn() }));

const page = (name: string) => readFileSync(`.jest/fixtures/wiktionary/${name}.html`, 'utf8');

describe('synonyms of the meaning are right too (LYR-557)', () => {
  it("reads English Wiktionary's, leaving out out-of-use senses and Thesaurus links", () => {
    const found = parseEnglishMeaningSynonyms(page('synonyms-eternal'), 'adjective');
    expect(found).toEqual(expect.arrayContaining(['endless', 'everlasting', 'unending', 'timeless']));
    expect(found).not.toContain('awful');
    expect(found.some((word) => word.includes(':'))).toBe(false);
    expect(guessMatches('endless', found)).toBe(true);
  });

  it("reads Vietnamese Wiktionary's", () => {
    const found = parseVietnameseMeaningSynonyms(page('synonyms-vui'), 'adjective');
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
    resetMeaningSynonymsForTests();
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
