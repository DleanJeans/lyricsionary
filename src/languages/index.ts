/**
 * Rules that belong to one language live in a folder (or file) of their own under src/languages, e.g.
 * src/languages/german. Shared code asks those files instead of checking for a language itself, and every
 * check goes through isLanguage, so "de", "DE", "de-AT" and "German" all count as German everywhere.
 *
 * - german/: compounds, clipped words, separable verbs, IPA for forms Wiktionary has none for, ß, noun capitals
 * - french.ts: clipped words (d'jà), apostrophes inside words (aujourd'hui), silent endings
 * - spanish.ts, portuguese.ts: pronouns attached to verbs, contractions; Portuguese's BR and PT IPA
 * - italian.ts: final accents left out (gia for già)
 * - romance.ts: what several Romance languages share (elision in French and Italian)
 * - korean.ts: particles; russian.ts: stress marks (Ukrainian and Belarusian too); chinese.ts: traditional spellings
 *
 * Tables that list many languages side by side (accent keys, CEFR word counts, the common words that tell a
 * line's language) stay in one place each, and so do rules about a writing system rather than one language
 * (cjkWords, romanize).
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
