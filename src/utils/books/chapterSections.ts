import type { BookChapter, BookParagraphStyle, BookText } from '../../types';

/**
 * The Chapters dialog's list (LYR-415): the book's chapters, and under each one the headings inside it. Headings
 * are read from how the book prints its paragraphs (LYR-358), which is saved with its text, so a book imported
 * before this shows them without a reimport.
 */

/** A heading inside a chapter, and the paragraph it is */
export interface ChapterSection {
  title: string;
  paragraph: number;
  /** How many of the chapter's headings it's under: 0 for one right under the chapter */
  depth: number;
}

/** A row of the list: a chapter, or with `paragraph` a heading inside it */
export interface ChapterEntry {
  key: string;
  title: string;
  chapter: number;
  paragraph?: number;
  depth: number;
  /** The keys of the rows it's under, outermost first */
  parents: string[];
  /** Whether chapters, or only headings, are under it */
  holds?: 'chapters' | 'sections';
}

/** Text this much bigger than the book's is a heading (an h3 is 1.15), not a slightly larger note */
const HEADING_SIZE = 1.15;
const MAX_TITLE = 140;
/** A bold paragraph of plain size is a heading only when it's short and doesn't read as a sentence */
const MAX_BOLD_TITLE = 90;
const SENTENCE_END = /[.,;:…»”"]$/;

type Heading = { title: string; paragraph: number; last: number; size: number; plainSize: boolean };

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Whether one text's words come in a row in the other's */
function sameTitle(a: string, b: string): boolean {
  const x = ` ${wordsOf(a).join(' ')} `;
  const y = ` ${wordsOf(b).join(' ')} `;
  return x.trim() !== '' && y.trim() !== '' && (x.includes(y) || y.includes(x));
}

const isBig = (style: BookParagraphStyle) => (style.size ?? 1) >= HEADING_SIZE;

function mayBeHeading(style: BookParagraphStyle | undefined): style is BookParagraphStyle {
  if (!style || style.box || style.align === 'right') return false;
  return isBig(style) || (!!style.bold && !style.inset);
}

function headingsOf({ paragraphs, styles = [] }: BookChapter): Heading[] {
  const byParagraph = new Map(styles.map((s) => [s.paragraph, s]));
  const found: Heading[] = [];
  for (let p = 0; p < paragraphs.length; p++) {
    const style = byParagraph.get(p);
    if (!mayBeHeading(style)) continue;
    // A heading over several lines (<br>) is one
    let last = p;
    while (byParagraph.get(last)?.tight && last + 1 < paragraphs.length && mayBeHeading(byParagraph.get(last + 1))) last++;
    const title = paragraphs.slice(p, last + 1).flat().join(' ').trim();
    const plainSize = !isBig(style);
    const fits = plainSize ? title.length <= MAX_BOLD_TITLE && !SENTENCE_END.test(title) : title.length <= MAX_TITLE;
    if (fits && wordsOf(title).length) found.push({ title, paragraph: p, last, size: (style.size ?? 1) + (style.bold ? 0.01 : 0), plainSize });
    p = last;
  }
  // Bold lines one after the other are a list or a table, not headings
  const listed = (a: Heading | undefined, b: Heading | undefined) => !!a?.plainSize && a.size === b?.size && a.last + 1 === b.paragraph;
  return found.filter((h, i) => !listed(found[i - 1], h) && !listed(h, found[i + 1]));
}

/** The headings inside a chapter, without its own title at its start */
export function chapterSections(chapter: BookChapter): ChapterSection[] {
  if (!chapter.styles?.length) return [];
  const headings = headingsOf(chapter);
  let opening = 0;
  while (headings[opening] && headings[opening].paragraph === (opening ? headings[opening - 1].last + 1 : 0)) opening++;
  // The title may be over several of them ("1", then the name), and the first section may follow it right away
  let own = 0;
  for (let i = 0; i < opening; i++) if (sameTitle(headings[i].title, chapter.title)) own = i + 1;
  if (opening && !own) own = 1;

  const over: number[] = [];
  return headings.slice(own).filter((h) => h.last < chapter.paragraphs.length - 1).map(({ title, paragraph, size }) => {
    while (over.length && over[over.length - 1] <= size) over.pop();
    over.push(size);
    return { title, paragraph, depth: over.length - 1 };
  });
}

const kept = new WeakMap<BookText['chapters'], ChapterEntry[]>();

/** Every row of the list, worked out once while the book's text is loaded */
export function chapterEntries(chapters: BookText['chapters']): ChapterEntry[] {
  const known = kept.get(chapters);
  if (known) return known;
  const out: ChapterEntry[] = [];
  const over: ChapterEntry[] = [];
  const add = (entry: Omit<ChapterEntry, 'parents'>) => {
    while (over.length && over[over.length - 1].depth >= entry.depth) over.pop();
    const row: ChapterEntry = { ...entry, parents: over.map((e) => e.key) };
    for (const parent of over) if (entry.paragraph === undefined) parent.holds = 'chapters';
    else parent.holds ??= 'sections';
    over.push(row);
    out.push(row);
  };
  chapters.forEach((c, chapter) => {
    const level = c.level ?? 0;
    add({ key: `${chapter}`, title: c.title, chapter, depth: level });
    for (const { title, paragraph, depth } of chapterSections(c)) add({ key: `${chapter}.${paragraph}`, title, chapter, paragraph, depth: level + 1 + depth });
  });
  kept.set(chapters, out);
  return out;
}

/** The heading of a chapter being read: the last one at or before the paragraph, none before the first */
export function sectionAt(sections: ChapterSection[], paragraph: number): ChapterSection | undefined {
  let at: ChapterSection | undefined;
  for (const s of sections) if (s.paragraph <= paragraph) at = s;
  return at;
}

/** The row being read: the last heading of the chapter at or before the paragraph, else the chapter */
export function currentEntry(entries: ChapterEntry[], chapter: number, paragraph: number): ChapterEntry | undefined {
  let at: ChapterEntry | undefined;
  for (const e of entries) if (e.chapter === chapter && (e.paragraph ?? 0) <= paragraph) at = e;
  return at;
}

/**
 * Whether a row's own rows show. Until it's tapped, a part shows its chapters, and only the chapter being read its
 * headings: a book has hundreds, and the list is there to find a chapter too.
 */
export const isOpen = (entry: ChapterEntry, chapter: number, tapped: ReadonlyMap<string, boolean>): boolean =>
  tapped.get(entry.key) ?? (entry.holds === 'chapters' || entry.chapter === chapter);

/** The rows that show: those with nothing closed over them */
export function shownEntries(entries: ChapterEntry[], chapter: number, tapped: ReadonlyMap<string, boolean>): ChapterEntry[] {
  const closed = new Set(entries.filter((e) => e.holds && !isOpen(e, chapter, tapped)).map((e) => e.key));
  return entries.filter((e) => !e.parents.some((key) => closed.has(key)));
}
