import type { BookPlace } from '../../types';
import { matchSentences, type ParagraphPair } from './align';
import { bookLineIndex } from './place';

/**
 * The sentence of the version beside a book that says the same as a sentence of the book (LYR-237): the
 * context's translation in Word Details, in place of DeepL, and the sentences to pick from when it's wrong.
 */

/** A sentence of the version beside: its paragraph and its place in it, in the chapter paired with the book's */
export interface BesideRef {
  p: number;
  s: number;
}

/** For each sentence of the book (by bookLineIndex), the version's sentences that say it, where the match is sure */
export function besideMatches(rows: ParagraphPair[], paragraphs: string[][], besideParagraphs: string[][], ratio: number): Map<number, BesideRef[]> {
  const map = new Map<number, BesideRef[]>();
  for (const row of rows) {
    if (!row.a.length || !row.b.length) continue;
    const ours = row.a.flatMap((p) => (paragraphs[p] ?? []).map((_, s) => ({ p, s })));
    const theirs = row.b.flatMap((p) => (besideParagraphs[p] ?? []).map((_, s) => ({ p, s })));
    const matched = matchSentences(
      ours.map(({ p, s }) => paragraphs[p][s]),
      theirs.map(({ p, s }) => besideParagraphs[p][s]),
      ratio,
    );
    matched.forEach((ks, i) => {
      if (ks) map.set(bookLineIndex(ours[i].p, ours[i].s), ks.map((k) => theirs[k]));
    });
  }
  return map;
}

/**
 * With the translation blurred, the version's sentences to show ("paragraph.sentence"): the ones that say the
 * selected sentence, or, where no match is sure, the whole of the paragraphs paired with its paragraph
 */
export function revealedSentences(line: number | null, refs: BesideRef[], rows: ParagraphPair[], besideParagraphs: string[][]): Set<string> {
  if (line === null) return new Set();
  if (refs.length) return new Set(refs.map(({ p, s }) => `${p}.${s}`));
  const row = rows.find((r) => r.a.includes(Math.floor(line / 1000)));
  return new Set((row?.b ?? []).flatMap((p) => (besideParagraphs[p] ?? []).map((_, s) => `${p}.${s}`)));
}

/** The text of the version's sentences, joined */
export const besideText = (refs: BesideRef[], besideParagraphs: string[][]): string =>
  refs.map(({ p, s }) => besideParagraphs[p]?.[s] ?? '').filter(Boolean).join(' ');

/** One paragraph of the version, as the sentence picker lists it */
export interface BesideChoice {
  paragraph: number;
  sentences: string[];
}

/**
 * The version's paragraphs to pick a sentence from for a paragraph of the book: the ones paired with it, and
 * one before and after. A paragraph the version doesn't have takes the nearest paired ones.
 */
export function besideChoices(rows: ParagraphPair[], paragraph: number, besideParagraphs: string[][]): BesideChoice[] {
  if (!besideParagraphs.length) return [];
  const at = rows.findIndex((row) => row.a.includes(paragraph));
  let paired: number[] = at >= 0 ? rows[at].b : [];
  for (let d = 1; !paired.length && at >= 0 && d < rows.length; d++) {
    const near = [...(rows[at - d]?.b ?? []), ...(rows[at + d]?.b ?? [])];
    if (near.length) paired = near;
  }
  if (!paired.length) paired = [Math.min(paragraph, besideParagraphs.length - 1)];
  const from = Math.max(0, Math.min(...paired) - 1);
  const to = Math.min(besideParagraphs.length - 1, Math.max(...paired) + 1);
  const out: BesideChoice[] = [];
  for (let p = from; p <= to; p++) if (besideParagraphs[p]?.length) out.push({ paragraph: p, sentences: besideParagraphs[p] });
  return out;
}

const sameRef = (a: BesideRef, b: BesideRef) => a.p === b.p && a.s === b.s;

/**
 * The picker's selection after a tap: a sentence next to the picked run joins it, an end of the run lets go,
 * any other sentence starts again from itself, so the pick is always sentences in a row
 */
