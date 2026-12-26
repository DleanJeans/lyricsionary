import { parseDocument } from 'htmlparser2';

/**
 * A book's footnotes (LYR-314). The mark in the text, e.g. the 1 of "Van Ness¹", is taken out of the sentence, so
 * it's never part of a word, a saved context or a translation, and kept beside it with the note's text.
 */

/** What the XHTML says about a link that may be a footnote's mark */
export interface NoteLink {
  href: string;
  id?: string;
  className?: string;
  /** Marked as a footnote reference by the book (epub:type="noteref") */
  noteref: boolean;
  /** Raised, i.e. inside or around a <sup> */
  sup: boolean;
  /** A number in square brackets, e.g. [10] (LYR-467) */
  bracketed?: boolean;
  /** Right after a word or its punctuation, with no space between, e.g. trailhead1 */
  glued?: boolean;
}

/** The note a link points to, or undefined when the link isn't a footnote's */
export type NoteResolver = (link: NoteLink, label: string) => string | undefined;

/** Whether a link's file is one of the book's notes pages */
export const isNotesFile = (href: string) => NOTE_FILE.test(href.split('#')[0].split('/').pop()!.replace(/\.x?html?$/i, ''));

const MAX_NOTE_LENGTH = 4000;
/** 1, [12], (a), *, † ... */
const MARK = /^\s*[[(]?\s*(\d{1,4}|[*†‡§¶]{1,3}|[a-z]|[ivxl]{1,5})\s*[\])]?\s*$/i;
/** An arrow back to the text */
const BACK_ARROW = /^\s*[[(]?\s*[↩↑⤴^←]\uFE0E?\s*[\])]?\s*$/;
const NOTE_NAMES = /note|(^|[^a-z])(fn|ftn|edn)[-_]?\d|[-_](ftn|edn)|_ftn|_edn/i;
/** A file that holds the book's notes, by its name */
const NOTE_FILE = /(foot|end|rear)?notes?([-_.\d]|$)|(^|[-_])(fn|ftn)[-_.\d]/i;
const HEADING = /^h[1-6]$/;
const NOTE_BLOCKS = new Set(['p', 'li', 'aside', 'div', 'dd', 'dt', 'td', 'blockquote', 'section', 'tr']);
const LINE_TAGS = new Set(['p', 'li', 'div', 'br', 'tr', 'dd', 'dt', 'blockquote']);

/** The mark's label without its brackets, or undefined when the text isn't a mark */
export const markLabel = (text: string): string | undefined => MARK.exec(text)?.[1];

interface Node {
  type: string;
  name?: string;
  data?: string;
  attribs?: Record<string, string>;
  children?: Node[];
  parent?: Node | null;
  next?: Node | null;
}

const tagName = (node: Node) => (node.name ?? '').toLowerCase().split(':').pop()!;

function indexIds(node: Node, ids: Map<string, Node>) {
  const id = node.attribs?.id ?? (node.name === 'a' ? node.attribs?.name : undefined);
  if (id && !ids.has(id)) ids.set(id, node);
  node.children?.forEach((child) => indexIds(child, ids));
}

const rawText = (node: Node): string => (node.type === 'text' ? node.data ?? '' : (node.children ?? []).map(rawText).join(''));

/** A note's text: a line per paragraph, without the links that only lead back */
function noteText(node: Node): string {
  if (node.type === 'text') return (node.data ?? '').replace(/\s+/g, ' ');
  if (node.type !== 'tag') return '';
  const name = tagName(node);
  if (name === 'a' && node.attribs?.href) {
    const text = rawText(node);
    if (BACK_ARROW.test(text) || MARK.test(text)) return '';
  }
  const inner = (node.children ?? []).map(noteText).join('');
  return LINE_TAGS.has(name) ? `\n${inner}\n` : inner;
}

function cleanNote(text: string, label: string): string {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let out = lines.join('\n');
  // The note's own number or symbol, typed rather than linked, e.g. "1. See ..."
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  out = out.replace(new RegExp(`^[[(]?${escaped}(?:[\\])][.:]?|[.:]|(?=\\s))\\s*`), '').replace(/^[.:)\]]+\s*/, '').trim();
  return out.length > MAX_NOTE_LENGTH ? `${out.slice(0, out.lastIndexOf(' ', MAX_NOTE_LENGTH))} …` : out;
}

