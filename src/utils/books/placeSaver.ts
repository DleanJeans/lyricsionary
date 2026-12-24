import type { BookPlace } from '../../types';

/** How long the page has to stay still before its place is saved (LYR-303) */
export const PLACE_SAVE_DELAY_MS = 1500;

/**
 * The reader's place, saved once the scrolling stops (LYR-303). Saving it changes the books list, which draws
 * again everything that reads it (the reader, Word Details, Books), writes the list and starts a cloud sync, so
 * saving on each scroll step made scrolling slow. Places noted meanwhile are kept per book, the last one wins;
 * flush saves them now, e.g. when the reader is left or the app goes to the background.
 */
export function createPlaceSaver(save: (bookId: string, place: BookPlace) => void, delay = PLACE_SAVE_DELAY_MS) {
  const waiting = new Map<string, BookPlace>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const places = [...waiting];
    waiting.clear();
    for (const [bookId, place] of places) save(bookId, place);
  };
  return {
    note(bookId: string, place: BookPlace) {
      waiting.set(bookId, { chapter: place.chapter, paragraph: place.paragraph });
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    /** Drops a waiting place of a book, e.g. when another place is saved for it at once */
    forget(bookId: string) {
      waiting.delete(bookId);
      if (!waiting.size && timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