export function togglePicked(picked: BesideRef[], tapped: BesideRef, choices: BesideChoice[]): BesideRef[] {
  const order = choices.flatMap((c) => c.sentences.map((_, s) => ({ p: c.paragraph, s })));
  const index = (r: BesideRef) => order.findIndex((o) => sameRef(o, r));
  const run = picked.map(index).filter((i) => i >= 0).sort((x, y) => x - y);
  const i = index(tapped);
  if (i < 0) return picked;
  if (!run.length) return [tapped];
  const first = run[0];
  const last = run[run.length - 1];
  if (run.includes(i)) {
    if (i === first) return run.slice(1).map((k) => order[k]);
    if (i === last) return run.slice(0, -1).map((k) => order[k]);
    return [tapped];
  }
  if (i === first - 1) return [tapped, ...run.map((k) => order[k])];
  if (i === last + 1) return [...run.map((k) => order[k]), tapped];
  return [tapped];
}

/** Where a picked sentence is kept: the book, the version and the sentence's place */
export const pickKey = (bookId: string, versionId: string, at: BookPlace): string => `${bookId}>${versionId}@${at.chapter}.${at.paragraph}.${at.sentence}`;

/** A saved word's contexts with a book context's translation set to a picked sentence; the same list when none is that context */
export function withContextTranslation<C extends { context: string; bookId?: string; bookAt?: BookPlace; occurrence?: number; translation?: string }>(
  contexts: C[],
  match: { context: string; bookId?: string; bookAt?: BookPlace; occurrence?: number },
  text: string,
): C[] {
  const same = (c: C) =>
    !!match.bookId &&
    c.bookId === match.bookId &&
    c.context === match.context &&
    (c.occurrence || 1) === (match.occurrence || 1) &&
    c.bookAt?.chapter === match.bookAt?.chapter &&
    c.bookAt?.paragraph === match.bookAt?.paragraph &&
    c.bookAt?.sentence === match.bookAt?.sentence;
  if (!contexts.some((c) => same(c) && c.translation !== text)) return contexts;
  return contexts.map((c) => (same(c) ? { ...c, translation: text } : c));
}

/** The sentences a translation is made of, so the picker opens with them ticked */
export function refsOfText(text: string | undefined, choices: BesideChoice[]): BesideRef[] {
  const t = text?.trim();
  if (!t) return [];
  const order = choices.flatMap((c) => c.sentences.map((sentence, s) => ({ ref: { p: c.paragraph, s }, sentence: sentence.trim() })));
  for (let i = 0; i < order.length; i++) {
    let joined = '';
    for (let j = i; j < order.length; j++) {
      joined = joined ? `${joined} ${order[j].sentence}` : order[j].sentence;
      if (joined === t) return order.slice(i, j + 1).map((o) => o.ref);
      if (joined.length >= t.length) break;
    }
  }
  return [];
}

export const pickedText = (picked: BesideRef[], choices: BesideChoice[]): string =>
  picked
    .map(({ p, s }) => choices.find((c) => c.paragraph === p)?.sentences[s] ?? '')
    .filter(Boolean)
    .join(' ');

/** Where a sentence of the version sits: "paragraph.sentence" */
export const refKey = ({ p, s }: BesideRef): string => `${p}.${s}`;

/**
 * Ranges found in the version's sentences joined with spaces (as besideText joins them), split back onto each
 * sentence, so the reader can mark the selected word's meaning where the version's text is drawn (LYR-237)
 */
export function spreadRanges(refs: BesideRef[], besideParagraphs: string[][], ranges: Array<[number, number]>): Map<string, Array<[number, number]>> {
  const out = new Map<string, Array<[number, number]>>();
  let start = 0;
  for (const ref of refs) {
    const sentence = besideParagraphs[ref.p]?.[ref.s] ?? '';
    if (!sentence) continue;
    const end = start + sentence.length;
    const mine = ranges
      .filter(([a, b]) => a < end && b > start)
      .map(([a, b]): [number, number] => [Math.max(a, start) - start, Math.min(b, end) - start]);
    if (mine.length) out.set(refKey(ref), mine);
    start = end + 1;
  }
  return out;
}

/** A sentence cut into plain and marked pieces, in order */
export function markedPieces(text: string, ranges: Array<[number, number]> | undefined): { text: string; marked: boolean }[] {
  if (!ranges?.length) return [{ text, marked: false }];
  const out: { text: string; marked: boolean }[] = [];
  let at = 0;
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    if (a > at) out.push({ text: text.slice(at, a), marked: false });
    if (b > Math.max(a, at)) out.push({ text: text.slice(Math.max(a, at), b), marked: true });
    at = Math.max(at, b);
  }
  if (at < text.length) out.push({ text: text.slice(at), marked: false });
  return out;
}
