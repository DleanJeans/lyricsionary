import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseBaseForm } from '../src/utils/wiktionary';
import { linkForms } from '../src/utils/wordForms';
import { autoSetBaseForm, baseFormFilled, findBaseForm } from '../src/utils/autoBaseForm';
import { useStore } from '../src/store/useStore';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined), removeItem: vi.fn(async () => undefined), multiGet: vi.fn(async () => []), multiSet: vi.fn(async () => undefined) },
}));

const link = (lemma: string) => `<span class="form-of-definition-link"><i class="Latn mention" lang="de"><a href="/wiki/${lemma}#German" title="${lemma}">${lemma}</a></i></span>`;
const inflection = (lemma: string) =>
  `<span class="form-of-definition use-with-mention">inflection of ${link(lemma)}:</span><ol><li><span class="form-of-definition use-with-mention">third-person singular present</span></li></ol>`;
const page = (...definitions: string[]) => ({ de: [{ language: 'German', partOfSpeech: 'Verb', definitions: definitions.map((definition) => ({ definition })) }] });

// An adjective form that's also a noun of its own, as fr éternelle
function eternelle() {
  return {
    fr: [
      { language: 'French', partOfSpeech: 'Adjective', definitions: [{ definition: `<span class="form-of-definition use-with-mention">feminine singular of ${link('éternel')}</span>` }] },
      { language: 'French', partOfSpeech: 'Noun', definitions: [{ definition: '<a href="/wiki/everlasting">everlasting flower</a>' }] },
    ],
  };
}

const pages: Record<string, unknown> = {
  fragt: page(inflection('fragen')),
  fragen: page('to <a href="/wiki/ask">ask</a>'),
  sagt: page(inflection('sagen')),
  sagen: page('to <a href="/wiki/say">say</a>'),
  lebt: page(inflection('leben')),
  geht: page(inflection('gehen')),
  steht: page(inflection('stehen')),
  leben: page('to <a href="/wiki/live">live</a>'),
  'éternelle': eternelle(),
  'éternel': page('<a href="/wiki/eternal">eternal</a>'),
};
// Holds up reading whole pages, where the IPA and recordings are
let pagesRead = Promise.resolve();
let readPages = () => {};
const holdPages = () => { pagesRead = new Promise((resolve) => { readPages = resolve; }); };
const ipaPage = '<div class="mw-heading mw-heading2"><h2 id="German">German</h2></div><span class="IPA">/ˈaːbn̩/</span>';
let offline = false;
vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  if (offline) throw new TypeError('Network request failed');
  if (url.includes('action=parse')) {
    await pagesRead;
    if (/page=(fragen|sagen|leben)$/.test(url)) return { ok: true, status: 200, json: async () => ({ parse: { text: ipaPage } }) };
  }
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

// LYR-559: what the "form of éternel · Set base" bar offered is set by itself
describe('the base form of a word tapped in Learn or Read', () => {
  const words = () => useStore.getState().words;
  const save = async (word: string, partOfSpeech?: 'adjective' | 'noun') => {
    await useStore.getState().addOrUpdateWord(word, 'French', '', partOfSpeech ? [{ context: '', definition: 'x', partOfSpeech }] : []);
    return words().find((w) => w.word === word)!;
  };
  beforeEach(() => useStore.setState({ words: [] }));

  it('reads only the senses of the type the word was saved as', () => {
    expect(parseBaseForm(eternelle(), 'French')).toBeUndefined();
    expect(parseBaseForm(eternelle(), 'French', 'adjective')).toBe('éternel');
    expect(parseBaseForm(eternelle(), 'French', 'noun')).toBeUndefined();
    expect(parseBaseForm(eternelle(), 'French', 'verb')).toBeUndefined();
  });

  it('is set when the base word is saved and the type fits', async () => {
    const base = await save('éternel', 'adjective');
    const form = await save('éternelle', 'adjective');
    expect(await autoSetBaseForm(form.id, { savedOnly: true })).toBe(true);
    expect(words().find((w) => w.id === form.id)!.baseId).toBe(base.id);
  });

  it('is left unset for the other type or an unknown one', async () => {
    await save('éternel', 'adjective');
    const form = await save('éternelle', 'noun');
    expect(await autoSetBaseForm(form.id, { savedOnly: true })).toBe(false);
    await useStore.getState().updateWordEntry(form.id, { contexts: [] });
    expect(await autoSetBaseForm(form.id, { savedOnly: true })).toBe(false);
  });

  it("doesn't save a base word that isn't saved", async () => {
    const form = await save('éternelle', 'adjective');
    expect(await autoSetBaseForm(form.id, { savedOnly: true })).toBe(false);
    expect(words()).toHaveLength(1);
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
    expect(words().find((w) => w.id === form.id)!.baseId).toBe(words().find((w) => w.word === 'fragen')!.id);
    await baseFormFilled(form.id);
    const base = words().find((w) => w.word === 'fragen')!;
    expect(base.contexts[0]?.definition).toBe('ask');
    expect(base.pronunciation).toBe('/ˈaːbn̩/');
  });

  // LYR-500: the base form only showed once the base word's own page had been read too, seconds later on a phone
  it('links the form without waiting for the meaning and IPA of the base word', async () => {
    holdPages();
    const form = await save('sagt');
    expect(await autoSetBaseForm(form.id)).toBe(true);
    expect(words().find((w) => w.id === form.id)!.baseId).toBe(words().find((w) => w.word === 'sagen')!.id);
    readPages();
    await baseFormFilled(form.id);
    expect(words().find((w) => w.word === 'sagen')!.pronunciation).toBe('/ˈaːbn̩/');
  });

  it("keeps the base word's own meaning when it was given one before Wiktionary answered", async () => {
    holdPages();
    const form = await save('lebt');
    await autoSetBaseForm(form.id);
    const base = words().find((w) => w.word === 'leben')!;
    await useStore.getState().updateWordEntry(base.id, { contexts: [{ context: '', definition: 'question' }] });
    readPages();
    await baseFormFilled(form.id);
    expect(words().find((w) => w.id === base.id)!.contexts.map((c) => c.definition)).toEqual(['question']);
  });

  it('gives the base the meaning the form was saved with', async () => {
    await useStore.getState().addOrUpdateWord('fragt', 'German', '', [{ context: 'Er fragt.', definition: 'enquire' }]);
    await autoSetBaseForm(words().find((w) => w.word === 'fragt')!.id);
    expect(words().find((w) => w.word === 'fragen')!.contexts.map((c) => c.definition)).toEqual(['enquire']);
  });

  it('asks again after a read that failed, while the base form is still wanted', async () => {
    vi.useFakeTimers();
    try {
      offline = true;
      const saving = save('geht');
      await vi.advanceTimersByTimeAsync(1_000);
      const form = await saving;
      const set = autoSetBaseForm(form.id);
      const unwanted = findBaseForm('steht', 'German', () => false);
      await vi.advanceTimersByTimeAsync(1_000);
      offline = false;
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await set).toBe(true);
      expect(await unwanted).toBeUndefined();
    } finally {
      offline = false;
      vi.useRealTimers();
    }
  });

  it("doesn't set a base form again after it was removed", async () => {
    const form = await save('fragt');
    await autoSetBaseForm(form.id);
    useStore.setState({ words: linkForms(words(), [form.id], undefined) });
    expect(await autoSetBaseForm(form.id)).toBe(false);
    expect(words().find((w) => w.id === form.id)!.baseId).toBeUndefined();
  });
});
