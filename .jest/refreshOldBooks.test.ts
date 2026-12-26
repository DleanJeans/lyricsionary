import { beforeEach, describe, expect, it, vi } from 'vitest';

// Books an older importer read are read again from their saved file, without a Reimport (LYR-314)
const { books, rebuild, read } = vi.hoisted(() => ({ books: [] as any[], rebuild: vi.fn(), read: vi.fn() }));
vi.mock('../src/store/useBooks', () => ({ useBooks: { getState: () => ({ books, loadBooks: async () => {} }) } }));
vi.mock('../src/store/useReimports', () => ({ isReimporting: () => false, setReimportPart: vi.fn() }));
vi.mock('../src/services/rebuildBook', () => ({ rebuildBook: rebuild }));
vi.mock('../src/services/savedBookFile', () => ({ readSavedBookFileQuietly: read }));
vi.mock('../src/utils/books/epub', () => ({ PARSER_VERSION: 2, hashBytes: (d: Uint8Array) => `h${d[0]}`, parseEpubInSlices: async () => ({ chapters: [] }) }));

import { refreshOldBooks } from '../src/services/refreshOldBooks';

describe('refreshOldBooks', () => {
  beforeEach(() => {
    books.length = 0;
    rebuild.mockReset();
    read.mockReset().mockResolvedValue(new Uint8Array([1]));
  });

  it('rebuilds only old books whose own file can be read', async () => {
    books.push({ id: 'old', fileHash: 'h1' }, { id: 'new', parser: 2 }, { id: 'away', notHere: true }, { id: 'changed', fileHash: 'h9' });
    await refreshOldBooks();
    expect(rebuild.mock.calls.map((c) => c[0])).toEqual(['old']);
  });

  it('leaves a book whose file would take a click', async () => {
    books.push({ id: 'old' });
    read.mockResolvedValue(null);
    await refreshOldBooks();
    expect(rebuild).not.toHaveBeenCalled();
  });
});
