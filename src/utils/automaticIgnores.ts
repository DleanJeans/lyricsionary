import { languageKey } from '../constants/languages';
import { isLanguage } from '../languages';
import type { WordEntry } from '../types';
import { cleanLyricWord, isLyricWord, splitLyricTokens } from './cleanLyrics';
import { makeKnownListChecker, type KnownLists } from './knownList';
import { vocabList } from './vocabTest';
import { spellingsOf } from './wordForms';

/**
 * Names, and words of a language the user knows (English in German or French lyrics), are ignored without being
 * asked to (LYR-641). Worked out from the word itself, never saved, so a better guess applies to every song at
 * once. A word both languages have, like Hand or kind, isn't ignored, nor is one that's saved or on the known
 * list; unignoring one keeps it (`kept` in the store's ignored words).
 */

declare const require: (id: string) => any;

interface KnownWordsData {
  keep: Record<string, Record<string, string>>;
  drop: Record<string, Record<string, string>>;
  names: string;
  notNames: Record<string, string>;
  russian: string;
}

/** What the guesses depend on, from the settings and the store; nothing is ignored until `languagesFor` is set */
interface Env {
  /** The languages known by someone learning `language`: native ones, and the one it's translated into */
  languagesFor?: (language: string) => string[];
  /** Whether a language is being learned, so its words are left alone in a song that's partly in it */
  isLearning: (language: string) => boolean;
  words: WordEntry[];
  knownLists: KnownLists;
}
let env: Env = { isLearning: () => false, words: [], knownLists: {} };
let version = 0;

export function setAutomaticIgnoreEnv(next: Partial<Env>): void {
  env = { ...env, ...next };
  // The words and lists are asked about each time; the languages change what's kept below
  if ('languagesFor' in next || 'isLearning' in next) {
    version++;
    guesses.clear();
    lines.clear();
  }
}
/** Goes up when the known languages change, for counts that are kept */
export const automaticIgnoresVersion = () => version;

/** Where a word is: the song's languages, the word's own first, and the line when it's a lyric line */
export interface WordPlace {
  languages?: string[];
  line?: string | null;
}

const kept = new Map<string, Set<string>>();
function setOf(key: string, words: () => Iterable<string>): Set<string> {
  let set = kept.get(key);
  if (!set) kept.set(key, (set = new Set(words())));
  return set;
}
let loaded: KnownWordsData | undefined;
const data = (): KnownWordsData => (loaded ??= require('../data/knownWords.json') as KnownWordsData);
const split = (words: string | undefined) => (words ? words.split(' ') : []);

const fold = (word: string) => word.trim().toLowerCase().replace(/[\u2019\u02bc]/g, "'").replace(/ё/g, 'е');
const listed = (language: string): Set<string> => setOf(`list ${language}`, () => (vocabList(language)?.words ?? []).map(fold));
const hasData = (language: string) => language in data().notNames;

