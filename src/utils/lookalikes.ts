import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { mergeWordEntries } from './wordForms';

// Some lyrics sites hide Cyrillic letters that look like Latin ones in their text, e.g. "tragе" with a Cyrillic е.
// They make the line look romanized and the word a different one, so they're turned back into Latin letters (LYR-273)
const LOOKALIKES: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S',
};
const CYRILLIC = /[\u0400-\u04FF]/;

/** Only a word that mixes Latin letters with Cyrillic look-alikes changes, so Russian and other lyrics stay */
function fixWord(word: string): string {
  if (!CYRILLIC.test(word) || !/\p{Script=Latin}/u.test(word)) return word;
  const letters = [...word];
  if (letters.some((c) => CYRILLIC.test(c) && !LOOKALIKES[c])) return word;
  return letters.map((c) => LOOKALIKES[c] ?? c).join('');
}

export const hasCyrillic = (text: string) => CYRILLIC.test(text);

/** Every text in a saved song or word, keys included (line notes are keyed by the line). Unchanged parts stay as they are */
export function fixLookalikes<T>(value: T): T {
  if (typeof value === 'string') {
    return (CYRILLIC.test(value) ? value.replace(/[\p{L}\p{M}]+/gu, fixWord) : value) as T;
  }
  if (Array.isArray(value)) {
    const next = value.map(fixLookalikes);
    return (next.some((item, i) => item !== value[i]) ? next : value) as T;
  }
  if (!value || typeof value !== 'object') return value;
  let changed = false;
  const entries = Object.entries(value).map(([key, item]) => {
    const next = [fixLookalikes(key), fixLookalikes(item)] as const;
    if (next[0] !== key || next[1] !== item) changed = true;
    return next;
  });
  return (changed ? Object.fromEntries(entries) : value) as T;
}

/** Saved words with their look-alikes fixed; one that becomes a word already saved is merged into it */
export function fixWordLookalikes(words: WordEntry[]): WordEntry[] {
  const keyOf = (w: WordEntry) => `${languageKey(w.language)}\u0000${w.word}`;
  const fixed = words.map((w) => fixLookalikes(w));
  const clean = new Map<string, WordEntry>();
  words.forEach((w, i) => { if (fixed[i].word === w.word) clean.set(keyOf(w), fixed[i]); });
  const replaced = new Map<string, WordEntry>();
  const gone = new Map<string, string>();
  words.forEach((w, i) => {
    if (fixed[i].word === w.word) return;
    const key = keyOf(fixed[i]);
    const keep = clean.get(key);
    if (!keep) {
      clean.set(key, fixed[i]);
      return;
    }
    const merged = mergeWordEntries(keep, fixed[i]);
    clean.set(key, merged);
    replaced.set(keep.id, merged);
    gone.set(w.id, keep.id);
  });
  return fixed
    .filter((w) => !gone.has(w.id))
    .map((w) => {
      const next = replaced.get(w.id) ?? w;
      return next.baseId && gone.has(next.baseId) ? { ...next, baseId: gone.get(next.baseId) } : next;
    });
}
