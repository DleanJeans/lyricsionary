import { cachedText } from './cachedText';
import type { WiktionaryDefinition } from './wiktionary';
import { meanings, normalizePartOfSpeech, shownDefinition, type PartOfSpeech } from './partOfSpeech';

export interface SavedMeaning {
  /** Same for definitions that only differ in case, spacing or a verb's "to" */
  key: string;
  text: string;
  /** How many contexts use it */
  count: number;
}

export interface SuggestedMeaning {
  key: string;
  text: string;
  partOfSpeech?: PartOfSpeech;
  /** The first unsaved sentence whose translation seems to use it */
  unsavedKey?: string;
}

// Qualifiers such as "(colloquial)" don't make a meaning different
const withoutQualifiers = (text: string) => text.replace(/\([^)]*\)/g, ' ');

const parts = (text: string) => meanings(withoutQualifiers(text));

/** The key a context's definition is grouped under, or '' when it has none */
export const meaningKey = (definition: string | undefined): string => (definition ? keyOf(definition) : '');
const keyOf = cachedText((definition) => (definition.trim() ? parts(definition).join(';') : ''));

/**
 * The Meanings section of Word Details: the meanings the word's contexts use, most used first,
 * and the Wiktionary meanings none of them uses yet. A Wiktionary definition lists one sense's
 * synonyms, so a context using any of them covers it: "someone" saved hides "someone, somebody".
 */
export function wordMeanings(
  contexts: { definition?: string; partOfSpeech?: PartOfSpeech }[],
  suggestions: WiktionaryDefinition[] = [],
  /** The word's unsaved sentences, with the meaning each translation seems to use */
  unsaved: { key: string; guess?: string }[] = []
): { saved: SavedMeaning[]; suggested: SuggestedMeaning[] } {
  const byKey = new Map<string, SavedMeaning>();
  for (const { definition, partOfSpeech } of contexts) {
    const key = meaningKey(definition);
    if (!key) continue;
    const found = byKey.get(key);
    if (found) found.count++;
    else byKey.set(key, { key, text: shownDefinition(definition!.trim(), partOfSpeech), count: 1 });
  }
  const saved = [...byKey.values()].sort((a, b) => b.count - a.count);

  const used = new Set(saved.flatMap((m) => m.key.split(';')));
  const shown = new Set<string>();
  const suggested: SuggestedMeaning[] = [];
  for (const { text, partOfSpeech } of suggestions) {
    if (!text?.trim()) continue;
    const senses = parts(text);
    if (senses.length === 0 || senses.some((m) => used.has(m))) continue;
    const key = senses.join(';');
    if (shown.has(key)) continue;
    shown.add(key);
    const type = normalizePartOfSpeech(partOfSpeech);
    const unsavedKey = unsaved.find((u) => meaningKey(u.guess) === key)?.key;
    suggested.push({ key, text: shownDefinition(text.trim(), partOfSpeech), partOfSpeech: type, ...(unsavedKey ? { unsavedKey } : {}) });
  }
  return { saved, suggested };
}

/**
 * How the Meanings section shows the Wiktionary meanings no context uses, so they're on the page only once (LYR-629): not at
 * all while a context card is open, which has them itself; as one line that opens them while every card is folded; and in
 * full for a word with no card
 */
export type SuggestionList = 'hidden' | 'line' | 'full';
export const suggestionList = (cardOpen: boolean, hasCards: boolean): SuggestionList => (cardOpen ? 'hidden' : hasCards ? 'line' : 'full');

/** The Wiktionary meaning a context's definition is, of the same word type when several say the same. Undefined for one typed */
export function pickedSuggestion(
  suggestions: WiktionaryDefinition[],
  definition: string,
  partOfSpeech?: PartOfSpeech
): WiktionaryDefinition | undefined {
  const key = meaningKey(definition);
  if (!key) return undefined;
  const same = suggestions.filter((s) => s.text === definition || s.description === definition);
  const found = same.length ? same : suggestions.filter((s) => meaningKey(s.text) === key);
  return found.find((s) => normalizePartOfSpeech(s.partOfSpeech) === partOfSpeech) ?? found[0];
}
