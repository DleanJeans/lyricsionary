import { vi } from 'vitest';
import { parseNativeVariants } from '../src/utils/nativeWiktionaryPage';

const PLURAL = '<h2 id="Français">Français</h2><h3 id="Forme_de_nom_commun">Forme de nom commun</h3>'
  + '<ol><li><i>Pluriel de</i> <a title="maître mot">maître mot</a>.</li></ol>';
const BASE = '<h2 id="Français">Français</h2><h3 id="Nom_commun">Nom commun</h3>'
  + '<h4 id="Variantes_orthographiques">Variantes orthographiques</h4>'
  + '<ul><li><a title="maître-mot">maître-mot</a></li><li><a title="maitre-mot">maitre-mot</a> (<a>1990</a>)</li></ul>'
  + '<h4 id="Traductions">Traductions</h4><ul><li><a>watchword</a></li></ul>';

// Wiktionary as these pages have it; `english` lists the titles English Wiktionary has a French word under
function stubWiktionary(english: string[]) {
  const json = (body: unknown, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body });
  const fetch = vi.fn(async (url: string) => {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === 'fr.wiktionary.org') {
      if (searchParams.get('action') === 'parse') {
        const page = searchParams.get('page');
        return json({ parse: { text: page === 'maîtres mots' ? PLURAL : BASE } });
      }
      return json({ query: { pages: [{ title: searchParams.get('titles') }] } });
    }
    if (pathname.startsWith('/api/rest_v1/')) return json({}, 404);
    const titles = searchParams.get('titles')!.split('|');
    return json({ query: { pages: titles.map((title) => (english.includes(title)
      ? { title, categories: [{ title: 'Category:French lemmas' }, { title: 'Category:French nouns' }] }
      : { title, missing: true })) } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

// Fresh modules, so what one test read from Wiktionary isn't remembered in the next
let fullFormsFor: typeof import('../src/utils/phraseEntry').fullFormsFor;
let readWiktionaryBaseForm: typeof import('../src/utils/wiktionary').readWiktionaryBaseForm;

beforeEach(async () => {
  vi.resetModules();
  ({ readWiktionaryBaseForm } = await import('../src/utils/wiktionary'));
  ({ fullFormsFor } = await import('../src/utils/phraseEntry'));
});
afterEach(() => vi.unstubAllGlobals());

describe('the entry of a French phrase without a page', () => {
  it('reads the other spellings a French page lists', () => {
    expect(parseNativeVariants(BASE, 'fr')).toEqual(['maître-mot', 'maitre-mot']);
  });

  it('takes the shortcut without opening French Wiktionary', async () => {
    const fetch = stubWiktionary(['maître-mot']);
    expect(await fullFormsFor('maîtres mots', 'French')).toEqual(['maître-mot']);
    expect(fetch.mock.calls.some(([url]) => url.includes('fr.wiktionary'))).toBe(false);
  });

  it('goes through French Wiktionary when the shortcut finds nothing', async () => {
    // A spelling the shortcut can't guess
    stubWiktionary(['maitre-mot']);
    expect(await fullFormsFor('maîtres mots', 'French')).toEqual(['maitre-mot']);
  });

  it('sets the entry as the base form', async () => {
    stubWiktionary(['maître-mot']);
    expect(await readWiktionaryBaseForm('maîtres mots', 'French')).toBe('maître-mot');
  });
});
