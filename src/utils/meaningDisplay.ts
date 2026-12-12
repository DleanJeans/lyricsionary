import type { WordEntry, WordContext } from '../types';
import { shownDefinition } from './partOfSpeech';
import { isSameLanguage } from '../constants/languages';

/** A meaning to show above a word in full, up to its first ; or , or ( e.g. "to be able to; can" -> "to be able to" */
export function shortMeaning(text: string): string {
  return text.split(/[;,(]/)[0].trim() || text.trim();
}

/** The meaning picked (or the one that fits the line's translation, when given) for the word in this line, else the first one saved */
export function meaningAbove(entry: WordEntry, ctx?: Pick<WordContext, 'definition' | 'partOfSpeech' | 'hideAbove'> | null, fitting?: string | null): string {
  if (ctx?.hideAbove) return '';
  const text = fitting
    || ctx?.definition
    || entry.contexts.find((c) => c.definition)?.definition
    || entry.definitions?.[0]?.text
    || '';
  // Saved verbs keep their "to"; it's hidden here like in Look Up
  return text ? shortMeaning(shownDefinition(text, ctx?.partOfSpeech)) : '';
}

/** The meaning of a wrong word that was picked or typed, when it's a saved word in the quiz's language (case ignored), else '' */
export function givenWordMeaning(given: string, language: string, words: WordEntry[]): string {
  const lower = given.trim().toLowerCase();
  if (!lower) return '';
  const saved = words.find((w) => w.word.toLowerCase() === lower && isSameLanguage(w.language, language));
  return saved ? meaningAbove(saved) : '';
}

/** The share of a split phrase's meaning shown above one of its words: with as many meaning words as phrase words each gets one ("feel like" -> feel, like), else the first word shows it all */
export function splitPhraseMeaning(meaning: string, part: number, partCount: number): string {
  const words = meaning.split(/\s+/).filter(Boolean);
  if (partCount > 1 && words.length === partCount) return words[part] ?? '';
  return part === 0 ? meaning : '';
}
