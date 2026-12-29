import type { ParagraphPair } from './align';

/**
 * Which rows of a chapter the reader draws (LYR-338): from the paragraph it opens at, a page at a time down and up.
 * Text lengths stand in for heights until a row is drawn; nothing is placed by them, they only say how many to draw.
 */

/** A paragraph shorter than a line still takes one, and the gap under it */
const LINE_CHARS = 60;

/** Each row's length in characters */
export function rowLengths(rows: ParagraphPair[], paragraphs: string[][]): number[] {
  return rows.map((row) => Math.max(LINE_CHARS, row.a.reduce((sum, p) => sum + (paragraphs[p] ?? []).reduce((n, s) => n + s.length + 1, 0), 0)));
}

/** About how many characters fill the page, on the generous side (words have room above for their meanings) */
export function pageChars(width: number, height: number, fontSize: number): number {
  return Math.max(300, Math.round((width * height) / (fontSize * fontSize * 1.1)));
}

/** The rows drawn, `first` to `last`, always without a gap */
export interface DrawnRows {
  first: number;
  last: number;
}

/** A page's worth of rows more below, or above */
export function moreRows({ first, last }: DrawnRows, lengths: number[], page: number, side: 'above' | 'below'): DrawnRows {
  let added = 0;
  if (side === 'below') while (last < lengths.length - 1 && added < page) added += lengths[++last];
  else while (first > 0 && added < page) added += lengths[--first];
  return { first, last };
}

/** The rows to open with: a page from the row asked for, and some before it when the rest of the chapter doesn't fill one */
export function openingRows(lengths: number[], row: number, page: number): DrawnRows {
  if (!lengths.length) return { first: 0, last: -1 };
  const at = Math.max(0, Math.min(lengths.length - 1, row));
  const drawn = moreRows({ first: at, last: at - 1 }, lengths, page, 'below');
  if (drawn.last < lengths.length - 1) return drawn;
  let filled = 0;
  for (let i = at; i < lengths.length; i++) filled += lengths[i];
  while (drawn.first > 0 && filled < page) filled += lengths[--drawn.first];
  return drawn;
}

/** The rows on the page: a tenth of the row shows, or all of it. `top` is where the first drawn row starts */
export function rowsOnPage(heights: (number | undefined)[], { first, last }: DrawnRows, top: number, offset: number, pageHeight: number): number[] {
  const out: number[] = [];
  let y = top;
  for (let i = first; i <= last; i++) {
    const height = heights[i] ?? 0;
    const shown = Math.min(y + height, offset + pageHeight) - Math.max(y, offset);
    if (height > 0 && shown > 0 && (shown >= height * 0.1 || shown >= height - 1)) out.push(i);
    y += height;
  }
  return out;
}

/** Pages from the screen: rows this near are drawn in full, and rows this far aren't; between, they stay as they are */
const NEAR_PAGES = 5;
const KEEP_PAGES = 7;
const FAR_PAGES = 9;

/**
 * The rows to keep drawn in full, the others being blanks of the same height. An end that reaches the last row drawn
 * is left open, so rows that join there are drawn. `kept` comes back as it was while it still does. `more`: that many
 * pages more each way.
 */
export function rowsToKeep(kept: DrawnRows, heights: (number | undefined)[], { first, last }: DrawnRows, top: number, offset: number, pageHeight: number, more = 0): DrawnRows {
  const within = (pages: number): DrawnRows => {
    let from = last;
    let to = first;
    let y = top;
    for (let i = first; i <= last; i++) {
      const height = heights[i] ?? 0;
      if (y + height >= offset - pages * pageHeight && i < from) from = i;
      if (y <= offset + (pages + 1) * pageHeight) to = i;
      y += height;
    }
    return { first: from <= first ? 0 : from, last: to >= last ? heights.length : to };
  };
  const near = within(NEAR_PAGES + more);
  const far = within(FAR_PAGES + more);
  if (kept.first <= near.first && kept.last >= Math.min(near.last, last) && kept.first >= far.first && Math.min(kept.last, last) <= far.last) return kept;
  return within(KEEP_PAGES + more);
}
