import { strFromU8, unzipSync } from 'fflate';
import { Parser } from 'htmlparser2';
import { getLanguageNameFromCode } from '../../constants/languages';
import type { BookChapter, BookNote, BookParagraphStyle } from '../../types';
import { lookFinder, type ElementLook, type LookReader } from './epubStyles';
import { isNotesFile, markLabel, noteFinder, typedNoteFinder, type NoteLink, type NoteResolver } from './footnotes';
import { paragraphStyles, runsOf, TITLE_SIZE, type ParagraphLook } from './paragraphStyles';
import { splitSentences } from './sentences';

/** Raised when the importer reads books differently, so books already here are read again (services/refreshOldBooks) */
export const PARSER_VERSION = 2;

/**
 * Reads an EPUB (a zip of XHTML chapters) into a book's text for Books mode (LYR-187): its title, author and
 * language from the OPF, and each chapter of the spine as paragraphs of sentences. Pure JS (fflate and
 * htmlparser2), so it runs the same on web and in the phone's JS engine.
 */

export interface ParsedBook {
  title: string;
  author?: string;
  /** The book's language as a name the app uses, e.g. German, when the EPUB says it */
  language?: string;
  chapters: BookChapter[];
  /** The cover picture as a data: URI, when the EPUB has one and it's small enough to keep */
  cover?: string;
}

export class EpubError extends Error {
  constructor(message: string, readonly reason: 'not-epub' | 'drm' | 'empty') {
    super(message);
  }
}

// A cover is stored as its own file (services/bookCover), not in the book's record, so only a silly size is refused
const MAX_COVER_BYTES = 4_000_000;

// Block elements: each starts a new paragraph
const BLOCK_TAGS = new Set([
  'p', 'div', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'tr', 'dt', 'dd', 'section', 'article',
  'aside', 'header', 'footer', 'figcaption', 'td', 'th', 'br', 'hr',
]);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
// What's inside these isn't text to read
const SKIPPED_TAGS = new Set(['script', 'style', 'head', 'title', 'svg', 'math', 'rt', 'rp', 'nav']);

const readText = (files: Record<string, Uint8Array>, path: string): string | undefined => {
  const file = files[path] ?? files[decodeURIComponent(path)];
  return file ? strFromU8(file) : undefined;
};

/** A path inside the zip, from a link relative to the file at `base` */
export function resolvePath(base: string, href: string): string {
  const clean = href.split('#')[0];
  const parts = base.split('/').slice(0, -1);
  for (const part of clean.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  text: string;
}

/** Every element of an XML file, flat, with its own text, for picking out the few the OPF needs */
function xmlElements(xml: string): XmlElement[] {
  const out: XmlElement[] = [];
  const stack: XmlElement[] = [];
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        const el = { name: name.toLowerCase(), attrs, text: '' };
        out.push(el);
        stack.push(el);
      },
      ontext(text) {
        const top = stack[stack.length - 1];
        if (top) top.text += text;
      },
      onclosetag() {
        stack.pop();
      },
    },
    { xmlMode: true, decodeEntities: true },
  );
  parser.write(xml);
  parser.end();
  return out;
}

const localName = (name: string) => name.slice(name.indexOf(':') + 1);

/** A footnote's mark in a paragraph's text: `at` is how many of its characters come before it */
export interface ParagraphNote {
  at: number;
  label: string;
  text: string;
}

// Stands for a footnote's mark while a paragraph is gathered: a private-use character per note
const MARK_BASE = 0xe000;
const MARK_CHARS = /[\uE000-\uF8FF]/g;
const MARK_CHAR = /[\uE000-\uF8FF]/;

/**
 * A chapter's XHTML as its heading and paragraphs of plain text, and for each element id the paragraph it starts
 * at, so a table of contents entry that points inside the file (ch.xhtml#part2) can start a chapter there
 */
