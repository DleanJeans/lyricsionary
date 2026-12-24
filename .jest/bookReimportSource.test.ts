import { readFileSync } from 'node:fs';
import type { Book } from '../src/types';

const refs = new Map<string, string>();
const files = new Map<string, Uint8Array>();
vi.mock('../src/services/bookText', () => ({
  loadBookFileRef: async (id: string) => refs.get(id) ?? null,
  deleteBookFileRef: async (id: string) => void refs.delete(id),
  readBookFile: async (ref: string) => {
    const data = files.get(ref);
    if (!data) throw new Error('gone');
    return data;
  },
}));
const drive = vi.fn(async (_id: string): Promise<Uint8Array | null> => new Uint8Array([9]));
vi.mock('../src/services/driveBooks', () => ({ readDriveFolderFile: (id: string) => drive(id) }));

const { readSavedBookFile } = await import('../src/services/savedBookFile');

const book = (extra: Partial<Book> = {}) => ({ id: 'b', ...extra }) as Book;

describe('Reimport without picking the file again (LYR-359)', () => {
  beforeEach(() => {
    refs.clear();
    files.clear();
    drive.mockClear();
  });

  it('reads the saved file, before the Drive one', async () => {
    refs.set('b', 'content://momo');
    files.set('content://momo', new Uint8Array([1]));
    expect(await readSavedBookFile(book({ driveFileId: 'd' }))).toEqual(new Uint8Array([1]));
    expect(drive).not.toHaveBeenCalled();
  });

  it('forgets a saved file that is gone, so the picker opens', async () => {
    refs.set('b', 'content://momo');
    expect(await readSavedBookFile(book())).toBeNull();
    expect(refs.has('b')).toBe(false);
  });

  it('reads the Drive file of a book from the import folder', async () => {
    expect(await readSavedBookFile(book({ driveFileId: 'd' }))).toEqual(new Uint8Array([9]));
    expect(drive).toHaveBeenCalledWith('d');
  });

  it('does not go back to a Drive file that another file replaced', async () => {
    expect(await readSavedBookFile(book({ driveFileId: 'd', driveFileReplaced: true }))).toBeNull();
    expect(drive).not.toHaveBeenCalled();
  });

  it('is what Reimport tries first, keeping the picked file for next time', () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    expect(screen).toContain('saved ? { data: saved, ref: undefined } : await pickBookFile()');
    expect(screen).toContain('anotherFile ? null : await readSavedBookFile(book)');
    expect(screen).toContain('label="Reimport from another file…"');
    expect(screen.match(/saveBookFileRef\(book\.id/g)).toHaveLength(2);
  });
});
