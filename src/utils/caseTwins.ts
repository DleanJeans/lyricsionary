import { languageKey } from '../constants/languages';
import { isGermanLanguage } from '../languages/german';
import type { WordEntry } from '../types';
import { wordScore } from './skills';
import { meaningsOf, mergeWordEntries, withCaseTwin } from './wordForms';

/**
 * German words saved twice with another case and the same meaning become one, e.g. er and a line-opening Er, both
 * "he" (LYR-207). The one with more progress keeps its id and skills; the word is spelled in lowercase unless it's a
 * noun, with the other spelling as a form. Words with another meaning stay apart: Leben "life" and leben "to live"
 */
export function mergeCaseTwins<T extends WordEntry>(words: T[]): { words: T[]; merged: number } {
  const groups = new Map<string, T[]>();
  for (const w of words) {
    if (!isGermanLanguage([w.language])) continue;
    const key = `${languageKey(w.language)}\u0000${w.word.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  const replaced = new Map<string, T>();
  const gone = new Map<string, string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    // Most progress first, then the earliest saved, so every device picks the same word to keep
    const ordered = [...group].sort(
      (a, b) => wordScore(b) - wordScore(a) || (a.savedAt ?? 0) - (b.savedAt ?? 0) || a.id.localeCompare(b.id)
    );
    const kept: T[] = [];
    for (const entry of ordered) {
      const meanings = new Set(meaningsOf(entry));
      const at = kept.findIndex((k) => k.word !== entry.word && meaningsOf(k).some((m) => meanings.has(m)));
      if (at < 0) {
        kept.push(entry);
        continue;
      }
      const keep = kept[at];
      const merged = mergeWordEntries(keep, entry);
      // Both spellings stay findable: the other case is a form, not dropped as mergeWordEntries does
      const spelled = withCaseTwin({ ...merged, forms: [...(keep.forms ?? []), ...(entry.forms ?? [])] }, entry.word, []);
      kept[at] = { ...keep, ...merged, word: spelled.word, forms: spelled.forms?.length ? spelled.forms : undefined };
      gone.set(entry.id, keep.id);
    }
    for (const k of kept) replaced.set(k.id, k);
  }
  if (!gone.size) return { words, merged: 0 };
  const result = words
    .filter((w) => !gone.has(w.id))
    .map((w) => {
      const next = replaced.get(w.id) ?? w;
      // A word linked as a form of a merged word now belongs to the word it went into
      return next.baseId && gone.has(next.baseId) ? { ...next, baseId: gone.get(next.baseId) } : next;
    });
  return { words: result, merged: gone.size };
}
