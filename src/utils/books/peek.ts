import type { BookPlace } from '../../types';

/**
 * A look at a sentence from a saved context (Word Details' card header): the reader opens there and keeps the
 * reading place, chapter places and current book as they were. It lives in the Read route's params, so opening the
 * reader any other way (its tab, Books, the mode switch) ends it.
 */
export interface PeekParams {
  bookId: string;
  at: BookPlace;
  openKey: number;
  peek: true;
  /** Where the look started, which Back returns to; none when it started on the reader itself */
  from?: { name: string; params?: object };
}

type TabState = { index: number; routes: { name: string; params?: any }[] };

export function peekParams(bookId: string, at: BookPlace, tabs: TabState | undefined, openKey: number): PeekParams {
  const current = tabs?.routes[tabs.index];
  // A second look, from the reader's own Word Details, still goes back to where the first one started
  const from = current?.name === 'Read' ? (current.params?.peek ? current.params.from : undefined) : current && { name: current.name, params: current.params };
  return { bookId, at, openKey, peek: true, from };
}

/**
 * Whether Word Details, closing back to `bookId`'s reader, goes back into the look at it: it was opened during the
 * look, and isn't the page the look started from (that one goes back to the reading place)
 */
export function closesIntoPeek(tabs: TabState | undefined, bookId: string, lookupParams: object | undefined): boolean {
  const reading = tabs?.routes.find((r) => r.name === 'Read')?.params;
  return !!reading?.peek && reading.bookId === bookId && reading.from?.params !== lookupParams;
}

/** How far down its paragraph a sentence starts, 0 to 1, by the text before it: close enough to bring it into view */
export function sentenceShare(sentences: string[], sentence: number): number {
  const total = sentences.reduce((sum, s) => sum + s.length, 0);
  return total ? sentences.slice(0, sentence).reduce((sum, s) => sum + s.length, 0) / total : 0;
}
