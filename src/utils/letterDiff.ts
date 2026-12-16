/**
 * A typed answer lined up letter by letter with the word it should have been, like a git diff, for
 * the answered card of a typing quiz: which letters were right, missing, extra, wrong, swapped, or
 * right but for their accent or case.
 */

export type LetterOp =
  /** Typed as it should be */
  | { t: 'eq'; a: string; b: string }
  /** The right letter with another accent or case, e.g. e for é */
  | { t: 'acc'; a: string; b: string }
  /** Another letter typed in its place */
  | { t: 'sub'; a: string; b: string }
  /** Two letters typed the other way round, e.g. ue for eu */
  | { t: 'swp'; a: string; b: string }
  /** Left out */
  | { t: 'ins'; b: string }
  /** Typed but not in the word */
  | { t: 'del'; a: string };

const base = (c: string) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Each letter of a text, keeping a letter and its accent marks together */
const letters = (text: string) => Array.from(text.normalize('NFC'));

/** Lines up what was typed (a) with the answer (b) at the fewest changes (optimal string alignment) */
export function letterDiff(typed: string, answer: string): LetterOp[] {
  const A = letters(typed);
  const B = letters(answer);
  const n = A.length;
  const m = B.length;
  const cost = (x: string, y: string) => (x === y ? 0 : base(x) === base(y) ? 0.4 : 1);
  const swapped = (i: number, j: number) => i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1] && A[i - 1] !== A[i - 2];
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost(A[i - 1], B[j - 1]));
      if (swapped(i, j)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  const ops: LetterOp[] = [];
  let i = n;
  let j = m;
  const near = (x: number, y: number) => Math.abs(x - y) < 1e-9;
  while (i > 0 || j > 0) {
    if (swapped(i, j) && near(d[i][j], d[i - 2][j - 2] + 1)) {
      ops.push({ t: 'swp', a: A[i - 2] + A[i - 1], b: B[j - 2] + B[j - 1] });
      i -= 2;
      j -= 2;
    } else if (i > 0 && j > 0 && near(d[i][j], d[i - 1][j - 1] + cost(A[i - 1], B[j - 1]))) {
      const c = cost(A[i - 1], B[j - 1]);
      ops.push({ t: c === 0 ? 'eq' : c < 1 ? 'acc' : 'sub', a: A[i - 1], b: B[j - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || near(d[i][j], d[i][j - 1] + 1))) {
      ops.push({ t: 'ins', b: B[j - 1] });
      j--;
    } else {
      ops.push({ t: 'del', a: A[i - 1] });
      i--;
    }
  }
  return ops.reverse();
}

/**
 * The diff of a slip worth showing letter by letter, or null when what was typed is too far off
 * (fewer than half the answer's letters line up), where a letter diff would just be noise.
 */
export function slipDiff(typed: string, answer: string): LetterOp[] | null {
  const t = typed.trim();
  if (!t || !answer) return null;
  const ops = letterDiff(t, answer);
  const kept = ops.reduce((n, o) => n + (o.t === 'eq' || o.t === 'acc' ? 1 : o.t === 'swp' ? 2 : 0), 0);
  const total = letters(answer).filter((c) => c.trim()).length;
  return kept * 2 >= total ? ops : null;
}
