import { useBooks } from '../store/useBooks';
import { isReimporting, setReimportPart } from '../store/useReimports';
import { hashBytes, parseEpubInSlices, PARSER_VERSION } from '../utils/books/epub';
import { rebuildBook } from './rebuildBook';
import { readSavedBookFileQuietly } from './savedBookFile';

/**
 * Books whose text an older importer made are read again from their saved EPUB, by themselves (LYR-314), so a fix
 * like footnote numbers needs no Reimport. A book whose file would take a click to read is left for Reimport.
 */
export async function refreshOldBooks(): Promise<void> {
  await useBooks.getState().loadBooks();
  for (const { id } of useBooks.getState().books) {
    const book = useBooks.getState().books.find((b) => b.id === id);
    if (!book || book.notHere || (book.parser ?? 1) >= PARSER_VERSION || isReimporting(id)) continue;
    try {
      const data = await readSavedBookFileQuietly(book);
      // A file that changed since is for Reimport to take, not to swap in unasked
      if (!data || (book.fileHash && hashBytes(data) !== book.fileHash)) continue;
      setReimportPart(id, 0);
      const parsed = await parseEpubInSlices(data, (part) => setReimportPart(id, 0.85 * part));
      await rebuildBook(id, parsed, book.fileHash, (part) => setReimportPart(id, 0.9 + 0.1 * part));
    } catch (e) {
      console.warn('Reading a book again failed', e);
    } finally {
      setReimportPart(id, null);
    }
  }
}
