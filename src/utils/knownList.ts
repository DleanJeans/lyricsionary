import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { wordScore } from './skills';

/**
 * Words known at 100% kept as plain spellings, not saved words, e.g. thousands marked known from a
 * vocabulary test: no IPA, meaning or song context to keep, so they cost a word each. Learn shows them as
 * known, and tapping one there saves it as a real word at 100%. Keyed by languageKey, all lowercase.
 */
export type KnownLists = Record<string, string[]>;

/** Words added together, e.g. by one vocabulary test, so they can be taken back together */
export interface KnownBatch {
  id: string;
  language: string;
  at: number;
  words: string[];
  /** Where they came from, e.g. "Vocabulary test" or "Saved words with nothing else to them" */
  source: string;
}

/** A word as the lists keep it: lowercase, with a curly apostrophe made straight, e.g. j’ as j' */
export const knownListSpelling = (word: string) => word.toLowerCase().replace(/[\u2019\u02bc]/g, "'");

// One lookup per language, rebuilt when the lists change
let indexed: { lists: KnownLists; sets: Map<string, Set<string>> } | null = null;

function setsOf(lists: KnownLists): Map<string, Set<string>> {
  if (indexed?.lists !== lists) indexed = { lists, sets: new Map(Object.entries(lists).map(([key, words]) => [key, new Set(words)])) };
  return indexed.sets;
}

/** A checker for whether a word (any case) is on a language's known list */
export function makeKnownListChecker(lists: KnownLists): (word: string, language: string) => boolean {
  const sets = setsOf(lists);
  return (word, language) => !!sets.get(languageKey(language))?.has(knownListSpelling(word));
}

/** How many words a language's known list has */
export const knownListCount = (lists: KnownLists, language: string): number => lists[languageKey(language)]?.length ?? 0;

/** The lists with words added to a language, each once */
export function addToKnownList(lists: KnownLists, language: string, words: string[]): KnownLists {
  const key = languageKey(language);
  const current = lists[key] ?? [];
  const have = new Set(current);
  const added = words.map(knownListSpelling).filter((w) => !have.has(w) && (have.add(w), true));
  return added.length ? { ...lists, [key]: [...current, ...added] } : lists;
}

/** The lists without some words of a language */
export function removeFromKnownList(lists: KnownLists, language: string, words: string[]): KnownLists {
  const key = languageKey(language);
  const current = lists[key];
  if (!current) return lists;
  const drop = new Set(words.map(knownListSpelling));
  const kept = current.filter((w) => !drop.has(w));
  if (kept.length === current.length) return lists;
  const next = { ...lists };
  if (kept.length) next[key] = kept;
  else delete next[key];
  return next;
}

/**
 * A saved word at 100% with nothing of its own to keep: no IPA, meaning, song line, note, emoji or forms.
 * It's just as well a spelling on the known list.
 */
export function isBareKnownWord(entry: WordEntry, words: WordEntry[]): boolean {
  if (wordScore(entry) < 100) return false;
  if (/\s/.test(entry.word.trim())) return false;
  if (entry.pronunciation?.trim() || entry.pronunciationPT?.trim() || Object.keys(entry.formIpas ?? {}).length) return false;
  if (entry.note?.trim() || entry.emoji || entry.forms?.length || entry.baseId) return false;
  if ((entry.definitions ?? []).some((d) => d.text?.trim())) return false;
  if ((entry.contexts ?? []).some((c) => c.context?.trim() || c.definition?.trim() || c.ipa?.trim() || c.emoji || c.songId)) return false;
  // A word others are forms of keeps them together
  if (words.some((w) => w.baseId === entry.id)) return false;
  return true;
}

/**
 * Whether a word was marked known by one of a language's batches still kept, e.g. a vocabulary test:
 * a saved word that came off the list goes back on it when deleted
 */
export function isInKnownBatch(batches: KnownBatch[], word: string, language: string): boolean {
  const key = languageKey(language);
  const spelling = knownListSpelling(word);
  return batches.some((b) => b.language === key && b.words.includes(spelling));
}

/** The lists with the deleted words that came from a kept batch put back, so they show as known again */
export function relistDeletedWords(lists: KnownLists, batches: KnownBatch[], deleted: { word: string; language: string }[]): KnownLists {
  let next = lists;
  for (const { word, language } of deleted) {
    if (isInKnownBatch(batches, word, language)) next = addToKnownList(next, language, [word]);
  }
  return next;
}
