import { compile } from 'css-select';
import { parse as parseSelector, type Selector } from 'css-what';
import { parseDocument } from 'htmlparser2';

/**
 * What a book's own stylesheets say about its text (LYR-358). Publishers mark titles, quote boxes and authors with
 * classes of their own (p.chapter-number, div.encadre), so the look is read from the CSS, not guessed from the
 * tags. Only what the reader draws is read: size, weight, italics, small caps, alignment, boxes and insets.
 */

/** How an element's text looks, with what it inherits */
export interface ElementLook {
  /** Times the size of plain text, e.g. 1.5 */
  size: number;
  bold: boolean;
  italic: boolean;
  caps: boolean;
  /** Raised above the line by the stylesheet, as a footnote's number is in books that don't use <sup> (LYR-314) */
  raised?: boolean;
  align?: 'center' | 'right';
  /** The bordered element around the text: the same object for all the text in one box */
  box?: object;
  /** Set in from the page's sides, as a quote is */
  inset: boolean;
}

/** The look of a file's elements, by their order in the file */
export type LookReader = (index: number) => ElementLook;

interface CssNode {
  type: string;
  name?: string;
  attribs?: Record<string, string>;
  children?: CssNode[];
  parent?: CssNode | null;
  data?: string;
}

type Declarations = Record<string, string>;

interface Rule {
  matches: (el: CssNode) => boolean;
  specificity: number;
  /** Its place in the stylesheets: of two equal rules the later one wins */
  order: number;
  declarations: Declarations;
}

/** Rules by what their last part names (.class, #id or tag), so an element is only tried against rules that may fit it */
type RuleIndex = Map<string, Rule[]>;

const PLAIN: ElementLook = { size: 1, bold: false, italic: false, caps: false, inset: false };
const USED = /^(font|font-size|font-weight|font-style|font-variant|font-variant-caps|vertical-align|top|text-align|margin|margin-left|border|border-(top|right|bottom|left)|border-(style|width)|border-(top|right|bottom|left)-(style|width))$/;
const HEADING_SIZES: Record<string, number> = { h1: 2, h2: 1.5, h3: 1.17, h4: 1, h5: 0.83, h6: 0.67 };
const ITALIC_TAGS = new Set(['i', 'em', 'cite', 'dfn', 'var']);
const BOLD_TAGS = new Set(['b', 'strong', 'th']);
// A table's own lines aren't a box around a quote, and the page's margins aren't a quote's
const NO_BOX = new Set(['html', 'body', 'table', 'tbody', 'thead', 'tr', 'td', 'th', 'span', 'a', 'img', 'hr']);
const SIZE_NAMES: Record<string, number> = { 'xx-small': 0.6, 'x-small': 0.75, small: 0.89, medium: 1, large: 1.2, 'x-large': 1.5, 'xx-large': 2 };
const SIDES = ['top', 'right', 'bottom', 'left'];
const LINE_STYLE = /\b(solid|double|dashed|dotted|ridge|groove|inset|outset)\b/;

function readDeclarations(body: string): Declarations {
  const out: Declarations = {};
  for (const part of body.split(';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).replace(/!\s*important/i, '').trim().toLowerCase();
    if (!value || !USED.test(name)) continue;
    // A later shorthand also sets what it covers: border after border-left
    if (name === 'border' || name === 'margin' || name === 'font') for (const key of Object.keys(out)) if (key.startsWith(`${name}-`) && key !== 'font-variant-caps') delete out[key];
    out[name] = value;
  }
  return out;
}

const forScreens = (query: string) => /^\s*(only\s+)?(all|screen)?\s*$/i.test(query);

/** A stylesheet's rules as selector and declarations, with those of @media blocks for any screen */
export function readRules(css: string): { selector: string; body: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--|-->/g, '');
  const rules: { selector: string; body: string }[] = [];
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at);
    if (open < 0) break;
    let depth = 1;
    let end = open + 1;
    while (end < text.length && depth > 0) {
      if (text[end] === '{') depth++;
      else if (text[end] === '}') depth--;
      end++;
    }
    // What ends in ; before the selector is @import, @charset or @namespace
    const selector = text.slice(at, open).split(';').pop()!.trim();
    const body = text.slice(open + 1, depth === 0 ? end - 1 : end);
    if (/^@media/i.test(selector)) {
      if (selector.slice(6).split(',').some(forScreens)) rules.push(...readRules(body));
    } else if (selector && !selector.startsWith('@')) rules.push({ selector, body });
    at = end;
  }
  return rules;
}

function specificityOf(selector: Selector[]): number {
  let score = 0;
  for (const token of selector) {
    if (token.type === 'attribute') score += token.name === 'id' && token.action === 'equals' ? 10000 : 100;
    else if (token.type === 'pseudo') score += 100;
    else if (token.type === 'tag') score += 1;
  }
  return score;
}

