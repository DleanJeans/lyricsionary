import type { BookChapter } from '../../types';

/**
 * Pairs two versions of a book (LYR-217), e.g. an original and its translation, so the reader can show them
 * side by side: chapters in order (skipping a chapter only one version has, like a title page), then paragraphs
 * by length inside each chapter pair with the Gale and Church method (a paragraph may match two, or none), then
 * sentences one to one only where it is sure. Worked out when the reader opens, so nothing is stored on the device
 * (a chapter's rows are only remembered while its text is loaded, LYR-308).
 */

/** One row of the reader: paragraphs of the open book (a) and of the version beside it (b) that say the same */
export interface ParagraphPair {
  a: number[];
  b: number[];
  /** The sentences pair one to one (same count, lengths in line), so the row can show sentence, translation, … */
  lines: boolean;
}

const paragraphLength = (sentences: string[]) => sentences.reduce((sum, s) => sum + s.length, 0) + Math.max(0, sentences.length - 1);
const chapterLength = (chapter: BookChapter) => chapter.paragraphs.reduce((sum, p) => sum + paragraphLength(p), 0);

/** How long the version's text runs for each letter of the book's, e.g. about 0.9 for German into English */
export function textRatio(a: BookChapter[], b: BookChapter[]): number {
  const la = a.reduce((sum, c) => sum + chapterLength(c), 0);
  const lb = b.reduce((sum, c) => sum + chapterLength(c), 0);
  return la > 0 && lb > 0 ? lb / la : 1;
}

// Standard normal distribution, by Abramowitz and Stegun 7.1.26
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

// Gale and Church (1993): how far apart two lengths are, given the usual ratio and spread of a translation
const VARIANCE = 6.8;
function lengthCost(la: number, lb: number, ratio: number): number {
  if (la === 0 && lb === 0) return 0;
  const mean = (la + lb / ratio) / 2;
  const z = (ratio * la - lb) / Math.sqrt(VARIANCE * mean);
  const p = Math.max(1e-12, 2 * (1 - normalCdf(Math.abs(z))));
  return -Math.log(p);
}

// How often each kind of match comes up (paragraphs of the open book : of the version)
const PARAGRAPH_MOVES: [number, number, number][] = [
  [1, 1, -Math.log(0.89)],
  [1, 0, -Math.log(0.005)],
  [0, 1, -Math.log(0.005)],
  [2, 1, -Math.log(0.045)],
  [1, 2, -Math.log(0.045)],
  [2, 2, -Math.log(0.011)],
];

/**
 * Lowest-cost path through an n by m grid, kept to a band around the diagonal so a long chapter stays quick.
 * Returns the steps taken, as [moves along a, moves along b], from the start.
 */
function alignPath(
  n: number,
  m: number,
  moves: [number, number, number][],
  stepCost: (i: number, j: number, da: number, db: number) => number,
): [number, number][] {
  const band = Math.max(50, Math.abs(n - m) + 50);
  const lo = (i: number) => Math.max(0, Math.round((i * m) / Math.max(1, n)) - band);
  const hi = (i: number) => Math.min(m, Math.round((i * m) / Math.max(1, n)) + band);
  const cost: Float64Array[] = [];
  const back: Int8Array[] = [];
  const starts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const from = lo(i);
    const row = new Float64Array(hi(i) - from + 1).fill(Infinity);
    const rowBack = new Int8Array(row.length).fill(-1);
    cost.push(row);
    back.push(rowBack);
    starts.push(from);
    for (let c = 0; c < row.length; c++) {
      const j = from + c;
      if (i === 0 && j === 0) {
        row[0] = 0;
        continue;
      }
      let best = Infinity;
      for (let k = 0; k < moves.length; k++) {
        const move = moves[k];
        const da = move[0];
        const db = move[1];
        if (da > i || db > j) continue;
        // Outside the band reads undefined
        const at = j - db - starts[i - da];
        const reach = (at >= 0 && at < cost[i - da].length ? cost[i - da][at] : Infinity) + move[2];
        // A step never costs less than nothing, so a move already dearer than the best needn't be measured
        if (reach >= best) continue;
        const total = reach + stepCost(i, j, da, db);
        if (total < best) {
          best = total;
          row[c] = total;
          rowBack[c] = k;
        }
      }
    }
  }
  const steps: [number, number][] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const k = j >= lo(i) && j <= hi(i) ? back[i][j - lo(i)] : -1;
    // Off the band (shouldn't happen): finish with single steps
    const [da, db] = k >= 0 ? moves[k] : i > 0 ? [1, 0] : [0, 1];
    steps.push([da, db]);
    i -= da;
    j -= db;
  }
  return steps.reverse();
}

