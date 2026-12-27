import { noteLookups, sameLookups, type LineLookupNotes, type WordLookups } from '../lineLookups';
import { textHasWord } from '../textHasWord';
import type { ParagraphPair } from './align';

/**
 * What a reader row draws of the page's moving parts (LYR-305): the reader keeps a row drawn as it was while
 * this and the page's look stay the same, so a tap or a search match draws again only the rows it touches
 */

type Selected = { word: string; line: number; occurrence: number } | null;


/** Whether a word may show in a row: the selected word is marked in every line that has it */
export function rowMayHave(row: ParagraphPair, paragraphs: string[][], word: string): boolean {
  return row.a.some((p) => (paragraphs[p] ?? []).some((sentence) => textHasWord(sentence, word)));
}

export function readRowSig(
  row: ParagraphPair,
  paragraphs: string[][],
  {
    selected,
    foundParagraph,
    loadingWords,
    hidden,
    saidLine,
    saidBeside,
  }: {
    selected: Selected;
    foundParagraph: number | null;
    loadingWords: ReadonlySet<string>;
    /** The word whose meaning is kept off the page while its card asks to guess it */
    hidden?: string | null;
    /** The sentence the voice is at (LYR-419), and the version's sentences that say it (refKey) */
    saidLine?: number | null;
    saidBeside?: ReadonlySet<string>;
  },
): string {
  const parts: string[] = [];
  if (selected) {
    if (row.a.includes(Math.floor(selected.line / 1000))) parts.push(`s${selected.line}:${selected.occurrence}:${selected.word}`);
    if (rowMayHave(row, paragraphs, selected.word)) parts.push(`w${selected.word}`);
  }
  if (hidden && rowMayHave(row, paragraphs, hidden)) parts.push(`h${hidden}`);
  if (foundParagraph !== null && row.a.includes(foundParagraph)) parts.push('f');
  if (typeof saidLine === 'number' && row.a.includes(Math.floor(saidLine / 1000))) parts.push(`v${saidLine}`);
  for (const key of saidBeside ?? []) if (row.b.includes(Number(key.slice(0, key.indexOf('.'))))) parts.push(`b${key}`);
  // A word being looked up shows a spinner on its line; the key starts with the line (useTapAutoSave tapKey)
  for (const key of loadingWords) {
    const line = Number(key.slice(0, key.indexOf(':')));
    if (row.a.includes(Math.floor(line / 1000))) parts.push(`l${key}`);
  }
  return parts.join('|');
}

/** A set's contents as a key, so the same contents count as no change */
export const setKey = (set: ReadonlySet<string>): string => [...set].sort().join(',');

/** A map's contents as a key (keys and values), so the same contents count as no change */
export const mapKey = (map: ReadonlyMap<string, unknown> | null | undefined): string =>
  map ? JSON.stringify([...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : '';

/** What a row looked up about its words as it was drawn, and a number that changes when it has to be drawn again */
export interface RowLookups {
  notes: LineLookupNotes;
  /** The lookups its answers were last checked with */
  checked: WordLookups;
  version: number;
}

/** The lookups to draw a row with, which write down each answer in `notes` for rowLookupsVersion */
export function noteRowLookups(rows: WeakMap<ParagraphPair, RowLookups>, row: ParagraphPair, lookups: WordLookups, notes: LineLookupNotes): WordLookups {
  rows.set(row, { notes, checked: lookups, version: rows.get(row)?.version ?? 0 });
  return noteLookups(lookups, notes);
}

/**
 * Changes when the saved, ignored or known words a drawn row asked about get other answers (LYR-330): saving or
 * setting a word drew every row of the page again before
 */
export function rowLookupsVersion(rows: WeakMap<ParagraphPair, RowLookups>, row: ParagraphPair, lookups: WordLookups): number {
  const drawn = rows.get(row);
  if (!drawn) return 0;
  if (drawn.checked !== lookups) {
    if (!sameLookups(lookups, drawn.notes)) drawn.version++;
    drawn.checked = lookups;
  }
  return drawn.version;
}

/** How many of the looked up words' batches a row has seen, and a number that changes when one had a word of its own */
export interface RowPreloads {
  seen: number;
  version: number;
}

/**
 * Changes when IPA or a meaning came in for an unsaved word in the row (useBookPreload's batches). Every few words
 * looked up drew every row of the page again before, for as long as the words of the page came in (LYR-515)
 */
export function rowPreloadsVersion(rows: WeakMap<ParagraphPair, RowPreloads>, row: ParagraphPair, paragraphs: string[][], batches: readonly string[][]): number {
  let kept = rows.get(row);
  if (!kept) rows.set(row, (kept = { seen: batches.length, version: 0 }));
  for (; kept.seen < batches.length; kept.seen++) {
    if (batches[kept.seen].some((word) => rowMayHave(row, paragraphs, word))) kept.version++;
  }
  return kept.version;
}
