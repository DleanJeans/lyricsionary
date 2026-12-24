import type { BookParagraphStyle, BookTextSpan } from '../../types';
import type { ElementLook } from './epubStyles';

/**
 * How a book's paragraphs look (LYR-358), kept beside their sentences and never in them, so words, saved
 * contexts, quizzes and reading places see the same text as before. Import turns each character's look into a
 * paragraph's style here; the reader draws it with utils/books/paragraphLook.
 */

export const TITLE_SIZE = 1.8;
const MIN_SIZE = 0.8;

/** A paragraph as import read it: runs of characters with the same look */
export interface ParagraphLook {
  runs: { from: number; to: number; look: ElementLook }[];
  /** A <br> ended it: the next paragraph is its next line */
  tight?: boolean;
}

/** Characters' looks as runs; none when the looks weren't read */
export function runsOf(looks: (ElementLook | undefined)[]): ParagraphLook {
  const runs: ParagraphLook['runs'] = [];
  looks.forEach((look, i) => {
    if (!look) return;
    const last = runs[runs.length - 1];
    if (last && last.look === look && last.to === i) last.to = i + 1;
    else runs.push({ from: i, to: i + 1, look });
  });
  return { runs };
}

/** What most of a list says, by weight */
function most<T>(items: { value: T; weight: number }[]): T | undefined {
  const sums = new Map<T, number>();
  for (const { value, weight } of items) sums.set(value, (sums.get(value) ?? 0) + weight);
  return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const roundSize = (size: number) => Math.round(size * 20) / 20;

const mainSize = ({ runs }: ParagraphLook) => most(runs.map((r) => ({ value: roundSize(r.look.size), weight: r.to - r.from }))) ?? 1;

type Style = Omit<BookParagraphStyle, 'paragraph'>;

/**
 * Each file's paragraphs as styles, undefined for plain text. Plain is what most of the book is: many books set
 * their body text to 1.1em or inset every paragraph, which says nothing about the ones that differ.
 */
export function paragraphStyles(files: { look: ParagraphLook; sentences: string[]; starts: number[] }[][]): (Style | undefined)[][] {
  const all = files.flat().filter((p) => p.look.runs.length > 0).map(({ look }) => ({ look, first: look.runs[0].look, weight: look.runs[look.runs.length - 1].to }));
  const plain = <T,>(value: (p: (typeof all)[number]) => T) => most(all.map((p) => ({ value: value(p), weight: p.weight })));
  const plainSize = plain((p) => mainSize(p.look)) ?? 1;
  const allInset = plain((p) => p.first.inset) === true;
  const allBoxed = plain((p) => !!p.first.box) === true;
  const allAlign = plain((p) => p.first.align);

  return files.map((paragraphs) => {
    let box: object | undefined;
    return paragraphs.map(({ look, sentences, starts }) => {
      const first = look.runs[0]?.look;
      const style: Style = {};
      const lastBox = box;
      box = allBoxed ? undefined : first?.box;
      if (first) {
        const size = Math.min(TITLE_SIZE, Math.max(MIN_SIZE, roundSize(mainSize(look) / plainSize)));
        if (Math.abs(size - 1) > 0.08) style.size = size;
        if (look.runs.every((r) => r.look.bold)) style.bold = true;
        if (first.align && first.align !== allAlign) style.align = first.align;
        if (box) style.box = box === lastBox ? 'more' : 'start';
        else if (first.inset && !allInset) style.inset = true;
        const spans = sentences.flatMap((sentence, s) => sentenceSpans(look, starts[s], sentence.length, !!style.bold).map((span) => ({ sentence: s, ...span })));
        if (spans.length) style.spans = spans;
      }
      if (look.tight) style.tight = true;
      return Object.keys(style).length ? style : undefined;
    });
  });
}

/** The italic, bold and small-capital runs of the sentence at `start` */
function sentenceSpans({ runs }: ParagraphLook, start: number, length: number, allBold: boolean): BookTextSpan[] {
  const spans: BookTextSpan[] = [];
  for (const { from, to, look } of runs) {
    const span: BookTextSpan = { from: Math.max(0, from - start), to: Math.min(length, to - start) };
    if (span.to <= span.from) continue;
    if (look.italic) span.italic = true;
    if (look.bold && !allBold) span.bold = true;
    if (look.caps) span.caps = true;
    if (!span.italic && !span.bold && !span.caps) continue;
    const last = spans[spans.length - 1];
    if (last && last.to === span.from && last.italic === span.italic && last.bold === span.bold && last.caps === span.caps) last.to = span.to;
    else spans.push(span);
  }
  return spans;
}
