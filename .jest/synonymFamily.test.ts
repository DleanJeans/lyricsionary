import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WordEntry } from '../src/types';
import { flushWrites } from '../src/services/storageWrites';
import { guessMeanings, synonymGuess } from '../src/hooks/useGuessSynonyms';
import { pickDefinition } from '../src/utils/definitionHighlight';
import { findSynonyms, synonymKey, withSynonyms, type MeaningSynonyms } from '../src/utils/englishSynonyms';
import { fetchSynonyms, peekSynonyms } from '../src/utils/meaningSynonyms';
import { synonymFamily } from '../src/utils/synonymFamily';
import { isSynonymPageKey, packPage, resetSynonymPagesForTests, SYNONYM_PAGE_KEYS, unpackPage, type SynonymPage } from '../src/utils/synonymPages';
import { clearMeanings, noteMeanings, translationLanguageIndex } from '../src/utils/translationLanguage';
import { fetchPageHtml } from '../src/utils/wiktionary';
import { buildMeaningQuiz } from '../src/utils/wordQuiz';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('../src/utils/wiktionary', async (original) => ({ ...(await original<object>()), fetchPageHtml: vi.fn() }));

// What English Wiktionary listed on 2026-12-28, a list per sense
const VERBS: Record<string, string[][]> = {
  humiliate: [['debase', 'demean', 'disgrace', 'mortify', 'shame'], ['debase', 'demote', 'humble']],
  debase: [['abase', 'adulterate', 'degrade', 'demean', 'debauch']],
  demean: [['discredit', 'humiliate', 'slur'], ['bring low', 'embarrass', 'mortify']],
  disgrace: [['discredit', 'disparage', 'humiliate']],
  mortify: [['demean', 'humiliate', 'shame']],
  shame: [['abash'], ['demean', 'humiliate', 'insult', 'mortify', 'confound']],
  discredit: [['demean', 'disgrace', 'dishonour']],
  insult: [['disrespect', 'affront', 'disgrace', 'slander', 'discourtesy', 'offense']],
  dishonour: [['discomfit', 'humiliate', 'mortify']],
  'sign up': [['register', 'enroll'], ['register', 'reserve', 'book', 'schedule', 'enroll'], ['enlist']],
  register: [['enroll', 'put down']],
  enroll: [['enlist', 'sign up', 'subscribe']],
  inscribe: [],
  score: [],
};
const ADJECTIVES: Record<string, string[][]> = {
  weak: [['feeble', 'frail', 'powerless', 'vincible', 'assailable', 'vulnerable']],
  assailable: [['exposed', 'vulnerable', 'pregnable', 'susceptible']],
};
const pageOf = (word: string): SynonymPage => ({
  senses: [...(VERBS[word] ?? []).map((words) => ({ type: 'verb' as const, words })), ...(ADJECTIVES[word] ?? []).map((words) => ({ type: 'adjective' as const, words }))],
});
const htmlOf = (word: string): string | null => {
  const [heading, senses] = VERBS[word] ? ['Verb', VERBS[word]] : ['Adjective', ADJECTIVES[word]];
  if (!senses) return null;
  const links = (words: string[]) => words.map((w) => `<a href="/wiki/x" title="${w}">${w}</a>`).join(', ');
  return `<div class="mw-heading mw-heading2"><h2 id="English">English</h2></div><div class="mw-heading mw-heading3"><h3 id="${heading}">${heading}</h3></div><ol>${senses
    .map((words) => `<li>A sense.\n<dl><dd><span class="nyms synonym">Synonyms: ${links(words)}</span></dd></dl></li>`)
    .join('')}</ol>`;
};

const fetched = vi.mocked(fetchPageHtml);
beforeEach(async () => {
  await flushWrites();
  await AsyncStorage.clear();
  resetSynonymPagesForTests();
  fetched.mockReset();
  fetched.mockImplementation(async (word) => htmlOf(word));
});
const asked = () => fetched.mock.calls.map(([word]) => word);

