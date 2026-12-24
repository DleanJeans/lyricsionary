import { wiktionaryFlagJS } from '../src/utils/wiktionaryPageJS';
import { findNativeWiktionaryPage, getNativeWiktionaryUrl, nativeWiktionaryCode, showsNativeWiktionary, wiktionaryFlag, wiktionaryPageOf } from '../src/utils/nativeWiktionary';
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

describe('the flag button', () => {
  it('shows the language flag, then the British one to go back', () => {
    expect(wiktionaryFlag('French', false)).toBe('🇫🇷');
    expect(wiktionaryFlag('French', true)).toBe('🇬🇧');
    expect(wiktionaryFlag('English', false)).toBeNull();
  });

  it('opens the page even when the other Wiktionary lacks it', async () => {
    mockWiktionary({}, ['chat']);
    expect(await getNativeWiktionaryUrl('Chat', 'French')).toBe('https://fr.m.wiktionary.org/wiki/chat?minervanightmode=1');
    expect(await getNativeWiktionaryUrl('zzqx', 'French')).toBe('https://fr.m.wiktionary.org/wiki/zzqx?minervanightmode=1');
  });

  it('goes before the page\'s languages button and asks the app to switch', () => {
    const inserted: any[] = [];
    let click: (e: unknown) => void = () => {};
    const button: any = { style: {}, setAttribute: () => {}, addEventListener: (_: string, fn: any) => { click = fn; } };
    const languages = { parentNode: { insertBefore: (node: unknown, before: unknown) => inserted.push([node, before]) } };
    const posted: string[] = [];
    new Function('location', 'document', 'window', wiktionaryFlagJS('🇫🇷'))(
      { hostname: 'en.m.wiktionary.org' },
      { getElementById: () => null, createElement: () => button, querySelector: () => languages },
      { ReactNativeWebView: { postMessage: (m: string) => posted.push(m) } },
    );
    expect(inserted).toEqual([[button, languages]]);
    expect(button.textContent).toBe('🇫🇷');
    click({ preventDefault: () => {}, stopPropagation: () => {} });
    expect(posted).toEqual(['{"type":"toggleWiktionary"}']);
  });
});

describe('the entry on screen, after following links', () => {
  it('is read from the address', () => {
    expect(wiktionaryPageOf('https://en.m.wiktionary.org/wiki/chien#French')).toEqual({ code: 'en', title: 'chien' });
    expect(wiktionaryPageOf('https://fr.m.wiktionary.org/wiki/pomme_de_terre?minervanightmode=1'))
      .toEqual({ code: 'fr', title: 'pomme de terre' });
    expect(wiktionaryPageOf('https://fr.wiktionary.org/w/index.php?title=%C3%A9t%C3%A9&oldid=1')).toEqual({ code: 'fr', title: 'été' });
    expect(wiktionaryPageOf('https://en.wiktionary.org/wiki/a/languages_A_to_L')).toEqual({ code: 'en', title: 'a' });
    expect(wiktionaryPageOf('https://www.google.com/search?q=chien')).toBeNull();
  });

  it('decides which Wiktionary the flag switches to', () => {
    expect(showsNativeWiktionary('https://fr.m.wiktionary.org/wiki/chien', 'French')).toBe(true);
    expect(showsNativeWiktionary('https://en.m.wiktionary.org/wiki/chien', 'French')).toBe(false);
    expect(showsNativeWiktionary('https://www.google.com/', 'French')).toBeUndefined();
  });
});
