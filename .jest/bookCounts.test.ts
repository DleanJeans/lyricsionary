const h = vi.hoisted(() => ({
  state: { books: [] as any[], loaded: true, loadBooks: async () => {} },
  disk: null as string | null,
  reads: 0,
}));

vi.mock('../src/store/useBooks', () => ({ useBooks: { getState: () => h.state, subscribe: () => () => {} } }));
vi.mock('../src/services/bookText', () => ({
  loadBookText: async () => {
    h.reads++;
    return { chapters: [{ title: 'I', paragraphs: [['Le chat dort.']] }] };
  },
  loadBookCounts: async () => h.disk,
  saveBookCounts: async (json: string) => void (h.disk = json),
}));

const book = (id: string) => ({ id, languages: ['French'], position: { chapter: 0, paragraph: 0 } });
const start = async () => {
  vi.resetModules();
  return import('../src/services/bookCounts');
};

describe('Saved book word list (LYR-313)', () => {
  it('counts once, then reads it from disk until a book is added', async () => {
    h.state.books = [book('a')];
    let counts = await start();
    await counts.ensureBookCounts();
    expect(h.reads).toBe(1);
    expect(counts.latestBookCounts()?.map((w) => w.word)).toContain('chat');

    // The app opened again, and the reading place moved
    counts = await start();
    h.state.books = [{ ...book('a'), position: { chapter: 1, paragraph: 2 } } as any];
    await counts.ensureBookCounts();
    expect(h.reads).toBe(1);
    expect(counts.latestBookCounts()?.map((w) => w.word)).toContain('chat');

    h.state.books = [book('a'), book('b')];
    await counts.ensureBookCounts();
    expect(h.reads).toBe(3);
  });
});
