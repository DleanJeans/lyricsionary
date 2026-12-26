import type { TextStyle, ViewStyle } from 'react-native';
import type { BookChapter, BookParagraphStyle, BookTextSpan } from '../../types';
import { bookFontStyle } from './bookFonts';

/** How the reader draws a paragraph's style from its book (LYR-358): sizes, the box around a quote and the space around it */

export type ParagraphStyles = ReadonlyMap<number, BookParagraphStyle>;

/** A chapter's styles by paragraph */
export const stylesByParagraph = (chapter: Pick<BookChapter, 'styles'> | undefined): ParagraphStyles => new Map((chapter?.styles ?? []).map((s) => [s.paragraph, s]));

const BIG = 1.15;
const TITLE = 1.45;
/** Big text needs less room between its lines */
const BIG_LINE_RATIO = 1.35;
const BOX_PADDING = 14;

export const styledFontSize = (style: BookParagraphStyle | undefined, fontSize: number) => Math.round(fontSize * (style?.size ?? 1));
export const styledLineRatio = (style: BookParagraphStyle | undefined, ratio: number) => ((style?.size ?? 1) > BIG ? Math.min(ratio, BIG_LINE_RATIO) : ratio);
/** Titles and text set to a side keep their own lines when the page is justified */
export const canJustifyStyled = (style: BookParagraphStyle | undefined) => !style?.align && (style?.size ?? 1) <= BIG && !style?.tight;

const isHeading = (style: BookParagraphStyle | undefined) => !!style && !style.box && ((style.size ?? 1) > BIG || (!!style.bold && !style.align));

/** The space under a paragraph, where `gap` is the one between two plain paragraphs */
export function gapAfter(styles: ParagraphStyles, p: number, gap: number): number {
  const style = styles.get(p);
  const next = styles.get(p + 1);
  if (style?.tight) return 0;
  // An author under a quote, and the lines of one
  if (next?.align === 'right') return style?.align === 'right' ? gap * 0.1 : gap * 0.25;
  if ((style?.size ?? 1) >= TITLE) return (next?.size ?? 1) >= TITLE ? gap * 0.5 : gap * 1.8;
  return gap;
}

/** Extra space above a paragraph: a heading belongs to what follows it, and a box stands a little apart */
export function gapBefore(styles: ParagraphStyles, p: number, gap: number): number {
  if (p === 0) return 0;
  const style = styles.get(p);
  if (style?.box === 'start') return gap * 0.4;
  return isHeading(style) && !isHeading(styles.get(p - 1)) ? gap * 0.7 : 0;
}

const boxGoesOn = (styles: ParagraphStyles, p: number) => !!styles.get(p)?.box && styles.get(p + 1)?.box === 'more';

/**
 * The view around the paragraphs of one row of the page. A box over several rows is drawn a row at a time: each has
 * its sides, the first its top and the last its bottom, and the space between them is inside the box. The page gives
 * the lines their color.
 */
export function paragraphFrame(styles: ParagraphStyles, paragraphs: number[], gap: number, fontSize: number): ViewStyle {
  if (paragraphs.length === 0) return {};
  const first = paragraphs[0];
  const last = paragraphs[paragraphs.length - 1];
  const after = gapAfter(styles, last, gap);
  const frame: ViewStyle = { marginTop: gapBefore(styles, first, gap), marginBottom: after };
  const style = styles.get(first);
  if (style?.box && styles.get(last)?.box) {
    const starts = style.box === 'start' || first === 0;
    const goesOn = boxGoesOn(styles, last);
    Object.assign(frame, {
      borderLeftWidth: 1,
      borderRightWidth: 1,
      paddingHorizontal: BOX_PADDING,
      ...(starts ? { borderTopWidth: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4, paddingTop: BOX_PADDING } : {}),
      ...(goesOn
        // Side by side, the row is as tall as its longer side: the box's sides reach the next row
        ? { marginBottom: 0, paddingBottom: after, flexGrow: 1 }
        : { borderBottomWidth: 1, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, paddingBottom: BOX_PADDING, marginBottom: after * 1.4 }),
    } satisfies ViewStyle);
  } else if (style?.inset) frame.paddingLeft = fontSize * 1.2;
  return frame;
}

/** A row of words set to the middle or the right */
export const wordsAlign = (style: BookParagraphStyle | undefined): ViewStyle | null =>
  style?.align === 'center' ? { justifyContent: 'center' } : style?.align === 'right' ? { justifyContent: 'flex-end' } : null;

/** The font of a piece of text. Italics are a font of their own, since a phone doesn't slant one that has none */
export function spanFont(span: Pick<BookTextSpan, 'italic' | 'bold' | 'caps'> | undefined, bold = false, family?: string): TextStyle | undefined {
  const heavy = bold || !!span?.bold;
  // An added font (LYR-482) draws every word, not only the ones the book sets apart
  if (family) return { ...bookFontStyle(family, { bold: heavy, italic: !!span?.italic }), ...(span?.caps ? { fontVariant: ['small-caps' as const] } : {}) };
  if (!heavy && !span?.italic && !span?.caps) return undefined;
  return {
    ...(heavy ? { fontFamily: 'GoogleSans-Bold', ...(span?.italic ? { fontStyle: 'italic' as const } : {}) } : span?.italic ? { fontFamily: 'GoogleSans-Italic' } : {}),
    ...(span?.caps ? { fontVariant: ['small-caps' as const] } : {}),
  };
}

/** The look of a word from `from` to `to` in its sentence: that of most of its characters */
export function spanOver<S extends BookTextSpan>(spans: S[] | undefined, from: number, to: number): S | undefined {
  return spans?.find((s) => Math.min(to, s.to) - Math.max(from, s.from) > (to - from) / 2);
}

/** Pieces of a sentence cut where its look changes, each with the span it's in */
export function splitBySpans<P extends { text: string }>(pieces: P[], spans: BookTextSpan[] | undefined): (P & { span?: BookTextSpan })[] {
  if (!spans?.length) return pieces;
  const out: (P & { span?: BookTextSpan })[] = [];
  let start = 0;
  for (const piece of pieces) {
    const end = start + piece.text.length;
    const cuts = [...new Set([start, end, ...spans.flatMap((s) => [s.from, s.to]).filter((at) => at > start && at < end)])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      out.push({ ...piece, text: piece.text.slice(cuts[i] - start, cuts[i + 1] - start), span: spans.find((s) => s.from <= cuts[i] && s.to >= cuts[i + 1]) });
    }
    start = end;
  }
  return out;
}