const LATIN = /^[\p{Script=Latin}'-]+$/u;
// Languages with no word list that aren't written in Latin letters, where a Latin word isn't theirs
const OTHER_SCRIPT = new Set([
  'russian', 'ukrainian', 'bulgarian', 'serbian', 'greek', 'korean', 'japanese', 'chinese', 'mandarin', 'cantonese',
  'arabic', 'hebrew', 'persian', 'hindi', 'bengali', 'tamil', 'thai', 'georgian', 'armenian',
]);
const ENGLISH_SHORT = /^(?:i'(?:m|d|ll|ve)|(?:you|we|they|he|she|it|that|there|who|what)'(?:re|ve|ll|d|s)|[a-z]+n't)$/;

/** Whether `word` (folded) in lyrics in `language` is a word of `known` and not one of `language` too */
function isForeign(word: string, language: string, known: string): boolean {
  if (word.length < 2 || known === language || !vocabList(known)) return false;
  if (isLanguage(known, 'English') && (hasData(language) || OTHER_SCRIPT.has(language)) && ENGLISH_SHORT.test(word)) return true;
  if (word.includes('-')) {
    const parts = word.split('-').filter(Boolean);
    return parts.length > 1 && parts.every((part) => isForeign(part, language, known));
  }
  if (isLanguage(known, 'English') && word.length > 3) {
    if (word.endsWith("'s")) return isForeign(word.slice(0, -2), language, known);
    // lovin' and lovin, for loving
    if (/in'?$/.test(word) && !listed(language).has(word) && !listed(known).has(word)) return isForeign(`${word.replace(/'$/, '')}g`, language, known);
  }
  if (!listed(known).has(word)) return false;
  if (hasData(language)) {
    const which = listed(language).has(word) ? 'drop' : 'keep';
    const has = setOf(`${which} ${language} ${known}`, () => split(data()[which][language][known])).has(word);
    return which === 'drop' ? has : !has;
  }
  return OTHER_SCRIPT.has(language) && LATIN.test(word);
}

/** Whether `word` (folded) is a name of a person or place, and not a word of `language` too (Rose, Wolf) */
function isName(word: string, language: string): boolean {
  const names = setOf('names', () => split(data().names));
  const isPlainName = (w: string) => names.has(w) && !setOf(`notNames ${language}`, () => split(data().notNames[language])).has(w);
  if (hasData(language)) {
    if (isPlainName(word)) return true;
    // d'Anna, l'Amérique
    const start = word.lastIndexOf("'");
    if (start > 0 && word.length - start > 3 && isPlainName(word.slice(start + 1))) return true;
    // Annas, Peter's
    const owner = /^(.{3,}?)'?s$/.exec(word)?.[1];
    return !!owner && (isLanguage(language, 'German') || word.includes("'")) && isPlainName(owner);
  }
  if (isLanguage(language, 'Russian') && setOf('russian', () => split(data().russian)).has(word)) return true;
  return OTHER_SCRIPT.has(language) && names.has(word);
}

const known = (language: string): string[] => (env.languagesFor?.(language) ?? []).map(languageKey);

const guesses = new Map<string, boolean>();
function guess(word: string, language: string, languages: string[]): boolean {
  const key = `${languages.join()}\u0000${word}`;
  let answer = guesses.get(key);
  if (answer === undefined) {
    if (guesses.size > 50000) guesses.clear();
    answer = isName(word, language) ||
      // In a song that's partly in a language being learned, that language's words are there to learn
      known(language).some((other) => !(languages.includes(other) && env.isLearning(other)) && isForeign(word, language, other));
    guesses.set(key, answer);
  }
  return answer;
}

const lines = new Map<string, boolean>();
/**
 * Whether a line of a song in `language` is all in a language the user knows, e.g. "I'm not the only one" in
 * German lyrics: no word that's only in the song's language, and at least two, and two in five, that can't be.
 * Then the words both have (not, so, in) are ignored there too.
 */
export function isKnownLanguageLine(line: string | null | undefined, songLanguages: string[] | undefined): boolean {
  if (!line || !env.languagesFor || !songLanguages?.length) return false;
  const languages = songLanguages.map(languageKey);
  const language = languages[0];
  if (!hasData(language)) return false;
  const key = `${languages.join()}\u0000${line}`;
  let answer = lines.get(key);
  if (answer === undefined) {
    if (lines.size > 20000) lines.clear();
    const tokens = splitLyricTokens(line);
    answer = known(language).some((other) => {
      if (languages.includes(other) && env.isLearning(other)) return false;
      let count = 0;
      let foreign = 0;
      for (const token of tokens) {
        const cleaned = cleanLyricWord(token);
        if (!cleaned || !isLyricWord(cleaned)) continue;
        const word = fold(cleaned);
        count++;
        if (isForeign(word, language, other)) foreign++;
        // Most lines stop here at their first word: every line of every song is asked about as they're counted
        else if (!listed(other).has(word) && !(isLanguage(other, 'English') && /^[iau]$/.test(word)) && !isName(word, language)) return false;
      }
      return count >= 3 && foreign >= 2 && foreign * 5 >= count * 2;
    });
    lines.set(key, answer);
  }
  return answer;
}

// The saved spellings by language, made again only when a word is saved, removed or respelled
let saved: { words: WordEntry[]; spellings: Set<string> } | null = null;
function isSaved(word: string, language: string): boolean {
  const words = env.words;
  if (saved?.words !== words) {
    const before = saved?.words;
    const same = before?.length === words.length &&
      words.every((w, i) => w === before[i] || (w.word === before[i].word && w.language === before[i].language && w.forms === before[i].forms));
    saved = same
      ? { words, spellings: saved!.spellings }
      : { words, spellings: new Set(words.flatMap((w) => spellingsOf(w).map((s) => `${languageKey(w.language)}\u0000${fold(s)}`))) };
  }
  return saved!.spellings.has(`${language}\u0000${word}`);
}

/** Whether every word in `language` is ignored in a song partly in it: one the user knows and isn't learning */
export function isKnownPart(language: string, languages: string[] | undefined): boolean {
  if (!languages || languages.length < 2 || env.isLearning(language)) return false;
  const key = languageKey(language);
  return languages.some((other) => languageKey(other) !== key && known(other).includes(key) && !(known(language).includes(languageKey(other)) && !env.isLearning(other)));
}

/** Whether a word of lyrics in `language` (name or code) is ignored without the user having done it */
export function isAutomaticallyIgnored(word: string, language: string, place?: WordPlace): boolean {
  if (!env.languagesFor || !word || /\s/.test(word.trim())) return false;
  const key = languageKey(language);
  const folded = fold(word);
  const languages = place?.languages?.length ? place.languages.map(languageKey) : [key];
  if (!guess(folded, key, languages) && !isKnownPart(language, place?.languages) &&
    !(place?.line && languages[0] === key && isKnownLanguageLine(place.line, place.languages ?? [language]))) return false;
  return !isSaved(folded, key) && !makeKnownListChecker(env.knownLists)(word, language);
}

/** Whether a word is one of a language the user knows, so it isn't looked up as the song's without a tap */
export const isKnownLanguageWord = (word: string, language: string): boolean =>
  !!env.languagesFor && known(language).some((other) => isForeign(fold(word), languageKey(language), other));
