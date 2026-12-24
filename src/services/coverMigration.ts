import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBooks } from '../store/useBooks';
import { rememberBookCover } from '../hooks/useBookCover';
import { loadBookCover, saveBookCover } from './bookCover';
import { shrinkCover } from './coverShrink';

/** Set once the covers on this device are all shrunk; only about this device */
export const COVERS_SHRUNK_KEY = '@lyricsionary_covers_shrunk';

/**
 * Shrinks the covers stored before they were saved 600 px wide (LYR-309). Only the pictures change: the books
 * list keeps its dates, so nothing counts as an edit. One that fails is tried again at the next start.
 */
export async function shrinkStoredCovers(): Promise<void> {
  if (await AsyncStorage.getItem(COVERS_SHRUNK_KEY)) return;
  await useBooks.getState().loadBooks();
  let failed = false;
  for (const { id, cover: recordCover } of useBooks.getState().books) {
    try {
      // An older book's cover, kept in its record
      if (recordCover) {
        const small = await shrinkCover(recordCover);
        if (small !== recordCover) useBooks.getState().patchBook(id, { cover: small });
      }
      const stored = await loadBookCover(id);
      if (!stored) continue;
      const small = await shrinkCover(stored);
      // Not if the cover was replaced or removed meanwhile
      if (small === stored || (await loadBookCover(id)) !== stored) continue;
      await saveBookCover(id, small);
      rememberBookCover(id, small);
    } catch (e) {
      console.warn('Shrinking a cover failed', e);
      failed = true;
    }
  }
  if (!failed) await AsyncStorage.setItem(COVERS_SHRUNK_KEY, '1');
}
