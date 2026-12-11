import { isGermanLanguage } from '.';

/** Whether a typed answer must start with a capital: a German noun, or when its type is unknown a word saved capitalized */
export function mustCapitalize(entry: { word: string; language: string; contexts: { partOfSpeech?: string }[] }): boolean {
  if (!isGermanLanguage([entry.language])) return false;
  // A word saved in lowercase (jetzt, even if one of its entries is a noun) is asked as written
  if (/^\p{Ll}/u.test(entry.word.trim())) return false;
  const types = entry.contexts.map((c) => c.partOfSpeech).filter(Boolean);
  if (types.length) return types.includes('noun');
  return /^\p{Lu}/u.test(entry.word.trim());
}
