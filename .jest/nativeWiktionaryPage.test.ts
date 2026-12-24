import { getWiktionaryPronunciation } from '../src/utils/wiktionary';
import { lookupPageIpa } from '../src/utils/lookupPageIpa';
import { getNativeWiktionaryBaseForm, getNativeWiktionaryIpa } from '../src/utils/nativeWiktionary';
import { parseNativeBaseForm, parseNativeIpa } from '../src/utils/nativeWiktionaryPage';
import { resetWiktionaryFetchForTests } from '../src/utils/wiktionaryFetch';

const h = (level: number, id: string) => `<div class="mw-heading mw-heading${level}"><h${level} id="${id}">${id}</h${level}></div>`;

// Trimmed from real pages, 2026-12-24
const fr = h(2, 'Français') + h(3, 'Forme_de_verbe')
  + '<p><span class="API" title="Prononciation API">\\pʁɛ.tɔ̃\\</span></p>'
  + '<ol><li><i>Première personne du pluriel du présent de l’indicatif de</i> <a href="/wiki/pr%C3%AAter" title="prêter">prêter</a>.'
  + '<ul><li>Exemple <a title="nous">nous</a></li></ul></li></ol>';
const de = h(2, 'ging_(Deutsch)') + h(3, 'Konjugierte_Form')
  + '<dl><dd><a title="Hilfe:IPA">IPA</a>: [<span class="ipa" style="x">ɡɪŋ</span>]</dd></dl>'
  + '<table class="grundformverweis-konj"><tbody><tr><td><b>ging</b> ist eine flektierte Form von <b><a href="/wiki/gehen" title="gehen">gehen</a>.</b></td></tr></tbody></table>';
const es = h(2, 'Español') + h(3, 'Forma_verbal')
  + '<table><tr><td><a><b>pronunciación</b></a> (<a title="Alfabeto Fonético Internacional">AFI</a>)\n</td><td>[ˈteŋ.ɡo]</td></tr></table>'
  + '<dl><dd><span class="definicion-impropia"><a>Primera persona</a> del singular&nbsp;del <a>presente</a>&nbsp;de <a>indicativo</a>&nbsp;de&nbsp;</span><a href="/wiki/tener" title="tener">tener</a>.</dd></dl>'
  + h(2, 'Asturiano');
const italian = h(2, 'Italiano') + h(3, 'Sostantivo,_forma_flessa')
  + '<ul><li>plurale di <a href="/wiki/casa" title="casa">casa</a></li></ul><p><a>AFI</a>: <span class="IPA" style="x">/ˈkase/</span></p>';
const pt = h(1, 'Português') + h(2, 'Forma_verbal')
  + '<ul><li>primeira pessoa do plural do presente do modo indicativo do verbo <a href="/wiki/falar" title="falar">falar</a></li></ul>'
  + '<ul><li><a title="AFI">AFI</a>: /faˈlɐ.mus/</li></ul>';

describe('reading a language\'s own Wiktionary', () => {
  for (const [code, html, word, ipa, base] of [
    ['fr', fr, 'prêtons', '/pʁɛ.tɔ̃/', 'prêter'],
    ['de', de, 'ging', '/ɡɪŋ/', 'gehen'],
    ['es', es, 'tengo', '[ˈteŋ.ɡo]', 'tener'],
    ['it', italian, 'case', '/ˈkase/', 'casa'],
    ['pt', pt, 'falamos', '/faˈlɐ.mus/', 'falar'],
  ]) {
    it(`${code}: IPA and base form`, () => {
      expect(parseNativeIpa(html, code)).toBe(ipa);
      expect(parseNativeBaseForm(html, code, word)).toBe(base);
    });
  }

  it('skips the French inflection table, which gives the singular\'s IPA first', () => {
    const table = '<table class="wikitable flextable flextable-fr-mfsp"><tbody><tr><td><span class="API">\\ʃə.val\\</span></td></tr></tbody></table>';
    const html = h(2, 'Français') + table + '<p><b>chevaux</b> <span class="API">\\ʃə.vo\\</span></p>';
    expect(parseNativeIpa(html, 'fr')).toBe('/ʃə.vo/');
  });

  it('sets no base form for a word that is also one in its own right', () => {
    expect(parseNativeBaseForm(fr + h(3, 'Nom_commun'), 'fr', 'prêtons')).toBeUndefined();
  });

  it('takes IPA whenever the English entry has none, and the base form only with no English entry', async () => {
    resetWiktionaryFetchForTests();
    const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const params = new URL(url).searchParams;
      const native = url.startsWith('https://fr.');
      // English Wiktionary has a French entry with no IPA for "prêtons", and none at all for "chelou"
      if (params.get('action') === 'parse') return json({ parse: { text: native ? fr : h(2, 'French') + '<p>x</p>' } });
      const title = params.get('titles')!;
      return json({ query: { pages: [{ title, missing: !native && title === 'chelou' }] } });
    }));
    expect((await getWiktionaryPronunciation('prêtons', 'French'))).toMatchObject({ ipa: ['/pʁɛ.tɔ̃/'], native: true });
    expect(await getNativeWiktionaryBaseForm('prêtons', 'French')).toBeUndefined();
    expect(await getNativeWiktionaryBaseForm('chelou', 'French')).toBe('prêter');
    expect(await getNativeWiktionaryIpa('Zzz', 'Dutch')).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('offers it on the phone, where the English tab has none to read', () => {
    const api = { ipa: ['/a/'], audio: [], native: true };
    expect(lookupPageIpa({ scraped: [], pageShown: true, api, isWeb: false })).toEqual(['/a/']);
  });
});
