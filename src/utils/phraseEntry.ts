// The English Wiktionary entry of a phrase that has no page as written, e.g. maître-mot for maîtres mots
import { isLanguage } from '../languages';
import { getNativeSpellings } from './nativeWiktionary';
import { checkWiktionaryWords } from './wiktionary';
import { clippedFullForms } from './wordTransform';

/** Only French phrases are looked for this way; a split one (with an ellipsis) has no entry of its own */
export function isFrenchPhrase(word: string, language: string): boolean {
  return isLanguage(language, 'French') && /\S\s+\S/.test(word.trim()) && !word.includes('…');
}

/** The first of the titles English Wiktionary has as a word in the language */
async function firstEntry(titles: string[], language: string): Promise<string | undefined> {
  if (titles.length === 0) return undefined;
  const found = await checkWiktionaryWords(titles, language);
  return titles.find((title) => found?.get(title)?.word);
}

/**
 * First the shortcut, the phrase's singular or hyphenated spellings; when none has an entry, the way there
 * through French Wiktionary: the word the phrase is a form of and its other spellings
 */
async function findPhraseEntry(phrase: string, language: string): Promise<string | undefined> {
  const shortcut = await firstEntry(clippedFullForms(phrase, language), language);
  if (shortcut) return shortcut;
  const spellings = await getNativeSpellings(phrase, language);
  return firstEntry(spellings.filter((s) => s.toLowerCase() !== phrase.toLowerCase()), language);
}

/** The titles to look a word up as when Wiktionary has no page for it: a clipped word's full forms or a phrase's entry */
export async function fullFormsFor(word: string, language?: string): Promise<string[]> {
  if (!language || !isFrenchPhrase(word, language)) return clippedFullForms(word, language);
  const entry = await findPhraseEntry(word.trim(), language);
  return entry ? [entry] : [];
}