describe('synonyms of synonyms (LYR-568)', () => {
  it('goes on from the senses that point back to the meaning, until none does', () => {
    const { deeper } = synonymFamily(['humiliate'], pageOf('humiliate').senses[0], pageOf);
    expect(deeper).toEqual([['discredit', 'slur', 'disparage', 'insult', 'confound'], ['dishonour'], ['discomfit']]);
  });

  it("doesn't drift into another sense of a synonym", () => {
    const deeper = synonymFamily(['humiliate'], pageOf('humiliate').senses[0], pageOf).deeper.flat();
    for (const word of ['adulterate', 'debauch', 'abash', 'slander', 'affront']) expect(deeper).not.toContain(word);
    expect(synonymFamily(['weak'], pageOf('weak').senses[0], pageOf).deeper.flat()).toEqual([]);
  });

  it('says which pages to read next, nearest first, and gives the same however the pages came in', () => {
    const sense = pageOf('humiliate').senses[0];
    expect(synonymFamily(['humiliate'], sense, () => undefined).missing.map((m) => m.word)).toEqual(sense.words);
    const some = synonymFamily(['humiliate'], sense, (w) => (w === 'demean' ? pageOf(w) : undefined));
    expect(some.missing[some.missing.length - 1].step).toBe(2);
  });
});

describe('the pages are kept', () => {
  it('packs a page and back', () => {
    const page: SynonymPage = { senses: [{ type: 'verb', words: ['sign up', 'enroll'] }, { type: 'noun', words: [] }, { type: 'adjective', words: ['awful'], old: true }], base: 'carry' };
    expect(unpackPage(packPage(page))).toEqual(page);
    expect(unpackPage(packPage({ senses: [] }))).toEqual({ senses: [] });
    expect(SYNONYM_PAGE_KEYS.every(isSynonymPageKey)).toBe(true);
  });

  it('asks Wiktionary for each page once, over restarts too, pages without synonyms included', async () => {
    const meanings = [{ text: 'to humiliate', partOfSpeech: 'verb' }];
    await fetchSynonyms(meanings, 'French');
    const words = asked();
    expect(new Set(words).size).toBe(words.length);
    expect(words).toContain('dishonour');
    const before = peekSynonyms(meanings, 'French');
    expect(before.map((s) => s.text)).toContain('to discomfit');
    await flushWrites();
    resetSynonymPagesForTests();
    fetched.mockClear();
    await fetchSynonyms(meanings, 'French');
    expect(peekSynonyms(meanings, 'French')).toEqual(before);
    expect(asked()).toEqual([]);
  });

  it('asks again for one that failed, and shows the others', async () => {
    fetched.mockImplementation(async (word) => {
      if (word === 'demean') throw new Error('offline');
      return htmlOf(word);
    });
    await fetchSynonyms([{ text: 'humiliate', partOfSpeech: 'verb' }], 'French');
    expect(asked().filter((w) => w === 'demean')).toHaveLength(1);
    expect(peekSynonyms([{ text: 'humiliate', partOfSpeech: 'verb' }], 'French').map((s) => s.text)).toContain('to disparage');
    fetched.mockImplementation(async (word) => htmlOf(word));
    await fetchSynonyms([{ text: 'humiliate', partOfSpeech: 'verb' }], 'French');
    expect(asked().filter((w) => w === 'demean')).toHaveLength(2);
  });
});

describe('suggestions', () => {
  const definitions = [{ partOfSpeech: 'Verb', text: 'to humiliate' }, { partOfSpeech: 'Verb', text: 'to sign up' }];
  const texts = (found: Map<string, MeaningSynonyms>) => withSynonyms(definitions, found, 'humilier').map((d) => d.text);

  it('shows the direct synonyms first, then adds the deeper ones at the end', async () => {
    const shown: string[][] = [];
    await findSynonyms(definitions, (found) => shown.push(texts(found)));
    const last = shown[shown.length - 1];
    const direct = ['to humiliate', 'to debase', 'to demean', 'to disgrace', 'to mortify', 'to shame', 'to sign up', 'to register', 'to enroll'];
    expect(shown.some((s) => s.join() === direct.join())).toBe(true);
    expect(last.slice(0, direct.length)).toEqual(direct);
    expect(last).toContain('to discredit');
    // Nothing already shown moves while more come in
    for (let i = 1; i < shown.length; i++) if (shown[i - 1].length >= direct.length) expect(shown[i].slice(0, shown[i - 1].length)).toEqual(shown[i - 1]);
  });

  it('shows kept ones in one go', async () => {
    await findSynonyms(definitions, () => {});
    fetched.mockClear();
    const shown: string[][] = [];
    await findSynonyms(definitions, (found) => shown.push(texts(found)));
    expect(shown).toHaveLength(1);
    expect(asked()).toEqual([]);
  });

  it('stops when the word is left', async () => {
    let left = false;
    await findSynonyms(definitions, (found) => { if (found.get(synonymKey('humiliate', 'Verb'))) left = true; }, () => left);
    expect(asked()).not.toContain('dishonour');
  });
});

