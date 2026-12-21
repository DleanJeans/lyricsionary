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

/** A chapter's XHTML as its heading and paragraphs of plain text */
export function xhtmlParagraphs(xhtml: string): { heading?: string; paragraphs: string[] } {
  const paragraphs: string[] = [];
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
  return { heading, paragraphs };
}

/** Chapter titles from the table of contents (EPUB 3 nav or EPUB 2 NCX), by chapter file path */
function tocTitles(files: Record<string, Uint8Array>, opfPath: string, manifest: Map<string, { href: string; type: string; props: string }>, spineToc?: string): Map<string, string> {
  const titles = new Map<string, string>();
  const nav = [...manifest.values()].find((m) => m.props.split(' ').includes('nav'));
  if (nav) {
    const navPath = resolvePath(opfPath, nav.href);
    const xml = readText(files, navPath);
    if (xml) {
      let href: string | undefined;
      let text = '';
      const parser = new Parser(
        {
          onopentag(name, attrs) {
            if (name.toLowerCase() === 'a' && attrs.href) {
              href = resolvePath(navPath, attrs.href);
              text = '';
            }
          },
          ontext(t) {
            if (href) text += t;
          },
          onclosetag(name) {
            if (name.toLowerCase() === 'a' && href) {
              const title = text.replace(/\s+/g, ' ').trim();
              if (title && !titles.has(href)) titles.set(href, title);
              href = undefined;
            }
          },
        },
        { decodeEntities: true },
      );
      parser.write(xml);
      parser.end();
    }
  }
  if (titles.size === 0 && spineToc && manifest.get(spineToc)) {
    const ncxPath = resolvePath(opfPath, manifest.get(spineToc)!.href);
    const xml = readText(files, ncxPath);
    if (xml) {
      const els = xmlElements(xml);
      let label: string | undefined;
      for (const el of els) {
        if (localName(el.name) === 'text') label = el.text.replace(/\s+/g, ' ').trim();
        if (localName(el.name) === 'content' && el.attrs.src && label) {
          const path = resolvePath(ncxPath, el.attrs.src);
          if (!titles.has(path)) titles.set(path, label);
          label = undefined;
        }
      }
    }
  }
  return titles;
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
  const titles = tocTitles(files, opfPath, manifest, spineEl?.attrs.toc);

  const chapters: BookChapter[] = [];
  for (const idref of spine) {
    const item = manifest.get(idref);
    if (!item || !/html|xml/.test(item.type)) continue;
    const path = resolvePath(opfPath, item.href);
    const xhtml = readText(files, path);
    if (!xhtml) continue;
    const { heading, paragraphs } = xhtmlParagraphs(xhtml);
    if (paragraphs.length === 0) continue;
    const sentences = paragraphs.map((p) => splitSentences(p, language)).filter((s) => s.length > 0);
    chapters.push({ title: titles.get(path) ?? heading ?? `Chapter ${chapters.length + 1}`, paragraphs: sentences });
  }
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