/** Whether a paragraph pair's sentences pair one to one: the same count, and each pair's lengths near the usual ratio */
export function sentencesPair(a: string[], b: string[], ratio: number): boolean {
  if (!a.length || a.length !== b.length) return false;
  return a.every((sentence, i) => {
    const la = sentence.length;
    const lb = b[i].length;
    if (!la || !lb) return false;
    const r = lb / (la * ratio);
    // Short sentences ("Yes.", "Er schwieg.") vary more by nature
    const slack = Math.min(la, lb) < 25 ? 3 : 1.8;
    return r <= slack && r >= 1 / slack;
  });
}

// How often each kind of sentence match comes up inside a paragraph pair (sentences of the book : of the version)
const SENTENCE_MOVES: [number, number, number][] = [
  [1, 1, -Math.log(0.89)],
  [1, 0, -Math.log(0.01)],
  [0, 1, -Math.log(0.01)],
  [2, 1, -Math.log(0.045)],
  [1, 2, -Math.log(0.045)],
];

// A match is kept when lengths this far apart turn up at least this often in a translation
const SURE_MATCH = 0.1;

/**
 * Which sentences of the version say each sentence of the book, inside one paragraph pair (LYR-237): one to one,
 * one to two or two to one, by length (Gale and Church). A sentence gets null where no match is sure, e.g. one
 * the version left out, or lengths too far apart.
 */
export function matchSentences(a: string[], b: string[], ratio = 1): (number[] | null)[] {
  const out: (number[] | null)[] = a.map(() => null);
  if (!a.length || !b.length) return out;
  if (sentencesPair(a, b, ratio)) return a.map((_, i) => [i]);
  const sum = (list: string[], end: number, count: number) => {
    let total = 0;
    for (let k = end - count; k < end; k++) total += list[k].length;
    return total + Math.max(0, count - 1);
  };
  const steps = alignPath(a.length, b.length, SENTENCE_MOVES, (i, j, da, db) => lengthCost(sum(a, i, da), sum(b, j, db), ratio));
  let i = 0;
  let j = 0;
  for (const [da, db] of steps) {
    if (da && db) {
      const sure = Math.exp(-lengthCost(sum(a, i + da, da), sum(b, j + db, db), ratio)) >= SURE_MATCH;
      const theirs = Array.from({ length: db }, (_, k) => j + k);
      if (sure) for (let k = 0; k < da; k++) out[i + k] = theirs;
    }
    i += da;
    j += db;
  }
  return out;
}

/**
 * Pairs a chapter's paragraphs with the version's chapter. Every paragraph of both shows up once, in order;
 * a paragraph only one version has gets a row with nothing on the other side.
 */
export function alignParagraphs(a: string[][], b: string[][], ratio = 1): ParagraphPair[] {
  const la = a.map(paragraphLength);
  const lb = b.map(paragraphLength);
  // Running totals, so a run of paragraphs is measured without adding it up each time
  const totals = (lengths: number[]) => lengths.reduce((out, l) => (out.push(out[out.length - 1] + l), out), [0]);
  const ta = totals(la);
  const tb = totals(lb);
  const steps = alignPath(a.length, b.length, PARAGRAPH_MOVES, (i, j, da, db) => lengthCost(ta[i] - ta[i - da], tb[j] - tb[j - db], ratio));
  const rows: ParagraphPair[] = [];
  let i = 0;
  let j = 0;
  for (const [da, db] of steps) {
    const ra = Array.from({ length: da }, (_, k) => i + k);
    const rb = Array.from({ length: db }, (_, k) => j + k);
    const sa = ra.flatMap((p) => a[p]);
    const sb = rb.flatMap((p) => b[p]);
    rows.push({ a: ra, b: rb, lines: sentencesPair(sa, sb, ratio) });
    i += da;
    j += db;
  }
  return rows;
}

