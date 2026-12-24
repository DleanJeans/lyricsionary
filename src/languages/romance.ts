import { hasLanguage, isLanguage } from '.';
import { getPortugueseVerb, PORTUGUESE_CONTRACTIONS } from './portuguese';
import { getSpanishVerb, SPANISH_CONTRACTIONS } from './spanish';

// Rules a few Romance languages share; what's only one language's is in its own file

const CONTRACTIONS: Record<'spanish' | 'portuguese', Record<string, string>> = {
  spanish: SPANISH_CONTRACTIONS,
  portuguese: PORTUGUESE_CONTRACTIONS,
};

function songLanguage(languages?: readonly string[]): 'spanish' | 'portuguese' | null {
  if (hasLanguage(languages, 'Spanish')) return 'spanish';
  if (hasLanguage(languages, 'Portuguese')) return 'portuguese';
  return null;
}

/**
 * The word a Spanish or Portuguese word with attached pronouns, or a preposition joined to an article,
 * is about: di for dímelo, amo for amo-te, de for del or do; null for other words and languages.
 * `loose` also takes apart forms that ordinary words share, like amarte, for a lookup that falls back
 * to the whole word. `contractions: false` leaves ao, do, na and the like as they are.
 */
export function getRomanceBaseWord(
  word: string,
  languages?: readonly string[],
  { loose = false, contractions = true } = {}
): string | null {
  const language = songLanguage(languages);
  if (!language) return null;
  // A contraction like ao is a word of its own to select, save and count; it's only taken apart when
  // `contractions` is on, as a fallback for a lookup
  const contraction = contractions ? CONTRACTIONS[language][word.toLowerCase()] : undefined;
  if (contraction) return contraction;
  return language === 'spanish' ? getSpanishVerb(word, { loose }) : getPortugueseVerb(word);
}

/** Whether a language (as a song or word language name or code) elides word starts, e.g. French j'ai, Italian dell'umanità */
export function isElidingLanguage(language?: string): boolean {
  return isLanguage(language, 'French') || isLanguage(language, 'Italian');
}
