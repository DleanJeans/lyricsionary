import { isGermanLanguage } from '.';
import { checkWiktionaryWords } from '../../utils/wiktionary';

/** Whether a typed answer must start with a capital: a German noun, or when its type is unknown a word saved capitalized */
export function mustCapitalize(entry: { word: string; language: string; contexts: { partOfSpeech?: string }[] }): boolean {
  if (!isGermanLanguage([entry.language])) return false;
  // A word saved in lowercase (jetzt, even if one of its entries is a noun) is asked as written
  if (/^\p{Ll}/u.test(entry.word.trim())) return false;
  const types = entry.contexts.map((c) => c.partOfSpeech).filter(Boolean);
  if (types.length) return types.includes('noun');
  return /^\p{Lu}/u.test(entry.word.trim());
}

/**
 * The noun a lowercase German word was probably meant to be (traum -> Traum): only when Wiktionary has no German
 * word as written but has one capitalized. Null otherwise, and when offline
 */
export async function findCapitalizedNoun(word: string, language?: string): Promise<string | null> {
  const typed = word.trim();
  if (!isGermanLanguage([language]) || !/^\p{Ll}[\p{L}-]+$/u.test(typed)) return null;
  const noun = typed[0].toUpperCase() + typed.slice(1);
  const found = await checkWiktionaryWords([typed, noun], 'German');
  return found && !found.get(typed)?.word && found.get(noun)?.word ? noun : null;
}
