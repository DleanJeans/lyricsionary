import type { Book } from '../../types';

/**
 * Book versions (LYR-217): two or more books that are the same work, e.g. an original and its translations.
 * Books share a `versionGroup` id; any number can be in one group, and the reader opens one with another beside it.
 */

/** The other books in a book's version group, most recently opened first (archived ones left out) */
export function versionsOf(books: Book[], id: string): Book[] {
  const book = books.find((b) => b.id === id);
  if (!book?.versionGroup) return [];
  return books
    .filter((b) => b.id !== id && !b.archivedAt && b.versionGroup === book.versionGroup)
    .sort((a, b) => (b.lastOpenedAt ?? b.importedAt) - (a.lastOpenedAt ?? a.importedAt));
}

/**
 * Links two books as versions of each other. A book already in a group brings its whole group along, so linking
 * a third book to either of two linked ones puts all three together.
 */
export function linkBooks(books: Book[], aId: string, bId: string, newGroup: () => string): Book[] {
  const a = books.find((b) => b.id === aId);
  const b = books.find((x) => x.id === bId);
  if (!a || !b || aId === bId) return books;
  const group = a.versionGroup ?? b.versionGroup ?? newGroup();
  const joining = new Set([a.versionGroup, b.versionGroup].filter((g): g is string => !!g && g !== group));
  return books.map((x) =>
    x.id === aId || x.id === bId || (x.versionGroup && joining.has(x.versionGroup)) ? { ...x, versionGroup: group } : x,
  );
}

/**
 * Takes a book out of its version group. A group left with one book is gone too, and a book that was shown
 * beside it no longer is.
 */
export function unlinkBook(books: Book[], id: string): Book[] {
  const book = books.find((b) => b.id === id);
  if (!book?.versionGroup) return books;
  const group = book.versionGroup;
  const left = books.filter((b) => b.id !== id && b.versionGroup === group);
  return books.map((b) => {
    if (b.id === id) return { ...b, versionGroup: undefined, besideVersionId: undefined };
    if (b.versionGroup !== group) return b;
    const next = { ...b, versionGroup: left.length < 2 ? undefined : group };
    if (next.besideVersionId === id || !next.versionGroup) next.besideVersionId = undefined;
    return next;
  });
}

/** The version the reader shows beside a book: the one picked last, else the version opened most recently */
export function besideVersion(books: Book[], id: string): Book | undefined {
  const book = books.find((b) => b.id === id);
  if (!book || book.besideVersionId === NO_VERSION) return undefined;
  const others = versionsOf(books, id);
  return others.find((b) => b.id === book.besideVersionId) ?? others[0];
}

/** besideVersionId meaning "this book alone" */
export const NO_VERSION = 'none';
