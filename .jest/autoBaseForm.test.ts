import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseBaseForm } from '../src/utils/wiktionary';
import { linkForms } from '../src/utils/wordForms';
import { autoSetBaseForm } from '../src/utils/autoBaseForm';
import { useStore } from '../src/store/useStore';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined), removeItem: vi.fn(async () => undefined), multiGet: vi.fn(async () => []), multiSet: vi.fn(async () => undefined) },
}));

const link = (lemma: string) => `<span class="form-of-definition-link"><i class="Latn mention" lang="de"><a href="/wiki/${lemma}#German" title="${lemma}">${lemma}</a></i></span>`;
const inflection = (lemma: string) =>
  `<span class="form-of-definition use-with-mention">inflection of ${link(lemma)}:</span><ol><li><span class="form-of-definition use-with-mention">third-person singular present</span></li></ol>`;
const page = (...definitions: string[]) => ({ de: [{ language: 'German', partOfSpeech: 'Verb', definitions: definitions.map((definition) => ({ definition })) }] });

const pages: Record<string, unknown> = {
  fragt: page(inflection('fragen')),
  fragen: page('to <a href="/wiki/ask">ask</a>'),
};
vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const found = url.includes('/definition/') ? pages[decodeURIComponent(url.split('/').pop()!)] : undefined;
  return { ok: !!found, status: found ? 200 : 404, json: async () => found, text: async () => '' };
}));
afterAll(() => vi.unstubAllGlobals());

describe('parseBaseForm', () => {
  it('takes the word of an "inflection of" page', () => {
    expect(parseBaseForm(page(inflection('fragen')), 'German')).toBe('fragen');
  });
  it('takes the word of "plural of" and "past participle of" lines', () => {
    expect(parseBaseForm(page(`<span class="form-of-definition use-with-mention">plural of ${link('Bein')}</span>`), 'German')).toBe('Bein');
    expect(parseBaseForm(page(`<span class="form-of-definition use-with-mention">past participle of ${link('warten')}</span>`), 'German')).toBe('warten');
  });
  // As the API gives prêtons: the listed forms come again as definitions of their own
  it('takes the word when the listed forms are repeated as definitions', () => {
    const form = (name: string) => `<span class="form-of-definition use-with-mention">${name}</span>`;
    const first = `<span class="form-of-definition use-with-mention">inflection of ${link('prêter')}:</span>\n<ol><li>${form('first-person plural present indicative')}</li>\n<li>${form('first-person plural imperative')}</li></ol>`;
    expect(parseBaseForm(page(first, form('first-person plural present indicative'), form('first-person plural imperative')), 'German')).toBe('prêter');
  });
  it('takes none when the page has a meaning of its own, two base forms or only another spelling', () => {
    expect(parseBaseForm(page('<a href="/wiki/white">white</a>', inflection('wissen')), 'German')).toBeUndefined();
    expect(parseBaseForm(page(inflection('wissen'), inflection('weißen')), 'German')).toBeUndefined();
    expect(parseBaseForm(page(`<span class="form-of-definition use-with-mention">alternative spelling of ${link('heiß')}</span>`), 'German')).toBeUndefined();
  });
});

describe('autoSetBaseForm', () => {
  const words = () => useStore.getState().words;
  const save = async (word: string) => {
    await useStore.getState().addOrUpdateWord(word, 'German');
    return words().find((w) => w.word === word)!;
  };
  beforeEach(() => useStore.setState({ words: [] }));

  it('saves the base word and links the form to it', async () => {
    const form = await save('fragt');
    expect(await autoSetBaseForm(form.id)).toBe(true);
    const base = words().find((w) => w.word === 'fragen')!;
    expect(base.contexts[0]?.definition).toBe('ask');
    expect(words().find((w) => w.id === form.id)!.baseId).toBe(base.id);
  });

  it('gives the base the meaning the form was saved with', async () => {
    await useStore.getState().addOrUpdateWord('fragt', 'German', '', [{ context: 'Er fragt.', definition: 'enquire' }]);
    await autoSetBaseForm(words().find((w) => w.word === 'fragt')!.id);
    expect(words().find((w) => w.word === 'fragen')!.contexts.map((c) => c.definition)).toEqual(['enquire']);
  });

  it("doesn't set a base form again after it was removed", async () => {
    const form = await save('fragt');
    await autoSetBaseForm(form.id);
    useStore.setState({ words: linkForms(words(), [form.id], undefined) });
    expect(await autoSetBaseForm(form.id)).toBe(false);
    expect(words().find((w) => w.id === form.id)!.baseId).toBeUndefined();
  });
});
