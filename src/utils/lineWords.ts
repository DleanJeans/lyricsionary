import type { WordEntry } from '../types';

/** Whether a saved word is the same but for its link to a base form */
function onlyLinkDiffers(a: WordEntry, b: WordEntry): boolean {
  const { baseId: _a, noAutoBase: _aa, ...x } = a;
  const { baseId: _b, noAutoBase: _bb, ...y } = b;
  const keys = Object.keys(x) as (keyof typeof x)[];
  return keys.length === Object.keys(y).length && keys.every((key) => x[key] === y[key]);
}

let seen: WordEntry[] = [];
let held: WordEntry[] = seen;

/**
 * The saved words for drawing lyric lines, which don't show base forms: setting or removing one (LYR-398) gives the
 * same list as before, so no line is drawn or read again for it. Don't read `baseId` off these words, it can be old.
 */
export function lineWordsOf(words: WordEntry[]): WordEntry[] {
  if (words === seen) return held;
  const before = seen;
  seen = words;
  if (words.length !== before.length || !words.every((w, i) => w === before[i] || onlyLinkDiffers(w, before[i]))) held = words;
  return held;
}
