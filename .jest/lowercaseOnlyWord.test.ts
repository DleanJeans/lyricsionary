import { isLowercaseOnlyOnWiktionary } from '../src/utils/wiktionary';
import { wiktionaryFetch } from '../src/utils/wiktionaryFetch';

vi.mock('../src/utils/wiktionaryFetch', () => ({ wiktionaryFetch: vi.fn() }));

const pages = new Set(['vas-y', 'Haus', 'Paris']);
vi.mocked(wiktionaryFetch).mockImplementation(async (url: string) => {
  const title = decodeURIComponent(url.split('titles=')[1]);
  return { ok: true, json: async () => ({ query: { pages: [{ missing: !pages.has(title) }] } }) } as Response;
});

describe('a capitalized word that only exists in lowercase on Wiktionary', () => {
  it('is told apart, so a tap saves it lowercase', async () => {
    expect(await isLowercaseOnlyOnWiktionary('Vas-y')).toBe(true);
  });

  it('keeps the capital of a word with its own page, or with no page at all', async () => {
    expect(await isLowercaseOnlyOnWiktionary('Haus')).toBe(false);
    expect(await isLowercaseOnlyOnWiktionary('Paris')).toBe(false);
    expect(await isLowercaseOnlyOnWiktionary('Xyzzy')).toBe(false);
    expect(await isLowercaseOnlyOnWiktionary('vas-y')).toBe(false);
  });
});
