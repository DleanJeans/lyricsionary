import { gerundGloss, getWiktionaryDefinitions } from '../src/utils/wiktionary';
import { isSameEnglishWord, toGerund, toPast } from '../src/utils/definitionHighlight';
import { guessMatches } from '../src/utils/meaningGuess';

const wiktionaryFetch = vi.hoisted(() => vi.fn());
vi.mock('../src/utils/wiktionaryFetch', () => ({ wiktionaryFetch }));

const page = (partOfSpeech: string, ...definitions: string[]) => ({
  ok: true,
  status: 200,
  json: async () => ({ fr: [{ partOfSpeech, language: 'French', definitions: definitions.map((definition) => ({ definition })) }] }),
});
const link = (word: string) => `<a href="/wiki/${word}" title="${word}">${word}</a>`;

describe('a present participle (LYR-457)', () => {
  it('doubles the last letter of a longer verb stressed there', () => {
    expect(['control', 'permit', 'run', 'make', 'open', 'visit'].map(toGerund)).toEqual(['controlling', 'permitting', 'running', 'making', 'opening', 'visiting']);
    expect(toPast('control')).toEqual(['controlled']);
    expect(isSameEnglishWord('controlling', 'control')).toBe(true);
    expect(guessMatches('controlling', ['to control'])).toBe(true);
  });

  it('puts verb meanings in -ing', () => {
    expect(gerundGloss('check or examine')).toBe('checking or examining');
    expect(gerundGloss('to give up')).toBe('giving up');
    expect(gerundGloss('to run; to make')).toBe('running; making');
    expect(gerundGloss('can')).toBe('can');
  });

  it("suggests the verb's meanings in -ing", async () => {
    wiktionaryFetch.mockImplementation(async (url: string) =>
      decodeURIComponent(url).includes('contrôlant')
        ? page('Participle', `<span class="form-of-definition">present participle of <span class="form-of-definition-link">${link('contrôler')}</span></span>`)
        : page('Verb', `to ${link('check')} or ${link('examine')}`, `to ${link('control')}`));
    const found = await getWiktionaryDefinitions('contrôlant', 'French');
    expect(found?.map((d) => d.text)).toEqual(['checking or examining', 'controlling']);
  });
});