export function xhtmlParagraphs(
  xhtml: string,
  resolveNote?: NoteResolver,
  lookAt?: LookReader,
  typedNote?: (label: string) => string | undefined,
): { heading?: string; paragraphs: string[]; anchors: Map<string, number>; notes: (ParagraphNote[] | undefined)[]; looks: ParagraphLook[] } {
  const paragraphs: string[] = [];
  const notes: (ParagraphNote[] | undefined)[] = [];
  const marks: { label: string; text: string; weak?: boolean }[] = [];
  // The link being read that may be a footnote's mark, and how deep in <sup> we are
  let link: (NoteLink & { from: number; headingFrom: number; depth: number }) | null = null;
  let supDepth = 0;
  const anchors = new Map<string, number>();
  let heading: string | undefined;
  let current = '';
  // The look of each character of `current`, as an index into `seen`
  let currentLooks: number[] = [];
  const looks: ParagraphLook[] = [];
  const seen: ElementLook[] = [];
  const open: ElementLook[] = [];
  let elementCount = 0;
  let inHeading = false;
  let headingText = '';
  let skipDepth = 0;
  // Marks typed without a link, e.g. foutu[10] (LYR-467), when the book has their note
  const markTyped = () => {
    if (!typedNote) return;
    for (const m of [...current.matchAll(/(?<=[^\s[(])\[(\d{1,4})\]/g)].reverse()) {
      const text = typedNote(m[1]);
      if (!text) continue;
      const end = m.index + m[0].length;
      current = current.slice(0, m.index) + String.fromCharCode(MARK_BASE + marks.length) + current.slice(end);
      currentLooks.splice(m.index, m[0].length, currentLooks[m.index]);
      marks.push({ label: m[1], text });
    }
  };
  const flush = () => {
    markTyped();
    // The mark sits right after the word, without the brackets or space some books put around it
    const dropped = new Set<number>();
    for (const m of current.matchAll(/[[(]\s*[\uE000-\uF8FF]\s*[\])]/g)) {
      const mark = m.index + m[0].search(MARK_CHAR);
      for (let i = m.index; i < m.index + m[0].length; i++) if (i !== mark) dropped.add(i);
    }
    let text = '';
    const textLooks: number[] = [];
    const found: ParagraphNote[] = [];
    const dropSpace = () => {
      if (!text.endsWith(' ')) return;
      text = text.slice(0, -1);
      textLooks.pop();
    };
    for (let i = 0; i < current.length; i++) {
      if (dropped.has(i)) continue;
      const mark = marks[current.charCodeAt(i) - MARK_BASE];
      if (mark) {
        const { weak, ...note } = mark;
        // Only its place said it was a note, and letters go on after it: part of the word, as the 2 of H2O
        if (weak && /\p{L}/u.test(current[i + 1] ?? '')) {
          for (const c of mark.label) {
            text += c;
            textLooks.push(currentLooks[i]);
          }
          continue;
        }
        dropSpace();
        found.push({ at: text.length, ...note });
        continue;
      }
      const space = /\s/.test(current[i]);
      if (space && (!text || text.endsWith(' '))) continue;
      text += space ? ' ' : current[i];
      textLooks.push(currentLooks[i]);
    }
    dropSpace();
    if (text) {
      paragraphs.push(text);
      notes.push(found.length ? found : undefined);
      looks.push(runsOf(textLooks.map((look) => seen[look])));
    }
    current = '';
    currentLooks = [];
    link = null;
  };
  const parser = new Parser(
    {
      onopentag(rawName, attrs) {
        const name = localName(rawName.toLowerCase());
        if (lookAt) open.push(lookAt(elementCount++));
        if (skipDepth > 0 || SKIPPED_TAGS.has(name)) {
          skipDepth++;
          return;
        }
        // Footnote marks, e.g. <sup><a epub:type="noteref">1</a></sup>, aren't part of the sentence
        const noteref = !!attrs['epub:type']?.includes('noteref') || attrs.role === 'doc-noteref';
        if (name === 'sup') supDepth++;
        if (name === 'sup' && link) link.sup = true;
        const raised = !!open[open.length - 1]?.raised;
        if (link && raised) link.sup = true;
        if (name === 'a' && !link && attrs.href !== undefined && (attrs.href.includes('#') || noteref || isNotesFile(attrs.href))) {
          link = { href: attrs.href ?? '', id: attrs.id ?? attrs.name, className: attrs.class, noteref, sup: supDepth > 0 || raised, from: current.length, headingFrom: headingText.length, depth: 0 };
        } else if (noteref && name !== 'a') {
          skipDepth++;
          return;
        }
        if (link && name !== 'a') link.depth++;
        if (BLOCK_TAGS.has(name)) {
          const before = paragraphs.length;
          flush();
          if (name === 'br' && paragraphs.length > before) looks[before].tight = true;
          // Two lines of a heading are two words in the chapter list
          if (name === 'br' && inHeading) headingText += ' ';
        }
        const id = attrs.id ?? (name === 'a' ? attrs.name : undefined);
        // Text already gathered for the paragraph this element sits in belongs before it
        if (id && !anchors.has(id)) anchors.set(id, paragraphs.length + (current.trim() ? 1 : 0));
        if (HEADING_TAGS.has(name)) {
          inHeading = true;
          headingText = '';
        }
      },
      ontext(text) {
        if (skipDepth > 0) return;
        const clean = text.replace(MARK_CHARS, '');
        current += clean;
        const look = open[open.length - 1];
        if (look && seen[seen.length - 1] !== look) seen.push(look);
        for (let i = 0; i < clean.length; i++) currentLooks.push(seen.length - 1);
        if (inHeading) headingText += clean;
      },
      onclosetag(rawName) {
        const name = localName(rawName.toLowerCase());
        open.pop();
        if (skipDepth > 0) {
          skipDepth--;
          return;
        }
        if (name === 'sup') supDepth = Math.max(0, supDepth - 1);
        if (link && name === 'a') {
          const marked = current.slice(link.from);
          const label = markLabel(marked) ?? (link.noteref ? marked.trim() : undefined);
          // A mark follows the text it's about: a number at a paragraph's start is the note's own, linking back
          const follows = !!current.slice(0, link.from).trim();
          const bracketed = !!label && /^\d+$/.test(label) && (/^\s*\[/.test(marked) || /\[\s*$/.test(current.slice(0, link.from)));
          const glued = !!label && /^\d+$/.test(label) && /[\p{L}\p{M}\p{N}.,;:!?»”’"')\]]$/u.test(current.slice(0, link.from));
          const resolved = label && follows ? resolveNote?.({ ...link, bracketed, glued }, label) : undefined;
          // Would it still be a note with a space before it? If not, it's one only when the word ends at it
          const weak = !!resolved && glued && !resolveNote?.({ ...link, bracketed, glued: false }, label!);
          const text = resolved;
          if (text || link.noteref) {
            current = current.slice(0, link.from);
            currentLooks.length = current.length;
            headingText = headingText.slice(0, link.headingFrom);
          }
          if (text && label) {
            current += String.fromCharCode(MARK_BASE + marks.length);
            currentLooks.push(seen.length - 1);
            marks.push({ label, text, weak });
          }
          link = null;
        } else if (link && link.depth > 0) link.depth--;
        if (BLOCK_TAGS.has(name)) flush();
        if (HEADING_TAGS.has(name)) {
          inHeading = false;
          const text = headingText.replace(/\s+/g, ' ').trim();
          if (text && heading === undefined) heading = text;
        }
      },
    },
    { decodeEntities: true, xmlMode: false, recognizeSelfClosing: true },
  );
  parser.write(xhtml);
  parser.end();
  flush();
  return { heading, paragraphs, anchors, notes, looks };
}

/** One entry of a book's table of contents: the file and the anchor in it where it starts, and how deep it's nested */
export interface TocEntry {
  path: string;
  anchor?: string;
  title: string;
  /** 0 for the top level, 1 for a chapter inside a part... */
  level: number;
}

const cleanTitle = (text: string) => text.replace(/\s+/g, ' ').trim();

function tocTarget(base: string, href: string): { path: string; anchor?: string } {
  const hash = href.indexOf('#');
  const anchor = hash >= 0 ? decodeURIComponent(href.slice(hash + 1)) : '';
  return { path: resolvePath(base, href), ...(anchor ? { anchor } : {}) };
}

/** The entries of an EPUB 3 nav document's table of contents (its toc nav, not the page list or landmarks) */
export function navTocEntries(xml: string, navPath: string): TocEntry[] {
  const lists: { toc: boolean; entries: TocEntry[] }[] = [];
  let nav: { toc: boolean; entries: TocEntry[] } | null = null;
  let navDepth = 0;
  let olDepth = 0;
  let link: { href: string; text: string } | null = null;
  const parser = new Parser(
    {
      onopentag(rawName, attrs) {
        const name = localName(rawName.toLowerCase());
        if (name === 'nav') {
          navDepth++;
          if (navDepth === 1) {
            const type = attrs['epub:type'] ?? attrs.type ?? attrs.role ?? '';
            nav = { toc: /(^|\s)(doc-)?toc(\s|$)/.test(type), entries: [] };
            lists.push(nav);
            olDepth = 0;
          }
          return;
        }
        if (!nav) return;
        if (name === 'ol' || name === 'ul') olDepth++;
        else if (name === 'a' && attrs.href) link = { href: attrs.href, text: '' };
      },
      ontext(text) {
        if (link) link.text += text;
      },
      onclosetag(rawName) {
        const name = localName(rawName.toLowerCase());
        if (name === 'nav') {
          navDepth--;
          if (navDepth === 0) nav = null;
          return;
        }
        if (!nav) return;
        if (name === 'ol' || name === 'ul') olDepth--;
        else if (name === 'a' && link) {
          const title = cleanTitle(link.text);
          if (title) nav.entries.push({ ...tocTarget(navPath, link.href), title, level: Math.max(0, olDepth - 1) });
          link = null;
        }
      },
    },
    { decodeEntities: true },
  );
  parser.write(xml);
  parser.end();
  return (lists.find((l) => l.toc && l.entries.length > 0) ?? lists.find((l) => l.entries.length > 0))?.entries ?? [];
}

/** The entries of an EPUB 2 NCX's navMap, nested as its navPoints are (its pageList is page numbers, not chapters) */
export function ncxTocEntries(xml: string, ncxPath: string): TocEntry[] {
  const entries: TocEntry[] = [];
  let inNavMap = false;
  let depth = 0;
  let inText = false;
  let text = '';
  let label: string | undefined;
  const parser = new Parser(
    {
      onopentag(rawName, attrs) {
        const name = localName(rawName.toLowerCase());
        if (name === 'navmap') inNavMap = true;
        if (!inNavMap) return;
        if (name === 'navpoint') {
          depth++;
          label = undefined;
        } else if (name === 'text') {
          inText = true;
          text = '';
        } else if (name === 'content' && attrs.src && depth > 0) {
          const title = label && cleanTitle(label);
          if (title) entries.push({ ...tocTarget(ncxPath, attrs.src), title, level: depth - 1 });
          label = undefined;
        }
      },
      ontext(t) {
        if (inText) text += t;
      },
      onclosetag(rawName) {
        const name = localName(rawName.toLowerCase());
        if (name === 'navmap') inNavMap = false;
        if (!inNavMap) return;
        if (name === 'text') {
          inText = false;
          label = text;
        } else if (name === 'navpoint') depth--;
      },
    },
    { xmlMode: true, decodeEntities: true },
  );
  parser.write(xml);
  parser.end();
  return entries;
}

/** The book's table of contents: the EPUB 3 nav, else the EPUB 2 NCX */
function tocEntries(files: Record<string, Uint8Array>, opfPath: string, manifest: Map<string, ManifestItem>, spineToc?: string): TocEntry[] {
  const nav = [...manifest.values()].find((m) => m.props.split(' ').includes('nav'));
  if (nav) {
    const navPath = resolvePath(opfPath, nav.href);
    const xml = readText(files, navPath);
    const entries = xml ? navTocEntries(xml, navPath) : [];
    if (entries.length > 0) return entries;
  }
  const ncx = (spineToc ? manifest.get(spineToc) : undefined) ?? [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
  if (ncx) {
    const ncxPath = resolvePath(opfPath, ncx.href);
    const xml = readText(files, ncxPath);
    if (xml) return ncxTocEntries(xml, ncxPath);
  }
  return [];
}

/** A spine file's text, as buildChapters takes it */
export interface SpineText {
  path: string;
  heading?: string;
  /** Each paragraph's sentences */
  paragraphs: string[][];
  anchors: Map<string, number>;
  /** Each paragraph's footnote marks, placed in its sentences */
  notes?: (Omit<BookNote, 'paragraph'>[] | undefined)[];
  /** How each paragraph that isn't plain text looks */
  styles?: (Omit<BookParagraphStyle, 'paragraph'> | undefined)[];
}

/** Where each sentence starts in its paragraph */
function sentenceStarts(paragraph: string, sentences: string[]): number[] {
  let cursor = 0;
  return sentences.map((sentence) => {
    const start = Math.max(cursor, paragraph.indexOf(sentence, cursor));
    cursor = start + sentence.length;
    return start;
  });
}

/** A paragraph's footnote marks moved into its sentences: which one, and how far into it */
function placeNotes(paragraph: string, sentences: string[], notes: ParagraphNote[]): Omit<BookNote, 'paragraph'>[] {
  const starts = sentenceStarts(paragraph, sentences);
  return notes.map(({ at, label, text }) => {
    let sentence = 0;
    while (sentence + 1 < sentences.length && starts[sentence + 1] < at) sentence++;
    return { sentence, at: Math.min(sentences[sentence].length, Math.max(0, at - starts[sentence])), label, text };
  });
}

/**
 * The book's chapters, as its table of contents has them (LYR-227): each entry starts a chapter where it points (a
 * file, or an anchor inside one), and every file after it that the contents don't name is part of that chapter, so
 * a chapter split over several files reads as one. Parts keep their depth, to show their chapters under them. A
 * book without a usable table of contents gets a chapter per file.
 */
export function buildChapters(spine: SpineText[], toc: TocEntry[]): BookChapter[] {
  // A chapter's notes and styles, as the paragraphs it takes from a file are added
  const addNotes = (chapter: BookChapter, file: SpineText, from: number, to: number, start: number) => {
    for (let i = from; i < to; i++) {
      for (const note of file.notes?.[i] ?? []) (chapter.notes ??= []).push({ paragraph: start + i - from, ...note });
      const style = file.styles?.[i];
      if (style) (chapter.styles ??= []).push({ paragraph: start + i - from, ...style });
    }
  };
  const inSpine = new Set(spine.map((s) => s.path));
  const byPath = new Map<string, TocEntry[]>();
  for (const entry of toc) {
    if (!inSpine.has(entry.path)) continue;
    byPath.set(entry.path, [...(byPath.get(entry.path) ?? []), entry]);
  }
  if (byPath.size === 0) {
    return spine
      .filter((s) => s.paragraphs.length > 0)
      .map((s, i) => {
        const chapter: BookChapter = { title: s.heading ?? `Chapter ${i + 1}`, paragraphs: s.paragraphs };
        addNotes(chapter, s, 0, s.paragraphs.length, 0);
        return chapter;
      });
  }

  const chapters: (BookChapter & { level: number })[] = [];
  let current: (BookChapter & { level: number }) | null = null;
  const add = (file: SpineText, from: number, to: number) => {
    if (to <= from) return;
    // Text before the first entry of the contents: a chapter of its own
    if (!current) {
      current = { title: file.heading ?? `Chapter ${chapters.length + 1}`, paragraphs: [], level: 0 };
      chapters.push(current);
    }
    addNotes(current, file, from, to, current.paragraphs.length);
    current.paragraphs.push(...file.paragraphs.slice(from, to));
  };
  for (const file of spine) {
    const starts = (byPath.get(file.path) ?? [])
      .map((entry) => ({ entry, at: Math.min(entry.anchor ? file.anchors.get(entry.anchor) ?? 0 : 0, file.paragraphs.length) }))
      .sort((a, b) => a.at - b.at);
    let cursor = 0;
    for (const { entry, at } of starts) {
      add(file, cursor, at);
      cursor = Math.max(cursor, at);
      current = { title: entry.title, paragraphs: [], level: entry.level };
      chapters.push(current);
    }
    add(file, cursor, file.paragraphs.length);
  }

  // An entry with no text of its own goes, unless it's a part with chapters under it: then its title is its page
  const out: BookChapter[] = [];
  chapters.forEach((c, i) => {
    if (c.paragraphs.length === 0) {
      const next = chapters[i + 1];
      if (!next || next.level <= c.level) return;
      c.paragraphs = [[c.title]];
      c.styles = [{ paragraph: 0, size: TITLE_SIZE, align: 'center' }];
    }
    const { level, ...chapter } = c;
    out.push(level > 0 ? { ...chapter, level } : chapter);
  });
  return out;
}

function toBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + (i + 1 < bytes.length ? chars[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? chars[n & 63] : '=');
  }
  return out;
}

type ManifestItem = { href: string; type: string; props: string };

const IMAGE_BY_EXTENSION: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };

/** An item's image type from the OPF, or from its file extension when the OPF leaves it out or says something else */
const imageType = (item: ManifestItem): string | undefined =>
  item.type.startsWith('image/') && item.type !== 'image/svg+xml' ? item.type : IMAGE_BY_EXTENSION[item.href.split('?')[0].split('.').pop()?.toLowerCase() ?? ''];

/**
 * The book's cover picture. In order: the EPUB 3 cover-image item, the EPUB 2 cover meta, the cover page the
 * guide points to (its first image), a picture named cover, then the first picture of the book.
 */
export function findCover(
  files: Record<string, Uint8Array>,
  opfPath: string,
  els: XmlElement[],
  manifest: Map<string, ManifestItem>,
): { type: string; bytes: Uint8Array } | undefined {
  const pick = (item: ManifestItem | undefined) => {
    const type = item && imageType(item);
    const path = item && resolvePath(opfPath, item.href);
    const bytes = path ? files[path] ?? files[decodeURIComponent(path)] : undefined;
    return type && bytes ? { type, bytes } : undefined;
  };
  const items = [...manifest.entries()];
  const metaCover = els.find((el) => localName(el.name) === 'meta' && el.attrs.name === 'cover')?.attrs.content ?? '';
  const direct =
    pick(items.find(([, m]) => m.props.split(' ').includes('cover-image'))?.[1]) ??
    pick(manifest.get(metaCover)) ??
    // Some EPUBs name the file in the cover meta instead of the item's id
    pick(items.find(([, m]) => !!metaCover && m.href.endsWith(metaCover))?.[1]);
  if (direct) return direct;

  // The cover page from the guide (EPUB 2) or the cover item of the manifest: an XHTML page around the picture
  const guide = els.find((el) => localName(el.name) === 'reference' && el.attrs.type === 'cover')?.attrs.href;
  const pagePath = guide ? resolvePath(opfPath, guide) : undefined;
  const pageItem = items.find(([id, m]) => /^cover(page)?$/i.test(id) && /html|xml/.test(m.type))?.[1];
  const page = pagePath ?? (pageItem ? resolvePath(opfPath, pageItem.href) : undefined);
  const xhtml = page ? readText(files, page) : undefined;
  if (page && xhtml) {
    const src = /<img[^>]*\ssrc\s*=\s*["']([^"']+)["']/i.exec(xhtml)?.[1] ?? /<image[^>]*href\s*=\s*["']([^"']+)["']/i.exec(xhtml)?.[1];
    if (src) {
      const path = resolvePath(page, src);
      const found = pick({ href: relativePath(opfPath, path), type: items.find(([, m]) => resolvePath(opfPath, m.href) === path)?.[1].type ?? '', props: '' });
      if (found) return found;
    }
  }

  const images = items.map(([, m]) => m).filter((m) => imageType(m));
  return pick(images.find((m) => /cover/i.test(m.href))) ?? pick(images[0]);
}

/** A link from the file at `base` to the zip path `target` (both full paths in the zip), so resolvePath gets back to it */
function relativePath(base: string, target: string): string {
  const from = base.split('/').slice(0, -1);
  const to = target.split('/');
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  return [...from.slice(i).map(() => '..'), ...to.slice(i)].join('/');
}

export function parseEpub(data: Uint8Array): ParsedBook {
  const steps = parseSteps(data);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/**
 * The same, in slices, so the screen draws and can show how far it is (LYR-361): `onProgress` gets 0 to 1, and
 * other work (another book's reimport) goes on between slices
 */
export async function parseEpubInSlices(data: Uint8Array, onProgress: (part: number) => void): Promise<ParsedBook> {
  const steps = parseSteps(data);
  let drawn = Date.now();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (Date.now() - drawn < SLICE_MS) continue;
    onProgress(step.value);
    await new Promise((resolve) => setTimeout(resolve, 0));
    drawn = Date.now();
  }
}

const SLICE_MS = 40;

/** The parse, stopping often to say how far it is, 0 to 1 */
function* parseSteps(data: Uint8Array): Generator<number, ParsedBook> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    throw new EpubError('This file is not an EPUB', 'not-epub');
  }
  const container = readText(files, 'META-INF/container.xml');
  if (!container) throw new EpubError('This file is not an EPUB', 'not-epub');
  // Bought books locked to one store's reader can't be read
  if (files['META-INF/rights.xml'] || (readText(files, 'META-INF/encryption.xml') ?? '').includes('EncryptedData')) {
    const encryption = readText(files, 'META-INF/encryption.xml') ?? '';
    // Fonts alone are often obfuscated (IDPF); that's fine
    const lockedText = /<EncryptedData[\s\S]*?URI="[^"]+\.(x?html?|xml)"/i.test(encryption) || !!files['META-INF/rights.xml'];
    if (lockedText) throw new EpubError('This book is locked to another reader app (DRM), so its text can\u2019t be read', 'drm');
  }
  const rootfile = xmlElements(container).find((el) => localName(el.name) === 'rootfile');
  const opfPath = rootfile?.attrs['full-path'];
  const opf = opfPath ? readText(files, opfPath) : undefined;
  if (!opfPath || !opf) throw new EpubError('This file is not an EPUB', 'not-epub');

  const els = xmlElements(opf);
  const meta = (name: string) => els.find((el) => localName(el.name) === name)?.text.replace(/\s+/g, ' ').trim() || undefined;
  const manifest = new Map<string, ManifestItem>();
  for (const el of els) {
    if (localName(el.name) === 'item' && el.attrs.id && el.attrs.href) {
      manifest.set(el.attrs.id, { href: el.attrs.href, type: el.attrs['media-type'] ?? '', props: el.attrs.properties ?? '' });
    }
  }
  const spineEl = els.find((el) => localName(el.name) === 'spine');
  const spine = els.filter((el) => localName(el.name) === 'itemref' && el.attrs.linear !== 'no').map((el) => el.attrs.idref);

  const languageCode = meta('language');
  const language = languageCode ? getLanguageNameFromCode(languageCode.split('-')[0].toLowerCase()) ?? undefined : undefined;
  const toc = tocEntries(files, opfPath, manifest, spineEl?.attrs.toc);

  const looksIn = lookFinder((path) => readText(files, path), resolvePath);
  const looksOf: { text: SpineText; looks: ParagraphLook[]; starts: number[][] }[] = [];
  const notesIn = noteFinder((path) => readText(files, path), resolvePath);
  const pages = [...manifest.values()].filter((m) => /html|xml/.test(m.type)).map((m) => resolvePath(opfPath, m.href));
  const typedNotesIn = typedNoteFinder((path) => readText(files, path), pages);

  const texts: SpineText[] = [];
  // Each file counts for its size
  const sizeOf = (idref: string) => {
    const item = manifest.get(idref);
    return item && /html|xml/.test(item.type) ? files[resolvePath(opfPath, item.href)]?.length ?? 0 : 0;
  };
  const total = spine.reduce((sum, idref) => sum + sizeOf(idref), 0) || 1;
  let done = 0;
  const at = (part: number) => 0.05 + 0.85 * (part / total);
  for (const idref of spine) {
    const item = manifest.get(idref);
    if (!item || !/html|xml/.test(item.type)) continue;
    const size = sizeOf(idref);
    yield at(done);
    const path = resolvePath(opfPath, item.href);
    const xhtml = readText(files, path);
    if (!xhtml) continue;
    const { heading, paragraphs, anchors, notes, looks } = xhtmlParagraphs(xhtml, notesIn(path), looksIn(path, xhtml), typedNotesIn(path));
    // Each paragraph's sentences; an anchor keeps its place among the paragraphs left
    const kept: string[][] = [];
    const keptAt: number[] = [];
    const keptNotes: NonNullable<SpineText['notes']> = [];
    const keptLooks: ParagraphLook[] = [];
    const starts: number[][] = [];
    for (const [i, p] of paragraphs.entries()) {
      if (i % 50 === 0) yield at(done + size * (0.5 + (0.5 * i) / paragraphs.length));
      keptAt.push(kept.length);
      const sentences = splitSentences(p, language);
      if (sentences.length === 0) continue;
      kept.push(sentences);
      keptNotes.push(notes[i] && placeNotes(p, sentences, notes[i]!));
      keptLooks.push(looks[i]);
      starts.push(sentenceStarts(p, sentences));
    }
    done += size;
    keptAt.push(kept.length);
    const text: SpineText = { path, heading, paragraphs: kept, notes: keptNotes, anchors: new Map([...anchors].map(([id, at]) => [id, keptAt[Math.min(at, keptAt.length - 1)]])) };
    texts.push(text);
    looksOf.push({ text, looks: keptLooks, starts });
  }
  yield 0.9;
  // What counts as plain text is only known once the whole book is read
  const styles = paragraphStyles(looksOf.map(({ text, looks, starts }) => looks.map((look, i) => ({ look, sentences: text.paragraphs[i], starts: starts[i] }))));
  looksOf.forEach(({ text }, i) => (text.styles = styles[i]));
  const chapters = buildChapters(texts, toc);
  if (chapters.length === 0) throw new EpubError('No text was found in this EPUB', 'empty');
  yield 0.97;

  const found = findCover(files, opfPath, els, manifest);
  const cover = found && found.bytes.length <= MAX_COVER_BYTES ? `data:${found.type};base64,${toBase64(found.bytes)}` : undefined;

  return { title: meta('title') ?? 'Untitled book', author: meta('creator'), language, chapters, cover };
}

/** How many words a book's chapters hold, for the import sheet and the Books card */
export function countBookWords(chapters: BookChapter[]): { sentences: number; words: number } {
  let sentences = 0;
  let words = 0;
  for (const chapter of chapters) {
    for (const paragraph of chapter.paragraphs) {
      sentences += paragraph.length;
      for (const sentence of paragraph) words += sentence.split(/\s+/).filter(Boolean).length;
    }
  }
  return { sentences, words };
}

/** A short hash of a file's bytes (FNV-1a), to tell the same book imported again */
export function hashBytes(data: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) h = Math.imul(h ^ data[i], 0x01000193);
  return `${(h >>> 0).toString(36)}:${data.length}`;
}
