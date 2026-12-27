import { flushWrites } from '../src/services/storageWrites';
import { useBooks } from '../src/store/useBooks';
import { useSnippets, SNIPPETS_KEY } from '../src/store/useSnippets';
import { snippetBookId } from '../src/utils/snippets/snippets';

// LYR-488: the snippets' store

const storage = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
    removeItem: async (key: string) => void storage.delete(key),
  },
}));
vi.mock('../src/services/bookText', () => ({ loadBookText: async () => null, saveBookText: async () => {}, deleteBookText: async () => {}, deleteBookFileRef: async () => {} }));
vi.mock('../src/services/bookCover', () => ({ saveBookCover: async () => '', deleteBookCover: async () => {} }));
vi.mock('../src/hooks/useBookCover', () => ({ forgetBookCover: () => {}, rememberBookCover: () => {} }));
vi.mock('../src/utils/openedLanguage', () => ({ followOpenedLanguage: () => {} }));

const draft = (text: string) => ({ text, language: 'German' });
const settled = () => flushWrites();

describe('snippets store', () => {
  it('adds a batch in its order, and deletes and puts back the same one', async () => {
    await useSnippets.getState().loadSnippets();
    const [first, second] = useSnippets.getState().addSnippets([draft('eins'), draft('zwei')]);
    expect(first.createdAt).toBeGreaterThan(second.createdAt);
    useSnippets.getState().removeSnippet(first.id);
    useSnippets.getState().removeSnippet(second.id);
    await settled();
    expect(storage.get(SNIPPETS_KEY)).toBe('[]');
    useSnippets.getState().restoreSnippet(first);
    expect(useSnippets.getState().snippets).toEqual([first]);
  });

  it('keeps the reader on a snippet through a book sync, and leaves it once it is deleted', async () => {
    const [s] = useSnippets.getState().addSnippets([draft('drei')]);
    useBooks.getState().showSnippet(snippetBookId(s.id));
    await useBooks.getState().applyRemoteBooks([]);
    expect(useBooks.getState().currentBookId).toBe(snippetBookId(s.id));
    await useSnippets.getState().applyRemote([{ id: s.id, snippet: null }]);
    expect(useBooks.getState().currentBookId).toBeNull();
  });
});