describe('what uses suggestions uses the synonyms', () => {
  const word = (name: string, definition: string) =>
    ({ id: name, word: name, language: 'French', contexts: [{ context: name, definition, partOfSpeech: 'verb' }], createdAt: 1, updatedAt: 1 }) as unknown as WordEntry;
  const inscrivons = word('inscrivons', 'inscribe');
  const sense = { answer: 'inscribe', partOfSpeech: 'verb' as const };
  const listed = [{ text: 'to inscribe', partOfSpeech: 'Verb' }, { text: 'to inscribe, sign up', partOfSpeech: 'Verb' }, { text: 'to score', partOfSpeech: 'Verb' }];

  it('takes "enroll" for inscrivons, by way of inscrire\'s "sign up"', async () => {
    const meanings = guessMeanings(inscrivons, sense, listed);
    expect(synonymGuess('enroll', meanings, 'French')).toBeUndefined();
    await fetchSynonyms(meanings, 'French');
    expect(synonymGuess('enroll', meanings, 'French')).toEqual({ of: { text: 'sign up', partOfSpeech: 'Verb' } });
    expect(synonymGuess('enrolling', meanings, 'French')).toBeTruthy();
    expect(synonymGuess('cook', meanings, 'French')).toBeUndefined();
    // As Wiktionary's meanings come for a verb form with a person
    const conjugated = guessMeanings(inscrivons, sense, [{ text: 'we inscribe', partOfSpeech: 'Verb' }, { text: 'we sign up', partOfSpeech: 'Verb' }]);
    expect(synonymGuess('enroll', conjugated, 'French')).toBeTruthy();
  });

  it('takes a deeper synonym of the meaning asked about, but not one of another sense', async () => {
    const meanings = guessMeanings(word('humilie', 'humiliate'), { answer: 'humiliate', partOfSpeech: 'verb' }, []);
    await fetchSynonyms(meanings, 'French');
    expect(synonymGuess('discredit', meanings, 'French')).toEqual({});
    expect(synonymGuess('adulterate', meanings, 'French')).toBeUndefined();
  });

  it('never offers one as a wrong option, in any quiz', async () => {
    const entry = word('humilie', 'humiliate');
    const words = [entry, word('a', 'discredit'), word('b', 'eat'), word('c', 'sleep'), word('d', 'run'), word('e', 'demean')];
    await fetchSynonyms([{ text: 'humiliate', partOfSpeech: 'verb' }], 'French');
    const { options } = buildMeaningQuiz({ entry, answer: 'humiliate', partOfSpeech: 'verb' }, words)!;
    expect(options).not.toContain('discredit');
    expect(options).not.toContain('demean');
  });

  it('prefers a direct synonym to a deeper one in a translation', async () => {
    const definitions = [{ partOfSpeech: 'verb', text: 'to humiliate' }, { partOfSpeech: 'verb', text: 'to eat' }];
    await fetchSynonyms(definitions, 'French');
    const synonyms = peekSynonyms(definitions, 'French');
    expect(pickDefinition(definitions, 'They discredit and shame us', synonyms)).toBe('shame');
    expect(pickDefinition(definitions, 'They discredit us', synonyms)).toBe('discredit');
  });

  it("tells a mixed song's language by a synonym when no meaning is in the translation", async () => {
    clearMeanings();
    noteMeanings('ma', 'Italian', ['humiliate']);
    noteMeanings('ma', 'French', ['cook']);
    expect(translationLanguageIndex('ma', ['Italian', 'French'], 'They shame us')).toBe(-1);
    await fetchSynonyms([{ text: 'humiliate' }], 'Italian');
    expect(translationLanguageIndex('ma', ['Italian', 'French'], 'They shame us')).toBe(0);
  });
});
