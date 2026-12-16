import { meaningMatchScore } from './meaningInTranslation';

/**
 * Which of a song's languages a word of a mixed line is in, told by its meanings: the language whose
 * Wiktionary meanings show up in the line's English translation (LYR-13). In "Ma tu sei l'isola sur
 * laquelle je veux m'échouer" ("But you are the island on which I want to run aground"), ma is Italian
 * "but", not French "my", and isola is Italian "island" (French has no isola).
 *
 * Learn reads the meanings from Wiktionary (noteMeanings) for words the common words and spellings don't
 * tell apart; lineLanguage.ts reads them here without waiting.
 */

// Each word's meanings in a language, by language and lowercase spelling; an empty list when it has none there
const meanings = new Map<string, string[]>();
let version = 0;
const listeners = new Set<() => void>();

const keyOf = (word: string, language: string) => `${language.toLowerCase()}\u0000${word.toLowerCase()}`;

/** The word looked up for a lyric word: isola for l'isola, échouer for m'échouer */
export const meaningLookupWord = (word: string): string => word.replace(/^\p{L}{1,3}['’](?=\p{L}{2})/u, '');

/** The word's meanings in the language: undefined when they haven't been read yet */
export const knownMeanings = (word: string, language: string): string[] | undefined => meanings.get(keyOf(meaningLookupWord(word), language));

/** Keeps a word's meanings in a language (none when Wiktionary has no such word in it) */
export function noteMeanings(word: string, language: string, texts: string[]): void {
  const key = keyOf(meaningLookupWord(word), language);
  const kept = meanings.get(key);
  if (kept && kept.length === texts.length && kept.every((t, i) => t === texts[i])) return;
  meanings.set(key, texts);
  version++;
  listeners.forEach((listener) => listener());
}

/** Goes up each time a word's meanings are kept, so lines worked out before are worked out again */
export const meaningsVersion = (): number => version;

/** Calls back when meanings are kept; returns the way to stop */
export function subscribeMeanings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets every kept meaning (tests) */
export function clearMeanings(): void {
  meanings.clear();
  version++;
}

/**
 * The index of the one language among `languages` whose meanings of the word are in the translation,
 * or -1: when none or several are, or one language's meanings aren't read yet
 */
export function translationLanguageIndex(word: string, languages: string[], translation: string | undefined): number {
  if (!translation?.trim() || languages.length < 2) return -1;
  let found = -1;
  for (let i = 0; i < languages.length; i++) {
    const texts = knownMeanings(word, languages[i]);
    if (!texts) return -1;
    if (!texts.some((text) => meaningMatchScore(text, translation) >= 2)) continue;
    if (found >= 0) return -1;
    found = i;
  }
  return found;
}
