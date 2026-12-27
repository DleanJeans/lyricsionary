import type { Book } from '../../types';
import type { ParagraphPair } from './align';
import { besideChanges, besideIdOf, defaultVersion, lastBesideIdOf, NO_VERSION, versionsOf } from './versions';

/**
 * Book side by side as a top/bottom split (LYR-229). Where the version beside used to sit between the book's
 * paragraphs (phones), the book takes the top
 * pane and the version its own pane below, under a bar with the version's mini-cover, chapter picker and search.
 * Wide screens keep the two columns, also with Word Details or Book settings on the right.
 */

/** How the reader lays out a book and the version beside it */
export type ReaderLayout = 'single' | 'columns' | 'split';

export function readerLayout(s: { paired: boolean; isWide: boolean }): ReaderLayout {
  if (!s.paired) return 'single';
  // Wide screens keep the two columns even with Word Details or Book settings on the right (LYR-240)
  return s.isWide ? 'columns' : 'split';
}

/** Whether the page text uses the wide cap: two columns, or the menus hidden on a wide screen (nothing else beside it) */
export function pageFillsWidth(s: { sideBySide: boolean; isWide: boolean; uiHidden: boolean }): boolean {
  return s.sideBySide || (s.isWide && s.uiHidden);
}

/**
 * The book read alone (side by side off, or no version to pair) sits in the middle of the page. The two columns
 * keep the left edge, where they line up with the panel that can take the version's side.
 */
export function pageCentred(sideBySide: boolean): boolean {
  return !sideBySide;
}

/** The top pane's share of the split, as dragged; the lower pane keeps at least a few lines */
export const SPLIT_RATIO_DEFAULT = 0.58;
export const SPLIT_RATIO_MIN = 0.3;
export const SPLIT_RATIO_MAX = 0.78;
export function clampSplitRatio(ratio: number): number {
  // Runs on the UI thread while the bar is dragged (the panes resize there, with no React render each frame)
  'worklet';
  return Number.isFinite(ratio) ? Math.max(SPLIT_RATIO_MIN, Math.min(SPLIT_RATIO_MAX, ratio)) : SPLIT_RATIO_DEFAULT;
}

/** The top pane's share for a drag that started at `from` and has moved `dy` points over a split `height` tall */
export function draggedSplitRatio(from: number, dy: number, height: number): number {
  'worklet';
  return clampSplitRatio(from + dy / Math.max(1, height));
}

/**
 * The version the quick switch shows beside a book read alone: the one shown last, else its
 * defaultVersion. Undefined when the book has no versions, or one is already beside it (the pill only shows when off).
 */
export function quickSwitchVersion(books: Book[], id: string): Book | undefined {
  const book = books.find((b) => b.id === id);
  if (!book || besideIdOf(book) !== NO_VERSION) return undefined;
  const others = versionsOf(books, id);
  return others.find((b) => b.id === lastBesideIdOf(book)) ?? defaultVersion(book, others);
}

/**
 * The quick switch pill (LYR-238): it stays while the version is beside the book (shown on, one tap back to the book
 * alone); with the book alone it brings the remembered version back
 */
export function quickToggle(books: Book[], id: string, beside: Book | undefined): { version: Book; on: boolean } | undefined {
  if (beside) return { version: beside, on: true };
  const version = quickSwitchVersion(books, id);
  return version ? { version, on: false } : undefined;
}

/** What a pick in the Versions sheet changes: going back to the book alone remembers the version that was shown, for the quick switch */
export function versionPickChanges(current: string | undefined, picked: string): Partial<Book> {
  if (picked === NO_VERSION && current && current !== NO_VERSION) return besideChanges(NO_VERSION, current);
  return besideChanges(picked);
}

/** The version's paragraphs that pair with the row the book's paragraph is in (the lower pane marks them and scrolls to the first) */
export function pairedBeside(rows: ParagraphPair[], paragraph: number): number[] {
  const at = rows.findIndex((row) => row.a.includes(paragraph));
  if (at < 0) return [];
  // A paragraph the version has no pair for: the nearest row before it that has one, so the lower pane stays near
  for (let r = at; r >= 0; r--) if (rows[r].b.length) return r === at ? rows[r].b : [rows[r].b[rows[r].b.length - 1]];
  return [];
}

/** The row a paragraph of the version is in, to bring the book to it (a search match in the lower pane) */
export function rowOfBeside(rows: ParagraphPair[], besideParagraph: number): number {
  const at = rows.findIndex((row) => row.b.includes(besideParagraph));
  if (at >= 0) return at;
  // Not paired: the last row before it that pairs with an earlier paragraph
  let best = 0;
  rows.forEach((row, r) => {
    if (row.b.length && Math.max(...row.b) < besideParagraph) best = r;
  });
  return best;
}

/** The book's paragraph for one of the version's, e.g. a heading picked from its list; the nearest before it when it has no pair */
export function bookParagraphFor(rows: ParagraphPair[], besideParagraph: number): number {
  for (let r = rowOfBeside(rows, besideParagraph); r >= 0; r--) if (rows[r]?.a.length) return rows[r].a[0];
  return 0;
}

/**
 * The book's chapter for a chapter picked from the version's list: the one paired with it, else the last book
 * chapter paired with an earlier chapter of the version (so a version-only chapter, like a foreword, lands near)
 */
export function bookChapterFor(chapterPairs: (number | null)[], versionChapter: number): number {
  const exact = chapterPairs.indexOf(versionChapter);
  if (exact >= 0) return exact;
  let best = -1;
  chapterPairs.forEach((v, c) => {
    if (v !== null && v < versionChapter) best = c;
  });
  if (best >= 0) return best;
  const first = chapterPairs.findIndex((v) => v !== null);
  return first >= 0 ? first : 0;
}

/**
 * What the split's bar shows: with the menus hidden for reading (Hide the menus), only the thin line and its grip
 * stay, to tell the panes apart and resize them; the mini-cover, chapter picker, search and its row go too
 */
export function splitBarParts(s: { uiHidden: boolean; searchOpen: boolean }): { buttons: boolean; search: boolean } {
  return { buttons: !s.uiHidden, search: !s.uiHidden && s.searchOpen };
}

/**
 * Whether Word Details or Book settings take the version's column in place (LYR-240) instead of a panel that
 * squeezes the page: only side by side in columns, and not while the whole-book search results replace the page
 */
export function panelReplacesVersion(s: { layout: ReaderLayout; panelOpen: boolean; bookResultsShown: boolean }): boolean {
  return s.layout === 'columns' && s.panelOpen && !s.bookResultsShown;
}

/** LYR-473: whether the right panel stays with nothing opened in it. Two columns already fill that side */
export function panelKept(s: { keep: boolean; isWide: boolean; layout: ReaderLayout }): boolean {
  return s.keep && s.isWide && s.layout !== 'columns';
}