/** What an element must have to match: the class, id or tag of the selector's last part */
function indexKey(selector: Selector[]): string {
  let key = '*';
  for (let i = selector.length - 1; i >= 0; i--) {
    const token = selector[i];
    if (token.type === 'attribute' && token.name === 'class' && token.action === 'element') return `.${token.value}`;
    if (token.type === 'attribute' && token.name === 'id' && token.action === 'equals') return `#${token.value}`;
    if (token.type === 'tag') key = token.name.toLowerCase();
    if (['descendant', 'child', 'adjacent', 'sibling', 'parent', 'column-combinator'].includes(token.type)) break;
  }
  return key;
}

function addRules(index: RuleIndex, css: string) {
  let order = 0;
  for (const { selector, body } of readRules(css)) {
    const declarations = readDeclarations(body);
    if (Object.keys(declarations).length === 0) continue;
    let parsed: Selector[][];
    try {
      parsed = parseSelector(selector);
    } catch {
      continue;
    }
    for (const one of parsed) {
      // ::first-letter and its likes style a part of the text, not the element
      if (one.some((t) => t.type === 'pseudo-element' || (t.type === 'pseudo' && /^(before|after|first-letter|first-line|hover|active|focus|visited)$/.test(t.name)))) continue;
      let matches: Rule['matches'];
      try {
        matches = compile([one] as never) as unknown as Rule['matches'];
      } catch {
        continue;
      }
      const key = indexKey(one);
      const rules = index.get(key) ?? [];
      rules.push({ matches, specificity: specificityOf(one), order: order++, declarations });
      index.set(key, rules);
    }
  }
}

/** A length in ems of plain text; `em` is the size it's relative to */
function lengthOf(value: string | undefined, em: number): number | undefined {
  const m = /^(-?[\d.]+)(em|rem|ex|px|pt|%)?$/.exec(value ?? '');
  if (!m) return undefined;
  const n = parseFloat(m[1]);
  switch (m[2]) {
    case 'em': return n * em;
    case 'ex': return (n * em) / 2;
    case 'rem': return n;
    case 'px': return n / 16;
    case 'pt': return n / 12;
    // Of the page's width, about 25 ems
    case '%': return n / 4;
    default: return n === 0 ? 0 : undefined;
  }
}

function fontSizeOf(value: string, parent: number): number {
  if (value in SIZE_NAMES) return SIZE_NAMES[value];
  if (value === 'larger') return parent * 1.2;
  if (value === 'smaller') return parent / 1.2;
  if (/^[\d.]+%$/.test(value)) return (parseFloat(value) / 100) * parent;
  return lengthOf(value, parent) || parent;
}

/** The value of one side in a shorthand like margin: 1em 2em */
function sideValue(value: string | undefined, side: number): string | undefined {
  if (!value) return undefined;
  const parts = value.split(/\s+/);
  return [parts[0], parts[1] ?? parts[0], parts[2] ?? parts[0], parts[3] ?? parts[1] ?? parts[0]][side];
}

/** Whether a line shows on all four sides */
function hasBorder(d: Declarations): boolean {
  return SIDES.every((side, i) => {
    const line = d[`border-${side}`] ?? d.border ?? '';
    const style = d[`border-${side}-style`] ?? sideValue(d['border-style'], i) ?? line;
    const width = d[`border-${side}-width`] ?? sideValue(d['border-width'], i) ?? line;
    return LINE_STYLE.test(style) && !/(^|\s)0([a-z%]*)(\s|$)/.test(width);
  });
}

