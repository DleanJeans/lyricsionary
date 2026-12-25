import { getWiktionaryDefinitions, getWiktionaryPronunciation } from '../src/utils/wiktionary';
import { italianAccentedSpellings } from '../src/languages/italian';
import { unsavedMeaningAbove } from '../src/utils/meaningDisplay';

const section = (partOfSpeech: string, definition: string) => ({ it: [{ partOfSpeech, language: 'Italian', definitions: [{ definition }] }] });
const page = (language: string, ipa = '') =>
  `<div class="mw-heading mw-heading2"><h2 id="${language}">${language}</h2></div><p><span class="IPA">${ipa}</span></p>`;

const DEFINITIONS: Record<string, unknown> = {
  Gia: section('Proper noun', 'a diminutive of the female given names Gianna and Giada'),
  'già': section('Adverb', '<a href="/wiki/already">already</a>'),
};
const PAGES: Record<string, string> = { gia: page('Swahili'), 'già': page('Italian', '/ˈd͡ʒa/'), da: page('Italian'), 'dà': page('Italian', '/ˈda/') };

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const api = url.includes('api.php');
    const title = decodeURIComponent(api ? url.split('&page=')[1] : url.split('/definition/')[1]);
    if (api) {
      const text = PAGES[title];
      return { ok: true, status: 200, json: async () => (text ? { parse: { text } } : { error: { code: 'missingtitle' } }) };
    }
    const body = DEFINITIONS[title];
    return { ok: !!body, status: body ? 200 : 404, json: async () => body ?? {} };
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('Italian words written without their final accent', () => {
  it('means what the accented spelling does, not a name, so the translation matches', async () => {
    const definitions = await getWiktionaryDefinitions('gia', 'Italian');
    expect(definitions?.map((d) => d.text)).toEqual(['already']);
    expect(unsavedMeaningAbove(definitions!, "But you know it's already late")).toBe('already');
  });

  it('takes the accented spelling\'s IPA', async () => {
    expect((await getWiktionaryPronunciation('gia', 'Italian'))?.ipa).toEqual(['/ˈd͡ʒa/']);
  });

  it('keeps a word with its own Italian entry to that entry', async () => {
    expect((await getWiktionaryPronunciation('da', 'Italian'))?.ipa).toEqual([]);
  });

  it('never turns a lowercase word into the capitalized page', async () => {
    DEFINITIONS.Anna = section('Proper noun', 'Anne');
    expect(await getWiktionaryDefinitions('anna', 'Italian')).toEqual([]);
    expect((await getWiktionaryDefinitions('Gia', 'Italian'))?.[0].partOfSpeech).toBe('Proper noun');
  });

  it('only guesses accents for Italian words ending in a vowel', () => {
    expect(italianAccentedSpellings('Perche', 'it')).toEqual(['perchè', 'perché']);
    expect(italianAccentedSpellings('gia', 'French')).toEqual([]);
    expect(italianAccentedSpellings('con', 'Italian')).toEqual([]);
  });
});
