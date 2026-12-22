import { useEffect, useState } from 'react';
import { loadBookCover } from '../services/bookCover';
import type { Book } from '../types';

const cache = new Map<string, string | null>();

/** Forgets a book's loaded cover, when the book is deleted */
/** Remembers a book's new cover, so it draws at once */
const listeners = new Map<string, Set<(uri: string) => void>>();

export const rememberBookCover = (bookId: string, uri: string) => {
  cache.set(bookId, uri);
  // A cover that came later (downloaded from Drive, LYR-219) draws on the cards already showing the book
  listeners.get(bookId)?.forEach((l) => l(uri));
};

export const forgetBookCover = (bookId: string) => void cache.delete(bookId);

/** A book's cover as an image uri: the one kept in an older book's record, else the stored file, once loaded */
export function useBookCover(book: Pick<Book, 'id' | 'cover' | 'hasCover' | 'coverAt'> | undefined): string | undefined {
  const id = book?.id;
  const [loaded, setLoaded] = useState<string | null | undefined>(id ? cache.get(id) : undefined);
  useEffect(() => {
    if (!id) return;
    let set = listeners.get(id);
    if (!set) listeners.set(id, (set = new Set()));
    set.add(setLoaded);
    return () => void set.delete(setLoaded);
  }, [id]);
  useEffect(() => {
    if (!id || !book?.hasCover || book.cover) return;
    if (cache.has(id)) return setLoaded(cache.get(id));
    let cancelled = false;
    loadBookCover(id)
      .catch(() => null)
      .then((uri) => {
        cache.set(id, uri);
        if (!cancelled) setLoaded(uri);
      });
    return () => {
      cancelled = true;
    };
  }, [id, book?.hasCover, book?.cover, book?.coverAt]);
  return book?.cover ?? loaded ?? undefined;
}