// A long chapter takes a while to pair (LYR-308), so its rows are kept as long as the two texts are loaded
const keptRows = new WeakMap<string[][], WeakMap<string[][], { ratio: number; rows: ParagraphPair[] }>>();

/** alignParagraphs, worked out once for each pair of chapters */
export function pairedRows(a: string[][], b: string[][], ratio = 1): ParagraphPair[] {
  let byB = keptRows.get(a);
  if (!byB) keptRows.set(a, (byB = new WeakMap()));
  const kept = byB.get(b);
  if (kept?.ratio === ratio) return kept.rows;
  const rows = alignParagraphs(a, b, ratio);
  byB.set(b, { ratio, rows });
  return rows;
}

// Long enough after a chapter change for the page to be drawn first
const AHEAD_DELAY = 500;

/**
 * Pairs the next and previous chapters while the reader is on this one, so turning to them doesn't wait.
 * One chapter at a time, leaving the page free in between. Returns what stops it.
 */
export function pairAhead(a: BookChapter[], b: BookChapter[], chapterPairs: (number | null)[], chapter: number, ratio: number): () => void {
  const queue = [chapter + 1, chapter - 1];
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    const c = queue.shift()!;
    const other = chapterPairs[c];
    const mine = a[c]?.paragraphs;
    const theirs = other == null ? undefined : b[other]?.paragraphs;
    if (mine && theirs?.length) pairedRows(mine, theirs, ratio);
    if (queue.length) timer = setTimeout(next, AHEAD_DELAY);
  };
  timer = setTimeout(next, AHEAD_DELAY);
  return () => clearTimeout(timer);
}

// Chapters are long, so lengths are compared as a ratio (a translation runs 10 to 20% longer or shorter)
const CHAPTER_MOVES: [number, number, number][] = [
  [1, 1, 0],
  [1, 0, 2],
  [0, 1, 2],
];

/**
 * Which chapter of the version goes with each chapter of the book, in order; null for a chapter the version
 * doesn't have. A short extra chapter (a title page, contents) is skipped readily, a long one only when the
 * lengths around it show it has no pair.
 */
export function pairChapters(a: BookChapter[], b: BookChapter[]): (number | null)[] {
  const la = a.map(chapterLength);
  const lb = b.map(chapterLength);
  const totalA = la.reduce((s, l) => s + l, 0) || 1;
  const totalB = lb.reduce((s, l) => s + l, 0) || 1;
  const ratio = totalB / totalA;
  const steps = alignPath(a.length, b.length, CHAPTER_MOVES, (i, j, da, db) => {
    if (da && db) {
      const off = Math.log((lb[j - 1] + 50) / ((la[i - 1] + 50) * ratio));
      return (off * off) / (2 * 0.3 * 0.3);
    }
    // Skipping a chapter costs more the more of the book it holds
    return da ? 40 * (la[i - 1] / totalA) : 40 * (lb[j - 1] / totalB);
  });
  const map: (number | null)[] = new Array(a.length).fill(null);
  let i = 0;
  let j = 0;
  for (const [da, db] of steps) {
    if (da && db) map[i] = j;
    i += da;
    j += db;
  }
  return map;
}

/** For each paragraph of the open book, the row it is in */
export function rowOfParagraph(rows: ParagraphPair[], paragraphCount: number): number[] {
  const out = new Array<number>(paragraphCount).fill(0);
  rows.forEach((row, r) => {
    for (const p of row.a) out[p] = r;
  });
  return out;
}

/** The reader's rows for a chapter with no version beside it: one paragraph each */
export const singleRows = (count: number): ParagraphPair[] => Array.from({ length: count }, (_, p) => ({ a: [p], b: [], lines: false }));