function lookOf(tag: string, d: Declarations, attribs: Record<string, string>, parent: ElementLook, el: object): ElementLook {
  const look: ElementLook = { ...parent };
  if (HEADING_SIZES[tag]) {
    look.size = parent.size * HEADING_SIZES[tag];
    look.bold = true;
  }
  if (BOLD_TAGS.has(tag)) look.bold = true;
  if (ITALIC_TAGS.has(tag)) look.italic = true;
  if (tag === 'small') look.size = parent.size / 1.2;
  if (tag === 'big') look.size = parent.size * 1.2;

  if (d.font && d.font !== 'inherit') {
    look.bold = /\b(bold|bolder|[6-9]00)\b/.test(d.font);
    look.italic = /\b(italic|oblique)\b/.test(d.font);
    look.caps = /\bsmall-caps\b/.test(d.font);
    const size = /(?:^|\s)([\d.]+(?:em|rem|px|pt|%)|(?:xx?-)?(?:small|large)|medium)(?=[\s/])/.exec(d.font)?.[1];
    if (size) look.size = fontSizeOf(size, parent.size);
  }
  if (d['font-size'] && d['font-size'] !== 'inherit') look.size = fontSizeOf(d['font-size'], parent.size);
  if (d['font-weight'] && d['font-weight'] !== 'inherit') look.bold = /^(bold|bolder|[6-9]00)$/.test(d['font-weight']);
  if (d['font-style'] && d['font-style'] !== 'inherit') look.italic = /^(italic|oblique)/.test(d['font-style']);
  const variant = d['font-variant-caps'] ?? d['font-variant'];
  if (variant && variant !== 'inherit') look.caps = /small-caps/.test(variant);

  // A table cell's vertical-align: top raises nothing
  const vertical = d['vertical-align'];
  if (vertical === 'super' || ((tag === 'a' || tag === 'span' || tag === 'sup') && (/^(top|text-top)$/.test(vertical ?? '') || /^0*\.?0*[1-9][\d.]*(em|ex|px|pt|%)$/.test(vertical ?? '') || /^-0*\.?0*[1-9]/.test(d.top ?? '')))) look.raised = true;

  const align = d['text-align'] ?? (tag === 'center' ? 'center' : attribs.align?.toLowerCase());
  if (align && align !== 'inherit') look.align = align === 'center' ? 'center' : align === 'right' || align === 'end' ? 'right' : undefined;

  if (!look.box && !NO_BOX.has(tag) && hasBorder(d)) look.box = el;
  if (tag === 'blockquote') look.inset = true;
  else if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'aside') {
    const left = lengthOf(d['margin-left'] ?? sideValue(d.margin, 3), look.size);
    if (left !== undefined && left >= 1) look.inset = true;
  }
  return look;
}

/** Reads a book's files' looks; its stylesheets are read once for all the files that link them */
export function lookFinder(read: (path: string) => string | undefined, resolve: (base: string, href: string) => string) {
  const sheets = new Map<string, string>();
  // A sheet's text with the sheets it imports before it
  const sheetText = (path: string): string => {
    const known = sheets.get(path);
    if (known !== undefined) return known;
    sheets.set(path, '');
    const css = read(path) ?? '';
    const imported = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?/gi)].map((m) => sheetText(resolve(path, m[1])));
    const text = [...imported, css].join('\n');
    sheets.set(path, text);
    return text;
  };
  const indexes = new Map<string, RuleIndex>();

  return (path: string, xhtml: string): LookReader => {
    const elements: CssNode[] = [];
    const css: string[] = [];
    const walk = (node: CssNode) => {
      if (node.attribs) {
        elements.push(node);
        const tag = localTag(node);
        if (tag === 'link' && /stylesheet/i.test(node.attribs.rel ?? '') && !/alternate/i.test(node.attribs.rel) && node.attribs.href) css.push(sheetText(resolve(path, node.attribs.href)));
        if (tag === 'style') css.push((node.children ?? []).map((c) => c.data ?? '').join(''));
      }
      for (const child of node.children ?? []) walk(child);
    };
    // Parsed as xhtmlParagraphs does, so the elements come in the same order
    walk(parseDocument(xhtml, { decodeEntities: true, xmlMode: false, recognizeSelfClosing: true }) as unknown as CssNode);

    const all = css.join('\n');
    let index = indexes.get(all);
    if (!index) {
      index = new Map();
      addRules(index, all);
      indexes.set(all, index);
    }
    const rules = index;

    const declarationsOf = (el: CssNode): Declarations => {
      const attribs = el.attribs ?? {};
      const keys = ['*', localTag(el), el.name ?? '', ...(attribs.class ?? '').split(/\s+/).filter(Boolean).map((c) => `.${c}`), ...(attribs.id ? [`#${attribs.id}`] : [])];
      const found = [...new Set(keys)].flatMap((key) => rules.get(key) ?? []).filter((rule) => rule.matches(el));
      found.sort((a, b) => a.specificity - b.specificity || a.order - b.order);
      const out: Declarations = {};
      for (const declarations of [...found.map((rule) => rule.declarations), readDeclarations(attribs.style ?? '')]) {
        for (const short of ['border', 'margin', 'font']) if (declarations[short]) for (const key of Object.keys(out)) if (key.startsWith(`${short}-`)) delete out[key];
        Object.assign(out, declarations);
      }
      return out;
    };

    const looks = new Map<CssNode, ElementLook>();
    const lookAt = (el: CssNode | null | undefined): ElementLook => {
      if (!el?.attribs) return PLAIN;
      let look = looks.get(el);
      if (!look) {
        look = lookOf(localTag(el), declarationsOf(el), el.attribs, lookAt(el.parent), el);
        looks.set(el, look);
      }
      return look;
    };
    return (i) => lookAt(elements[i]);
  };
}

const localTag = (node: CssNode) => {
  const name = (node.name ?? '').toLowerCase();
  return name.slice(name.indexOf(':') + 1);
};
