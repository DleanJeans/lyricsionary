import { findNativeWiktionaryPage, nativeWiktionaryCode } from '../src/utils/nativeWiktionary';
import { resetWiktionaryFetchForTests } from '../src/utils/wiktionaryFetch';

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const section = (id: string) => `<div class="mw-heading mw-heading2"><h2 id="${id}">${id}</h2></div><p>x</p>`;

// en: title -> the language sections of its page; fr: titles that have a page
function mockWiktionary(en: Record<string, string[]>, fr: string[]) {
  const fetch = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const title = (params.get('titles') ?? params.get('page'))!;
    if (params.get('action') === 'parse') return json({ parse: { text: (en[title] ?? []).map(section).join('') } });
    const exists = url.startsWith('https://en.') ? title in en : fr.includes(title);
    return json({ query: { pages: [exists ? { title } : { title, missing: true }] } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

beforeEach(() => resetWiktionaryFetchForTests());
afterEach(() => vi.unstubAllGlobals());

describe('the target language Wiktionary', () => {
  it('has a subdomain for other languages only', () => {
    expect(nativeWiktionaryCode('French')).toBe('fr');
    expect(nativeWiktionaryCode('de')).toBe('de');
    expect(nativeWiktionaryCode('English')).toBeNull();
    expect(nativeWiktionaryCode('Klingon')).toBeNull();
  });

  it('is used when English Wiktionary has no page', async () => {
    mockWiktionary({}, ['chelou']);
    expect(await findNativeWiktionaryPage('Chelou', 'French'))
      .toBe('https://fr.m.wiktionary.org/wiki/chelou?minervanightmode=1');
  });

  it('is used when the English page lacks the language', async () => {
    mockWiktionary({ nhaque: ['Portuguese'] }, ['nhaque']);
    expect(await findNativeWiktionaryPage('nhaque', 'French'))
      .toBe('https://fr.m.wiktionary.org/wiki/nhaque?minervanightmode=1');
  });

  it('is not used when English Wiktionary has the word, or neither does', async () => {
    mockWiktionary({ chat: ['English', 'French'] }, ['chat']);
    expect(await findNativeWiktionaryPage('chat', 'French')).toBeNull();
    expect(await findNativeWiktionaryPage('zzqx', 'French')).toBeNull();
  });
});
