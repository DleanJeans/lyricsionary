import { languageKey } from '../constants/languages';
import type { Alphabet } from '../languages/alphabets';
import type { WordEntry } from '../types';
import { formatIpa } from './ipaDisplay';

type Saved = Map<string, { ipa: string; meaning?: string }>;

/** The IPA and meaning of each saved word of a course's language, by the spelling dictionaries have it under */
export function savedAlphabetWords(alphabet: Alphabet, words: WordEntry[]): Saved {
  const byWord: Saved = new Map();
  for (const w of words) {
    if (languageKey(w.language) !== alphabet.id) continue;
    byWord.set(alphabet.spelling(w.word.toLowerCase()), { ipa: w.pronunciation, meaning: w.definitions?.[0]?.text ?? w.contexts?.find((c) => c.definition?.trim())?.definition });
  }
  return byWord;
}

/** What to show for a word: the saved word's IPA and meaning, else what was read from Wiktionary */
export function alphabetLookup(saved: Saved, spelled: string, found: { ipa: string; definition?: string } | undefined, showBrackets: boolean): { ipa?: string; meaning?: string } {
  const mine = saved.get(spelled);
  const ipa = mine?.ipa || found?.ipa;
  return { ipa: ipa ? formatIpa(ipa, showBrackets) : undefined, meaning: mine?.meaning ?? found?.definition };
}
