import { strFromU8, unzipSync } from 'fflate';
import { Parser } from 'htmlparser2';
import { getLanguageNameFromCode } from '../../constants/languages';
import type { BookChapter } from '../../types';
import { splitSentences } from './sentences';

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

/**
 * A chapter's XHTML as its heading and paragraphs of plain text, and for each element id the paragraph it starts
 * at, so a table of contents entry that points inside the file (ch.xhtml#part2) can start a chapter there
 */
export function xhtmlParagraphs(xhtml: string): { heading?: string; paragraphs: string[]; anchors: Map<string, number> } {
  const paragraphs: string[] = [];
  const anchors = new Map<string, number>();
  let heading: string | undefined;
  let current = '';
  let inHeading = false;
  let headingText = '';
  let skipDepth = 0;
  const flush = () => {
    const text = current.replace(/\s+/g, ' ').trim();
    if (text) paragraphs.push(text);
    current = '';
  };
  const parser = new Parser(
    {
      onopentag(rawName, attrs) {
        const name = localName(rawName.toLowerCase());
        if (skipDepth > 0 || SKIPPED_TAGS.has(name)) {
          skipDepth++;
          return;
        }
        // Footnote marks, e.g. <sup><a epub:type="noteref">1</a></sup>, aren't part of the sentence
        if (attrs['epub:type']?.includes('noteref') || attrs.role === 'doc-noteref') {
          skipDepth++;
          return;
        }
        if (BLOCK_TAGS.has(name)) flush();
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
        current += text;
        if (inHeading) headingText += text;
      },
      onclosetag(rawName) {
        const name = localName(rawName.toLowerCase());
        if (skipDepth > 0) {
          skipDepth--;
          return;
        }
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
  return { heading, paragraphs, anchors };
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
}

/**
 * The book's chapters, as its table of contents has them (LYR-227): each entry starts a chapter where it points (a
 * file, or an anchor inside one), and every file after it that the contents don't name is part of that chapter, so
 * a chapter split over several files reads as one. Parts keep their depth, to show their chapters under them. A
 * book without a usable table of contents gets a chapter per file.
 */
export function buildChapters(spine: SpineText[], toc: TocEntry[]): BookChapter[] {
  const inSpine = new Set(spine.map((s) => s.path));
  const byPath = new Map<string, TocEntry[]>();
  for (const entry of toc) {
    if (!inSpine.has(entry.path)) continue;
    byPath.set(entry.path, [...(byPath.get(entry.path) ?? []), entry]);
  }
  if (byPath.size === 0) {
    return spine
      .filter((s) => s.paragraphs.length > 0)
      .map((s, i) => ({ title: s.heading ?? `Chapter ${i + 1}`, paragraphs: s.paragraphs }));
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
    }
    out.push(c.level > 0 ? { title: c.title, paragraphs: c.paragraphs, level: c.level } : { title: c.title, paragraphs: c.paragraphs });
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

  const texts: SpineText[] = [];
  for (const idref of spine) {
    const item = manifest.get(idref);
    if (!item || !/html|xml/.test(item.type)) continue;
    const path = resolvePath(opfPath, item.href);
    const xhtml = readText(files, path);
    if (!xhtml) continue;
    const { heading, paragraphs, anchors } = xhtmlParagraphs(xhtml);
    // Each paragraph's sentences; an anchor keeps its place among the paragraphs left
    const kept: string[][] = [];
    const keptAt: number[] = [];
    paragraphs.forEach((p) => {
      keptAt.push(kept.length);
      const sentences = splitSentences(p, language);
      if (sentences.length > 0) kept.push(sentences);
    });
    keptAt.push(kept.length);
    texts.push({ path, heading, paragraphs: kept, anchors: new Map([...anchors].map(([id, at]) => [id, keptAt[Math.min(at, keptAt.length - 1)]])) });
  }
  const chapters = buildChapters(texts, toc);
  if (chapters.length === 0) throw new EpubError('No text was found in this EPUB', 'empty');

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
