import { definitionFound } from './definitionHighlight';
import { peekSynonyms } from './meaningSynonyms';
import { isCapitalized } from './wordTransform';
import { getWiktionaryDefinitions, type WiktionaryDefinition } from './wiktionary';

// A capital is all that sets a word opening a line apart from the lowercase one
export const opensLine = (line: string | null | undefined, word: string) =>
  !!line && line.replace(/^[^\p{L}\p{N}]+/u, '').startsWith(word);

// e.g. Lange's page has nothing but the surname
const onlyNames = (definitions: WiktionaryDefinition[]) =>
  definitions.length > 0 && definitions.every((d) => /\b(?:surname|given name)\b/i.test(d.description ?? d.text));

const sameMeanings = (a: WiktionaryDefinition[], b: WiktionaryDefinition[]) =>
  a.map((d) => d.text).join('\u0000') === b.map((d) => d.text).join('\u0000');

/**
 * Which spelling of a capitalized word its line means, by the line's translation (LYR-673): Lange in "Lange
 * Nächte" (long nights) is lange, not the surname its capitalized page has. `written` are the meanings found
 * for the word as written. `spelling` is 'lower' for the lowercase word (its meanings in `lower`), 'written'
 * when only the capitalized one is in the translation, e.g. Liebe, and null when the translation doesn't tell.
 * In the middle of a line a word stays as written unless only the lowercase one fits; opening one, where
 * any word is capitalized, it's lowercase unless only the capitalized one fits.
 */
export async function lineSpelling(
  word: string,
  language: string,
  written: WiktionaryDefinition[],
  translation: string | undefined,
  atStart: boolean
): Promise<{ spelling: 'written' | 'lower' | null; lower: WiktionaryDefinition[] }> {
  const none = { spelling: null, lower: [] };
  if (!isCapitalized(word) || /\s/.test(word)) return none;
  const fits = (definitions: WiktionaryDefinition[]) =>
    !!definitionFound(definitions, translation, peekSynonyms(definitions, language));
  const writtenFits = fits(written);
  // Nothing more to ask Wiktionary
  if (writtenFits && !atStart) return { spelling: 'written', lower: [] };
  if (!translation && !(atStart && onlyNames(written))) return none;
  const lower = (await getWiktionaryDefinitions(word.toLowerCase(), language).catch(() => null)) ?? [];
  // The same when the capitalized word has no entry of its own
  if (!lower.length || sameMeanings(lower, written)) return none;
  const lowerFits = fits(lower);
  if (lowerFits && !writtenFits) return { spelling: 'lower', lower };
  if (writtenFits && !lowerFits) return { spelling: 'written', lower };
  return atStart && (lowerFits || onlyNames(written)) ? { spelling: 'lower', lower } : { spelling: null, lower };
}
