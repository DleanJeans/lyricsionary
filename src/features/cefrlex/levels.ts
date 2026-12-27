import { languageKey } from '../../constants/languages';
import { cleanLyricWord, isLyricWord, splitLyricTokens } from '../../utils/cleanLyrics';
import { splitElisionParts } from '../../utils/wordTransform';
import { CEFR_LEVELS, type CefrLevel } from '../../utils/cefr';

/**
 * A CEFRLex list (scripts/build-cefrlex.py): how often each base word comes up in textbooks of each level from
 * A1 (to C2, or C1 where the list stops there), the level where the list names one, and the base word of the other forms
 */
export interface LevelList {
  source: string;
  words: Record<string, number[]>;
  levels?: Record<string, number>;
  forms: Record<string, string>;
}

// The lists load when first asked for, not with the app
declare const require: (id: string) => LevelList;
const LISTS: Record<string, () => LevelList> = {
  french: () => require('./data/fr.json'),
  spanish: () => require('./data/es.json'),
  english: () => require('./data/en.json'),
};

const loaded = new Map<string, LevelList>();
/** Tests give a language a small list of their own */
export const setLevelList = (language: string, list: LevelList) => void loaded.set(languageKey(language), list);

export const hasLevels = (language: string) => languageKey(language) in LISTS;

export function levelList(language: string): LevelList | null {
  const key = languageKey(language);
  if (!loaded.has(key)) {
    if (!LISTS[key]) return null;
    loaded.set(key, LISTS[key]());
  }
  return loaded.get(key)!;
}

export interface WordLevelInfo {
  /** The base word the level is of */
  lemma: string;
  /** The list's own level for it (FLELex), else the first level whose textbooks use it */
  level: CefrLevel;
  given: boolean;
  /** How often textbooks of each level use it, from A1 */
  freqs: number[];
}

// The lists write cœur as coeur (scripts/build-cefrlex.py)
const normalize = (word: string) => word.trim().toLocaleLowerCase().replace(/’/g, "'").replace(/œ/g, 'oe');

function find(list: LevelList, spelling: string): WordLevelInfo | undefined {
  const own = Object.prototype.hasOwnProperty;
  const lemma = own.call(list.words, spelling) ? spelling : own.call(list.forms, spelling) ? list.forms[spelling] : undefined;
  if (lemma === undefined || !own.call(list.words, lemma)) return undefined;
  const freqs = list.words[lemma];
  const given = !!list.levels && own.call(list.levels, lemma);
  const at = given ? list.levels![lemma] : freqs.findIndex((f) => f > 0);
  return at < 0 ? undefined : { lemma, level: CEFR_LEVELS[at], given, freqs };
}

/**
 * The level of a word, by its own spelling, else its other forms', else without an elided start (l'amour);
 * null when the list hasn't it, undefined when the language has no list
 */
export function wordLevel(word: string, language: string, forms: string[] = []): WordLevelInfo | null | undefined {
  const list = levelList(language);
  if (!list) return undefined;
  for (const spelling of [word, ...forms].map(normalize)) {
    let found = find(list, spelling);
    if (!found && spelling.includes("'")) {
      const parts = splitElisionParts(spelling);
      if (parts) found = find(list, parts[parts.length - 1]);
    }
    if (found) return found;
  }
  return null;
}

/** The share of a text's words a rating's level covers */
export const COVERED = 0.9;

export interface TextRatingInfo {
  /** The lowest level covering 90% of the words with a level */
  level: CefrLevel;
  /** How many of the words are of each level, A1 to C2 */
  counts: number[];
  /** Whole percent of them per level */
  percents: number[];
  /** Whole percent B2 and up */
  harder: number;
  /** Words with no level, left out */
  missing: number;
}

/** Fewer words with a level than this say too little about a text */
export const MIN_WORDS = 10;

/** A text's words, each different one once */
export function textWords(text: string): string[] {
  const words = new Set<string>();
  for (const token of splitLyricTokens(text)) {
    const word = normalize(cleanLyricWord(token));
    if (word && isLyricWord(word)) words.add(word);
  }
  return [...words];
}

export function rateText(text: string, language: string): TextRatingInfo | null {
  if (!levelList(language)) return null;
  const counts = CEFR_LEVELS.map(() => 0);
  const lemmas = new Set<string>();
  let missing = 0;
  for (const word of textWords(text)) {
    const found = wordLevel(word, language);
    if (!found) missing++;
    else if (!lemmas.has(found.lemma)) {
      // veux and voulons are one word
      lemmas.add(found.lemma);
      counts[CEFR_LEVELS.indexOf(found.level)]++;
    }
  }
  const total = lemmas.size;
  if (total < MIN_WORDS) return null;
  let covered = 0;
  const at = counts.findIndex((n) => (covered += n) >= total * COVERED);
  const percent = (n: number) => Math.round((n / total) * 100);
  return { level: CEFR_LEVELS[at], counts, percents: counts.map(percent), harder: percent(counts.slice(3).reduce((a, b) => a + b, 0)), missing };
}
