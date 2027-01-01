import type { WordEntry } from '../types';
import { findDefinitionHighlight, pickDefinition, withWordForms } from './definitionHighlight';
import type { WiktionaryDefinition } from './wiktionary';
import { peekSynonyms } from './meaningSynonyms';
import { onlySmallWords } from './meaningInTranslation';

/** Whether a line's translation doesn't have the word's saved meaning, so another may fit it better: only then are Wiktionary's any use */
export function wantsFittingMeaning(entry: WordEntry, ctx: { definition?: string } | null | undefined, translation: string | undefined): boolean {
  if (!translation) return false;
  const saved = ctx?.definition || entry.contexts.find((c) => c.definition)?.definition;
  return !saved || !findDefinitionHighlight(translation, withWordForms([saved]));
}

/**
 * The meaning above a saved word that fits its line's translation, when the saved one isn't in it, e.g. auch
 * saved as "even" in "I think you are, too" shows "too", like Look Up fills it in. Picks among the saved
 * meanings and Wiktionary's (`wiktionary`, once read); null keeps the saved one. A small word like "the" never
 * replaces a saved meaning (onlySmallWords, LYR-676). Learn's lyrics and Look Up's
 * context cards both use it.
 */
export function fittingMeaning(
  entry: WordEntry,
  ctx: { definition?: string } | null | undefined,
  translation: string | undefined,
  wiktionary: WiktionaryDefinition[] = []
): string | null {
  if (!translation || !wantsFittingMeaning(entry, ctx, translation)) return null;
  const saved = ctx?.definition || entry.contexts.find((c) => c.definition)?.definition;
  const candidates = [
    ...entry.contexts.filter((c) => c.definition).map((c) => ({ text: c.definition!, partOfSpeech: c.partOfSpeech ?? '' })),
    ...(entry.definitions ?? []).map((d) => ({ text: d.text, partOfSpeech: '' })),
    ...wiktionary,
  ] as Parameters<typeof pickDefinition>[0];
  const unique = new Set(candidates.map((d) => d.text));
  // The kept synonyms of the meanings, for a translation that has none of them (LYR-561)
  const synonyms = peekSynonyms(candidates, entry.language);
  if (unique.size + synonyms.length < 2) return null;
  const picked = pickDefinition(candidates, translation, synonyms);
  return picked && picked !== saved && !(saved && onlySmallWords(picked)) ? picked : null;
}

