/**
 * The Read screen's page margins (LYR-264): how Book settings' Page width and four margins turn into the page
 * list's styles. Left and Right are counted from the edge of the page area; the screen already holds the page in
 * by SCREEN_PADDING, so the list moves out (or in) by the difference, and 0 is against the edge.
 */

import { FRAME_PADDING_MAX } from '../framePadding';
import { SCREEN_PADDING } from '../sheetInset';

export type PageWidth = 'column' | 'full';

export const PAGE_WIDTHS: { value: PageWidth; label: string }[] = [
  { value: 'column', label: 'Centered column' },
  { value: 'full', label: 'Full width' },
];

export interface PageMarginSettings {
  pageWidth: PageWidth;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
}

/** The defaults are how the page looked before there were margins */
export const PAGE_MARGIN_DEFAULTS: PageMarginSettings = { pageWidth: 'column', marginTop: 0, marginBottom: 80, marginLeft: SCREEN_PADDING, marginRight: SCREEN_PADDING };

export type MarginKey = 'marginTop' | 'marginBottom' | 'marginLeft' | 'marginRight';

export const MARGIN_STEP = 4;
export const MARGIN_SLIDERS: { key: MarginKey; label: string }[] = [
  { key: 'marginTop', label: 'Top' },
  { key: 'marginBottom', label: 'Bottom' },
  { key: 'marginLeft', label: 'Left' },
  { key: 'marginRight', label: 'Right' },
];

/** The most a margin can be: a phone is too narrow for wide side margins */
export function marginMax(key: MarginKey, isWide: boolean): number {
  if (key === 'marginTop') return 120;
  if (key === 'marginBottom') return 240;
  return isWide ? 200 : 64;
}

export const clampMargin = (key: MarginKey, value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(marginMax(key, true), Math.round(value))) : PAGE_MARGIN_DEFAULTS[key];

export function pageMarginStyles(
  s: PageMarginSettings,
  page: {
    isWide: boolean;
    /** The column's cap when Page width is Centered column */
    columnWidth: number;
    /** Word Details or Book settings cover the right half of the two columns */
    panelOnRight: boolean;
    /** The system navigation bar's room, when the page reaches the bottom of the screen */
    bottomInset: number;
  },
) {
  const left = Math.min(s.marginLeft, marginMax('marginLeft', page.isWide));
  // With a panel over the right half, equal sides keep the book's column in the left half
  const right = page.panelOnRight ? left : Math.min(s.marginRight, marginMax('marginRight', page.isWide));
  const maxWidth: number | '100%' = s.pageWidth === 'full' ? '100%' : page.columnWidth;
  return {
    sides: { marginLeft: left - SCREEN_PADDING, marginRight: right - SCREEN_PADDING },
    content: { maxWidth, paddingTop: s.marginTop, paddingBottom: s.marginBottom + page.bottomInset },
  };
}

/** Room past the text for a selected word's frame (WordOutline), which reaches out of its word (LYR-463) */
export const FRAME_BLEED = FRAME_PADDING_MAX;

/**
 * The book's page: the same margins, with the list that much wider and padded back in. A list clips what it draws at
 * its own edge, which cut the frame of a word that starts or ends a line. The text stays where it was.
 */
export function framedPage({ sides, content }: ReturnType<typeof pageMarginStyles>) {
  return {
    sides: { marginLeft: sides.marginLeft - FRAME_BLEED, marginRight: sides.marginRight - FRAME_BLEED },
    content: {
      ...content,
      maxWidth: content.maxWidth === '100%' ? content.maxWidth : content.maxWidth + 2 * FRAME_BLEED,
      paddingHorizontal: FRAME_BLEED,
    },
  };
}

/**
 * How far a centered page column moves sideways when a panel takes `panel` off the page's right (LYR-459).
 * `room` is the width for the column without the panel. A full-width page keeps its left edge, so it doesn't move.
 */
export function columnShift(room: number, panel: number, columnWidth: number | '100%'): number {
  if (columnWidth === '100%') return 0;
  const left = (width: number) => Math.max(0, width - columnWidth) / 2;
  return left(room) - left(room - panel);
}
