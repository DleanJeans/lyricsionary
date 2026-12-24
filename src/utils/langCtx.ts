import { hasLanguage } from '../languages';
import { isRtlLanguage, isSameLanguage } from '../constants/languages';
import type { WordEntry } from '../types';
import { isGermanLanguage } from '../languages/german';
import { getKoreanStem, isKoreanLanguage } from '../languages/korean';
import { songWordIndex } from './lyricGaps';
import { getRomanceBaseWord } from '../languages/romance';
import { isStressLanguage } from '../languages/russian';
import { isSplitPhrase } from './splitPhrases';
import { phraseTogether } from './splitGap';
import { cleanLyricWord } from './cleanLyrics';
import { isCapitalizedWord, spellingsOf } from './wordForms';
import { germanTrailingElisionRegex } from '../languages/german/clipped';
import { getGermanExpandedForm } from '../languages/german/clipped';
import { hasHyphenatedPrefix, splitElisionParts } from './wordTransform';

/** What Learn looks up about a lyric word for one set of languages: a song's, or a line set to another language */
export type LangCtx = ReturnType<typeof buildLangCtx>;

export function buildLangCtx(words: WordEntry[], languages?: string[]) {
  // The first language's saved words come first: a line in a song in several languages is mostly in one of them
  const wordEntryIndex = songWordIndex(words, languages?.slice(0, 1));
  // A line that mixes the song's languages (Per te, je refuserai): a word the first language has no saved word
  // for is looked up in the song's other languages
  for (const other of languages?.slice(1) ?? []) {
    for (const [key, entry] of songWordIndex(words, [other])) if (!wordEntryIndex.has(key)) wordEntryIndex.set(key, entry);
  }
  // Saved phrases whose words sit apart in a line, e.g. hört … auf for aufhören
  const savedSplitPhrases = [...new Set([...new Set(wordEntryIndex.values())].flatMap((entry) => spellingsOf(entry).filter(isSplitPhrase)))];
  // Such a phrase saved with its words together too, e.g. komm vor beside komm … vor, is that one: it's what
  // Look Up saves, with the meaning it was given (LYR-79)
  preferTogether(wordEntryIndex);
  // German keeps nouns apart from the verbs and other words spelled like them: Leben and leben are two entries
  const exactEntries = new Map<string, WordEntry>();
  if (languages?.[0] && isGermanLanguage([languages[0]])) {
    const inLanguage = words.filter((w) => isSameLanguage(w.language, languages[0]));
    for (const entry of inLanguage) if (!exactEntries.has(entry.word)) exactEntries.set(entry.word, entry);
    // A word saved on its own comes before the same spelling merged into another word as a form
    for (const entry of inLanguage) for (const form of entry.forms ?? []) if (!exactEntries.has(form)) exactEntries.set(form, entry);
    preferTogether(exactEntries);
  }
  const isGermanFirst = exactEntries.size > 0;
  const findWordEntry = (candidate: string) => {
    const exact = exactEntries.get(candidate);
    if (exact) return exact;
    const entry = wordEntryIndex.get(candidate.toLowerCase());
    // A lowercase German word isn't a saved noun spelled like it: muss isn't Muss
    if (entry && isGermanFirst && !isCapitalizedWord(candidate) && isSameLanguage(entry.language, languages![0]) &&
      !spellingsOf(entry).some((s) => !isCapitalizedWord(s) && s.toLowerCase() === candidate.toLowerCase())) return undefined;
    return entry;
  };
  const hasFrenchLanguage = hasLanguage(languages, 'French');
  const hasItalianLanguage = hasLanguage(languages, 'Italian');
  const isGermanSong = isGermanLanguage(languages);
  const isKoreanSong = isKoreanLanguage(languages);
  const isStressSong = isStressLanguage(languages);
  // Arabic or Hebrew lyrics lay their words out from the right (I18nManager.isRTL is undefined on web)
  const isRtlSong = !!languages?.[0] && isRtlLanguage(languages[0]);
  // The saved word a lyric word stands for: itself, or else what its shortened form is about, e.g.
  // amour for l'amour, mélanger for mélan-mélanger, haben for hab'n
  const findSavedEntry = (cleanedWord: string): WordEntry | undefined => {
    const entry = findWordEntry(cleanedWord);
    if (entry) return entry;
    // A stuttered start, e.g. mélan-mélanger, but not a word joined to a pronoun like dis-moi
    if (hasFrenchLanguage && hasHyphenatedPrefix(cleanedWord)) {
      const hyphenIndex = cleanedWord.indexOf('-');
      const rest = cleanedWord.slice(hyphenIndex + 1);
      if (rest.toLowerCase().startsWith(cleanedWord.slice(0, hyphenIndex).toLowerCase())) {
        const withoutPrefix = findWordEntry(rest);
        if (withoutPrefix) return withoutPrefix;
      }
    }
    // (not for words written apart, or a saved ma' would pull the words after it into a phrase with it)
    if ((hasFrenchLanguage || hasItalianLanguage) && !/\s/.test(cleanedWord)) {
      // The last part with a saved word, e.g. aime in j't'aime
      const parts = splitElisionParts(cleanedWord) ?? [];
      const part = [...parts].reverse().map(findWordEntry).find(Boolean);
      if (part) return part;
    }
    // A Korean word without its particles, e.g. 너 for 너를
    const koreanStem = isKoreanSong ? getKoreanStem(cleanedWord, { loose: true }) : null;
    if (koreanStem) return findWordEntry(koreanStem);
    // A Spanish or Portuguese verb without its pronouns or a preposition without its article, e.g. di
    // for dímelo, amo for amo-te, de for del
    const romanceBase = getRomanceBaseWord(cleanedWord, languages, { loose: true, contractions: false });
    if (romanceBase) return findWordEntry(romanceBase);
    // A word with its ending dropped, e.g. kein' or kauf', is its own entry, not the saved keine or kaufe;
    // only an apostrophe before a final n or m (hab'n) or a leaning 's (geht's) stands for a saved full word
    const expanded = isGermanSong && !germanTrailingElisionRegex.test(cleanedWord) ? getGermanExpandedForm(cleanedWord, 'German') : null;
    return expanded ? findWordEntry(expanded) : undefined;
  };
  // The parts of a French or Italian word shown split, e.g. j' and ai for j'ai, selectable on their own
  const elidedStartsOf = (cleaned: string) =>
    (hasFrenchLanguage || hasItalianLanguage) && !/\s/.test(cleaned) && !findWordEntry(cleaned)
      ? (splitElisionParts(cleaned) ?? [])
      : [];
  // What picking a whole lyric word in Pick words picks: the word after the elided start, e.g. Amérique of
  // l'Amérique, or itself when it isn't shown split
  const pickTargetOf = (token: string) => elidedStartsOf(cleanLyricWord(token)).pop() ?? token;
  return {
    languages, wordEntryIndex, savedSplitPhrases, findWordEntry, findSavedEntry, elidedStartsOf, pickTargetOf,
    hasFrenchLanguage, hasItalianLanguage, isGermanSong, isKoreanSong, isStressSong, isRtlSong,
  };
}

/** A phrase whose words sit apart, e.g. komm … vor, stands for the one saved with its words together (komm vor), when both are saved */
function preferTogether(index: Map<string, WordEntry>) {
  for (const key of [...index.keys()]) {
    if (!isSplitPhrase(key)) continue;
    const together = index.get(phraseTogether(key));
    if (together) index.set(key, together);
  }
}
