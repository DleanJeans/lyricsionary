/**
 * Rules that belong to one language live in a folder (or file) of their own under src/languages, e.g.
 * src/languages/german. Shared code asks those files instead of checking for a language itself, and every
 * check goes through isLanguage, so "de", "DE", "de-AT" and "German" all count as German everywhere.
 */
import { languageKey } from '../constants/languages';

/** Whether a song or word language, given as a name or code (German, de, de-AT), is the named language */
export function isLanguage(language: string | null | undefined, name: string): boolean {
  const trimmed = language?.trim();
  return !!trimmed && languageKey(trimmed) === name.toLowerCase();
}

/** Whether any of a song's languages is the named language, e.g. hasLanguage(['fr', 'de'], 'German') */
export function hasLanguage(languages: readonly (string | null | undefined)[] | null | undefined, name: string): boolean {
  return !!languages?.some((language) => isLanguage(language, name));
}
