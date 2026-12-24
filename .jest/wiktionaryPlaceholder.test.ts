import { parseBaseForm, parseDefinitions, isPlaceholderDefinition, getWiktionaryDefinitions, WIKTIONARY_SUGGESTIONS_VERSION } from '../src/utils/wiktionary';

const PLACEHOLDER =
  '<span class="maintenance-line">This term needs a translation to English. Please help out and <a href="/wiki/add">add</a> a <a href="/wiki/translation">translation</a>, then remove the text <code>{{rfdef}}</code>.</span>';

const french = (...definitions: string[]) => ({
  fr: [{ partOfSpeech: 'Noun', language: 'French', definitions: definitions.map((definition) => ({ definition })) }],
});

describe('Wiktionary placeholder meanings', () => {
  it('leaves the request for a translation out of the suggestions', () => {
    expect(parseDefinitions(french(PLACEHOLDER, '<a href="/wiki/test">test</a>'), 'French').map((d) => d.text)).toEqual(['test']);
    expect(parseDefinitions(french(PLACEHOLDER), 'French')).toEqual([]);
  });

  it('matches the request for a definition too', () => {
    expect(isPlaceholderDefinition('This term needs a definition. Please help out and add a definition, then remove the text {{rfdef}}.')).toBe(true);
    expect(isPlaceholderDefinition('to add one')).toBe(false);
  });

  it('does not count as a meaning of its own when finding the base form', () => {
    const form = '<span class="form-of-definition use-with-mention">plural of <span class="form-of-definition-link"><a href="/wiki/test" title="test">test</a></span></span>';
    expect(parseBaseForm(french(form, PLACEHOLDER), 'French')).toBe('test');
  });

  it('refreshes meanings cached before the fix', () => {
    expect(WIKTIONARY_SUGGESTIONS_VERSION).toBeGreaterThanOrEqual(7);
  });
});

describe('French words with meanings only in older French', () => {
  const section = (language: string, ...definitions: string[]) => [
    { partOfSpeech: 'Noun', language, definitions: definitions.map((definition) => ({ definition })) },
  ];
  const respond = (body: unknown) => {
    global.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => body })) as unknown as typeof fetch;
  };
  const texts = async (word: string) => (await getWiktionaryDefinitions(word, 'French'))?.map((d) => d.text);

  it('suggests Middle French and Old French meanings, without repeats', async () => {
    respond({
      fr: section('French', PLACEHOLDER),
      frm: section('Middle French', '<a href="/wiki/head">head</a>'),
      fro: section('Old French', '<a href="/wiki/head">head</a>', '<a href="/wiki/skull">skull</a>'),
    });
    expect(await texts('teste')).toEqual(['head', 'skull']);
  });

  it('keeps to French when French has a meaning', async () => {
    respond({ fr: section('French', '<a href="/wiki/test">test</a>'), fro: section('Old French', '<a href="/wiki/head">head</a>') });
    expect(await texts('tester')).toEqual(['test']);
  });
});
