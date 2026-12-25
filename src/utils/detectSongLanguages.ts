import { getLanguageNameFromCode, NO_LANGUAGE } from '../constants/languages';
import type { WordEntry } from '../types';
import { cleanLyricWord, isLyricWord, splitLyricTokens } from './cleanLyrics';
import { guessSongLanguage } from './guessSongLanguage';
import { ctxForWords } from './lineLanguage';

// A language needs this many of the lyrics' different words saved in it, and this share of them, so the few
// words an English song spells like saved French ones (me, on, son) name no language
const MIN_SAVED = 5;
const MIN_SHARE = 0.25;
// A second language of a mixed song needs this share in words the first language doesn't have saved
const MIN_OTHER_SHARE = 0.15;

/** The lyrics' languages by which saved words they have, the main one first; empty when it isn't clear */
function savedWordLanguages(lyrics: string, words: WordEntry[]): string[] {
  const lyricWords = new Set<string>();
  for (const token of splitLyricTokens(lyrics)) {
    const word = cleanLyricWord(token);
    if (word && isLyricWord(word)) lyricWords.add(word);
  }
  const languages = new Set(words.map((w) => getLanguageNameFromCode(w.language) ?? w.language));
  const ctxFor = ctxForWords(words);
  const found = [...languages]
    .filter((language) => !!language && language.toLowerCase() !== NO_LANGUAGE)
    .map((language) => {
      const ctx = ctxFor([language]);
      return { language, saved: new Set([...lyricWords].filter((word) => ctx.findSavedEntry(word))) };
    });
  // A word saved in several languages counts in part for each
  const sharedBy = new Map<string, number>();
  for (const { saved } of found) for (const word of saved) sharedBy.set(word, (sharedBy.get(word) ?? 0) + 1);
  const scored = found
    .map((f) => ({ ...f, score: [...f.saved].reduce((sum, word) => sum + 1 / sharedBy.get(word)!, 0) }))
    .sort((a, b) => b.score - a.score);
  const clear = (count: number, share: number) => count >= MIN_SAVED && count >= lyricWords.size * share;
  const [main, ...others] = scored;
  // Two languages with the same score, e.g. lyrics made of words both have, name neither
  if (!main || !clear(main.saved.size, MIN_SHARE) || others[0]?.score === main.score) return [];
  const taken = new Set(main.saved);
  const result = [main.language];
  for (const other of others) {
    const own = [...other.saved].filter((word) => !taken.has(word));
    if (!clear(own.length, MIN_OTHER_SHARE)) continue;
    result.push(other.language);
    own.forEach((word) => taken.add(word));
  }
  return result;
}

/**
 * A new song's original languages when its lyrics page didn't say: by the saved words the lyrics have, or by
 * their common words when too few are saved. Empty when it isn't clear.
 */
export function detectSongLanguages(lyrics: string, words: WordEntry[]): string[] {
  const saved = savedWordLanguages(lyrics, words);
  const common = guessSongLanguage(lyrics);
  // Common words that clearly say another language win: an English song may share spellings with saved French words
  if (common && !saved.includes(common)) return [common];
  return saved;
}
