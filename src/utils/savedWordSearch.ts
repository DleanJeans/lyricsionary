import type { WordEntry } from '../types';
import { matchesSearch, sortBySearch } from './search';

/** The texts Words › Saved searches in: the word, its language, IPA, note, forms and meanings */
export function savedWordTexts(w: WordEntry): Array<string | undefined> {
  return [
    w.word,
    w.language,
    w.pronunciation,
    w.note,
    ...(w.forms ?? []),
    ...(w.definitions ?? []).map((d) => d.text),
    ...(w.contexts ?? []).map((c) => c.definition),
  ];
}

/**
 * Words › Saved's search: the words where any of those texts has the query, ignoring accents, the word
 * itself (or a form) matching best first. No query keeps the list as it is (the same array).
 */
export function searchSavedWords(words: WordEntry[], query: string): WordEntry[] {
  if (!query.trim()) return words;
  return sortBySearch(
    words.filter((w) => savedWordTexts(w).some((text) => matchesSearch(text, query))),
    query,
    (w) => [w.word, ...(w.forms ?? [])],
  );
}