/** Whether a note's text begins with its own number, typed or as a link back */
const startsWithLabel = (node: Node, label: string) => {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^\\s*[[(]?\\s*${escaped}(?![\\p{L}\\p{N}])`, 'u').test(rawText(node));
};

/** Whether something in `block` links back to the element `id` */
const linksBack = (block: Node, id: string): boolean =>
  (block.name === 'a' && block.attribs?.href?.split('#')[1] === id) || (block.children ?? []).some((c) => linksBack(c, id));

/**
 * Finds notes in a book's files. `read` gives a file's XHTML by its path in the zip, and `resolve` turns a link in
 * `basePath` into such a path.
 */
export function noteFinder(read: (path: string) => string | undefined, resolve: (base: string, href: string) => string) {
  const files = new Map<string, Map<string, Node>>();
  const idsOf = (path: string) => {
    let ids = files.get(path);
    if (!ids) {
      ids = new Map();
      const xhtml = read(path);
      if (xhtml) indexIds(parseDocument(xhtml) as unknown as Node, ids);
      files.set(path, ids);
    }
    return ids;
  };
  const isHeading = (node: Node): boolean => {
    for (let n: Node | null | undefined = node; n; n = n.parent) if (HEADING.test(tagName(n))) return true;
    const first = node.children?.find((c) => c.type === 'tag' || c.data?.trim());
    return !!first && HEADING.test(tagName(first));
  };
  const noteStarting = (path: string, label: string): string | undefined => {
    const xhtml = read(path);
    if (!xhtml) return undefined;
    let found: string | undefined;
    const visit = (node: Node) => {
      if (found !== undefined) return;
      const inner = node.children?.some((c) => c.type === 'tag' && NOTE_BLOCKS.has(tagName(c)));
      if (node.type === 'tag' && NOTE_BLOCKS.has(tagName(node)) && !inner && startsWithLabel(node, label)) {
        found = cleanNote(rawText(node).replace(/\s+/g, ' '), label) || undefined;
        return;
      }
      node.children?.forEach(visit);
    };
    visit(parseDocument(xhtml) as unknown as Node);
    return found;
  };
  return (basePath: string): NoteResolver =>
    (link, label) => {
      const hash = link.href.indexOf('#');
      if (/^[a-z]+:/i.test(link.href)) return undefined;
      // A link to a notes page as a whole: its note is the one that starts with the mark's number
      if (hash < 0) return isNotesFile(link.href) ? noteStarting(resolve(basePath, link.href), label) : undefined;
      const anchor = decodeURIComponent(link.href.slice(hash + 1));
      const path = hash === 0 ? basePath : resolve(basePath, link.href);
      const target = idsOf(path).get(anchor);
      if (!target) return undefined;

      // The note is the paragraph (or list item...) at or around what's linked to
      let block: Node | null | undefined = target;
      while (block && !NOTE_BLOCKS.has(tagName(block))) block = block.parent;
      // An anchor on its own before the note, or a number in its own cell or term: the next element holds the text
      if (!block || !cleanNote(noteText(block), label)) {
        let next = (block ?? target).next;
        while (next && next.type !== 'tag') next = next.next;
        block = next;
      }
      if (!block) return undefined;

      const named = NOTE_NAMES.test(`${anchor} ${link.className ?? ''}`) || /note/i.test(block.attribs?.['epub:type'] ?? block.attribs?.role ?? '');
      // A plain link with a number (a contents page, a page reference) isn't a footnote unless the note links back
      const marked = link.noteref || link.sup || link.bracketed || named || !!(link.id && linksBack(block, link.id));
      if (!marked) {
        // A link into a heading leads to a chapter, not a note
        if (isHeading(target) || isHeading(block)) return undefined;
        const ownNumber = isNotesFile(link.href) && startsWithLabel(block, label);
        if (!link.glued && !ownNumber) return undefined;
      }
      return cleanNote(noteText(block), label) || undefined;
    };
}

/** A paragraph that is a note typed out, e.g. "[10] Schwartz, ..." */
const TYPED_NOTE = /^\s*\[\s*(\d{1,4})\s*\]/;

/**
 * The note of a mark typed in the text without a link, e.g. foutu[10] (LYR-467): the book's paragraph that starts
 * with the same "[10]". Numbers can start again in each chapter, so the first one from `basePath` on wins. The
 * files are only read when a book has such a mark.
 */
export function typedNoteFinder(read: (path: string) => string | undefined, paths: string[]) {
  let notes: Map<string, { file: number; text: string }[]> | undefined;
  const collect = () => {
    const found = new Map<string, { file: number; text: string }[]>();
    paths.forEach((path, file) => {
      const xhtml = read(path);
      if (!xhtml) return;
      const visit = (node: Node) => {
        if (node.type === 'tag' && NOTE_BLOCKS.has(tagName(node))) {
          const text = noteText(node);
          const label = TYPED_NOTE.exec(text)?.[1];
          // A wrapper around several notes starts like its first one, which is read on its own below
          if (label && !node.children?.some((c) => c.type === 'tag' && NOTE_BLOCKS.has(tagName(c)) && TYPED_NOTE.test(noteText(c)))) {
            const note = cleanNote(text, label);
            if (note) found.set(label, [...(found.get(label) ?? []), { file, text: note }]);
            return;
          }
        }
        node.children?.forEach(visit);
      };
      visit(parseDocument(xhtml) as unknown as Node);
    });
    return found;
  };
  return (basePath: string) =>
    (label: string): string | undefined => {
      notes ??= collect();
      const all = notes.get(label);
      const from = paths.indexOf(basePath);
      return (all?.find((n) => n.file >= from) ?? all?.[0])?.text;
    };
}

const RAISED_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** A mark for plain text, where nothing can be raised by style: 12 -> ¹²; a symbol or letter stays */
export const raisedMark = (label: string): string => label.replace(/\d/g, (d) => RAISED_DIGITS[Number(d)]);

/** A sentence's pieces with its footnote marks between them, each after the `at` characters it follows */
export function insertMarks<P extends { text: string }, N extends { at: number }>(pieces: P[], notes: N[]): (P | { note: N })[] {
  const out: (P | { note: N })[] = [];
  const left = [...notes].sort((a, b) => a.at - b.at);
  let start = 0;
  for (const piece of pieces) {
    let from = 0;
    while (left.length && left[0].at <= start + piece.text.length) {
      const to = Math.max(from, left[0].at - start);
      if (to > from) out.push({ ...piece, text: piece.text.slice(from, to) });
      out.push({ note: left.shift()! });
      from = to;
    }
    if (from < piece.text.length) out.push({ ...piece, text: piece.text.slice(from) });
    start += piece.text.length;
  }
  return [...out, ...left.map((note) => ({ note }))];
}
