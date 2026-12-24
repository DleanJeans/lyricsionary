import { accentedAlphabet } from '../../utils/regex';
import { isGermanLanguage } from '.';

// German shortened forms that drop an "e" before n/m: hab'n -> haben, unser'm -> unserem
// Any apostrophe: straight, curly (\u2018 \u2019), prime, modifier letter, grave or acute accent
const anyApostrophe = `['\u2018\u2019\u2032\u02BC\u0060\u00B4]`;
export const germanShortenedSuffixRegex = new RegExp(`^([${accentedAlphabet}]{2,})${anyApostrophe}([nm])$`);
// German words with a clitic "es": geht's -> geht (es), gibt's -> gibt (es)
export const germanCliticEsRegex = new RegExp(`^([${accentedAlphabet}]{2,})${anyApostrophe}s$`);
// German words that drop a final "e": hab' -> habe
export const germanTrailingElisionRegex = new RegExp(`^[${accentedAlphabet}]{2,}${anyApostrophe}$`);

/**
 * Expand a German shortened word to its full form, or null if it isn't one.
 * - "hab'n" -> "haben", "befrei'n" -> "befreien", "unser'm" -> "unserem"
 * - "hab'" -> "habe" (only when the language is German, since French/Italian elide prefixes like "l'")
 * - "geht's" -> "geht", the word an "'s" (es) leans on (German only, since English uses it too)
 */
export function getGermanExpandedForm(word: string, language?: string): string | null {
  const suffixMatch = word.match(germanShortenedSuffixRegex);
  if (suffixMatch) {
    return `${suffixMatch[1]}e${suffixMatch[2]}`;
  }
  if (language && isGermanLanguage([language])) {
    if (germanTrailingElisionRegex.test(word)) return `${word.slice(0, -1)}e`;
    const clitic = word.match(germanCliticEsRegex);
    if (clitic) return clitic[1];
  }
  return null;
}

/**
 * Full forms to look a German word up as when Wiktionary has no entry for it as written, most likely
 * first: kaufe and kaufen for kauf', with its ending dropped, or finde for find, written without the -e
 * (finde -> /ˈfɪndə/, so find takes /fɪnt/). Empty for any other word.
 */
export function germanFullForms(word: string): string[] {
  // erklär'n -> erklären, geh‘n -> gehen, unser’m -> unserem
  const suffix = word.match(germanShortenedSuffixRegex);
  if (suffix) return [`${suffix[1]}e${suffix[2]}`];
  if (germanTrailingElisionRegex.test(word)) {
    const stem = word.slice(0, -1);
    return [`${stem}e`, `${stem}en`];
  }
  if (/^\p{L}{2,}$/u.test(word) && !/e$/i.test(word)) return [`${word}e`];
  return [];
}
