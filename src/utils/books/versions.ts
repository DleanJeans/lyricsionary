import type { Book } from '../../types';
import { currentLearnFrom, type LearnFrom, learnFromFirst } from '../learnFrom';
import { isWeb } from '../platformKeys';

/** Which version is beside a book is kept apart for the web and the phone app (LYR-300) */
export const APP_BESIDE_FIELDS = { beside: 'besideVersionId', last: 'lastBesideVersionId' } as const;
export const WEB_BESIDE_FIELDS = { beside: 'webBesideVersionId', last: 'webLastBesideVersionId' } as const;
const besideFields = () => (isWeb() ? WEB_BESIDE_FIELDS : APP_BESIDE_FIELDS);

/** The version picked to show beside a book on this platform */
export const besideIdOf = (book: Book): string | undefined => book[besideFields().beside];
/** The version shown last on this platform before the book was set to be read alone */
export const lastBesideIdOf = (book: Book): string | undefined => book[besideFields().last];

/** What to save on a book to show a version beside it here, and to remember the one shown last */
export function besideChanges(beside: string | undefined, last?: string): Partial<Book> {
  const fields = besideFields();
  return { [fields.beside]: beside, ...(last ? { [fields.last]: last } : {}) };
}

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
    if (b.id === id) return { ...b, versionGroup: undefined, besideVersionId: undefined, webBesideVersionId: undefined };
    if (b.versionGroup !== group) return b;
    const next = { ...b, versionGroup: left.length < 2 ? undefined : group };
    for (const { beside } of [APP_BESIDE_FIELDS, WEB_BESIDE_FIELDS]) {
      if (next[beside] === id || !next.versionGroup) next[beside] = undefined;
    }
    return next;
  });
}

/**
 * The version for a book when none was picked: one in the language the book's is learned from (Settings, LYR-499),
 * else the one opened most recently. `others` run most recently opened first.
 */
export function defaultVersion(book: Book | undefined, others: Book[], setting: LearnFrom = currentLearnFrom()): Book | undefined {
  const byLanguage = others.map((version) => ({ version, language: version.languages?.[0] }));
  return learnFromFirst(byLanguage, book?.languages?.[0], setting)[0]?.version;
}

/** The version the reader shows beside a book: the one picked last, else its defaultVersion */
export function besideVersion(books: Book[], id: string, setting?: LearnFrom): Book | undefined {
  const book = books.find((b) => b.id === id);
  if (!book || besideIdOf(book) === NO_VERSION) return undefined;
  const others = versionsOf(books, id);
  return others.find((b) => b.id === besideIdOf(book)) ?? defaultVersion(book, others, setting);
}

/**
 * The version a book's sentences are matched with for a word's translation: the one beside it, else, with the
 * book read alone, the one shown last (or its defaultVersion). Linked books match with Side by side off too.
 */
export function matchVersion(books: Book[], id: string, setting?: LearnFrom): Book | undefined {
  const shown = besideVersion(books, id, setting);
  if (shown) return shown;
  const book = books.find((b) => b.id === id);
  const last = book && lastBesideIdOf(book);
  const others = versionsOf(books, id);
  return others.find((b) => b.id === last) ?? defaultVersion(book, others, setting);
}

/** besideVersionId meaning "this book alone" */
export const NO_VERSION = 'none';

const recency = (b: Book) => b.lastOpenedAt ?? b.importedAt;

/**
 * The Books list (LYR-241): one entry per book, with a book's linked versions together in one entry, so they
 * share one card. Archived books are left out; each entry and the list run most recently opened first.
 */
export function libraryGroups(books: Book[]): Book[][] {
  const groups = new Map<string, Book[]>();
  for (const b of books) {
    if (b.archivedAt) continue;
    const key = b.versionGroup ? `g:${b.versionGroup}` : `b:${b.id}`;
    const list = groups.get(key);
    if (list) list.push(b);
    else groups.set(key, [b]);
  }
  return [...groups.values()]
    .map((g) => g.sort((a, b) => recency(b) - recency(a)))
    .sort((a, b) => recency(b[0]) - recency(a[0]));
}

/** The version a grid tile shows (LYR-535): the one picked by its flag, else the one read last, which leads the group */
export const shownVersion = (group: Book[], picked?: string): Book => group.find((b) => b.id === picked) ?? group[0];
