import { checkWiktionaryWords } from '../src/utils/wiktionary';
import { resetWiktionaryFetchForTests } from '../src/utils/wiktionaryFetch';

describe('vocabulary test word check (LYR-606)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetWiktionaryFetchForTests();
  });

  it('asks only for the categories that decide, in the language checked', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          query: {
            pages: [
              { title: 'maison', categories: [{ title: 'Category:French lemmas' }, { title: 'Category:French nouns' }] },
              { title: 'blorf', missing: true },
            ],
          },
        }),
      };
    }));
    const found = await checkWiktionaryWords(['maison', 'blorf'], 'French');
    expect(found?.get('maison')).toEqual({ page: true, word: true });
    expect(found?.get('blorf')).toEqual({ page: false, word: false });
    expect(urls).toHaveLength(1);
    const asked = new URL(urls[0]).searchParams.get('clcategories')!.split('|');
    expect(asked.length).toBeLessThanOrEqual(50);
    expect(new Set(asked).size).toBe(asked.length);
    for (const category of ['lemmas', 'non-lemma forms', 'nouns', 'verb forms', 'past participles']) {
      expect(asked).toContain(`Category:French ${category}`);
    }
  });
});
