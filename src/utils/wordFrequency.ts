import { lyricsToLearn } from './ignoredLines';
import { getLanguageNameFromCode } from '../constants/languages';
import { cjkCharacterCount, groupCjkTokens, groupSpacedWords, isCjkWord } from './cjkWords';
import { cleanLyricWord, isLyricWord, removeSpecialChars, splitLyricTokens } from './cleanLyrics';
import { isGermanLanguage } from '../languages/german';
import { getKoreanStem, isKoreanLanguage } from './koreanWords';
import { getRomanceBaseWord } from './romanceClitics';
import { getGermanExpandedForm } from '../languages/german/clipped';
import { splitElisionParts } from './wordTransform';

export interface WordFrequency {
  word: string;  // Most common spelling in the lyrics
  language: string;
  count: number;
  songCount: number;
  /** Distinct sentences it's in: a line sung again (a chorus) counts once, by its words ignoring case */
  sentenceCount: number;
}

interface SongLyrics {
  originalLyrics: string;
  ignoredLines?: string[];
  originalLanguages?: string[];
}

const ELISION_LANGUAGES = new Set(['french', 'fr', 'italian', 'it']);

/** A lyric token without punctuation, e.g. "dich" for "dich,"; trailing apostrophes stay for getFullWord ("hab'") */
function cleanToken(token: string): string {
  return removeSpecialChars(token).replace(/^['-]+|-+$/g, '');
}

function withoutTrailingApostrophes(word: string): string {
  return word.replace(/['-]+$/, '');
}

/**
 * The full word a shortened lyric stands for: what a French or Italian elision is about, e.g.
 * "aime" for "j'aime" or "umanità" for "dell'umanità", or a German shortened word's full form, e.g.
 * "haben" for "hab'n"; null for other words and languages
 */
function getFullWord(word: string, languages: string[] | undefined): string | null {
  if (isGermanLanguage(languages)) return getGermanExpandedForm(word, 'German');
  // A Korean word without its particles, e.g. 너 for 너를
  if (isKoreanLanguage(languages)) return getKoreanStem(word);
  // A Spanish or Portuguese verb without its pronouns or a preposition without its article, e.g. di for
  // dímelo or de for del
  const romance = getRomanceBaseWord(word, languages, { contractions: false });
  if (romance) return romance;
  if (!languages?.some((language) => ELISION_LANGUAGES.has(language.toLowerCase()))) return null;
  const parts = splitElisionParts(word);
  return parts ? parts[parts.length - 1] : null;
}

/** One spelling of a word in one song: how often, how often within a line, and its distinct sentences */
interface SongSpelling { count: number; midLine: number; sentences: Set<string> }
/** One song's words by language and lowercase word, each with its spellings in the order they came up */
interface SongWordCounts { songLanguage: string; words: Map<string, { language: string; spellings: Map<string, SongSpelling> }> }

// Each song's words, counted once and kept until the song changes (a changed song is a new object), so
// listing the top words again after one song or the ignored words change needn't read every song again
const songWordCounts = new WeakMap<SongLyrics, SongWordCounts>();

function countSongWords(song: SongLyrics): SongWordCounts {
  const cached = songWordCounts.get(song);
  if (cached) return cached;
  const songLanguage = song.originalLanguages?.[0] || 'unknown';
  // By name, so a song saved as "fr" and one saved as "French" count together
  const language = getLanguageNameFromCode(songLanguage) ?? songLanguage;
  const words: SongWordCounts['words'] = new Map();
  // A line's first word is capitalized whatever it is, e.g. "Des" in "Des bijoux de chez Chanel"
  for (const line of lyricsToLearn(song).split('\n')) {
    const lineTokens = splitLyricTokens(line);
    const sentence = lineTokens.map(cleanToken).filter(isLyricWord).join(' ').toLowerCase();
    let index = 0;
    for (const token of lineTokens) {
      if (!token.trim()) continue;
      const startsLine = index++ === 0;
      const cleaned = cleanToken(token);
      const word = getFullWord(cleaned, song.originalLanguages) ?? withoutTrailingApostrophes(cleaned);
      if (!isLyricWord(word)) continue;
      const key = `${language}\u0000${word.toLowerCase()}`;
      let entry = words.get(key);
      if (!entry) {
        entry = { language, spellings: new Map() };
        words.set(key, entry);
      }
      let spelling = entry.spellings.get(word);
      if (!spelling) {
        spelling = { count: 0, midLine: 0, sentences: new Set() };
        entry.spellings.set(word, spelling);
      }
      spelling.count++;
      if (!startsLine) spelling.midLine++;
      if (sentence) spelling.sentences.add(sentence);
    }
  }
  const counts = { songLanguage, words };
  songWordCounts.set(song, counts);
  return counts;
}

/**
 * Counts the words of a few songs ahead of countWordOccurrences, e.g. a few at a time while the app is
 * idle, so listing the top words later is quick
 */
export function precountSongWords(songs: SongLyrics[]): void {
  for (const song of songs) countSongWords(song);
}

/** Whether every song's words are already counted, so countWordOccurrences won't read any lyrics */
export function areSongWordsCounted(songs: SongLyrics[]): boolean {
  return songs.every((song) => songWordCounts.has(song));
}

/**
 * Count how often each word appears across the original lyrics of saved songs,
 * sorted by occurrences (most frequent first). Words are grouped
 * case-insensitively per song language, and shortened words count as their full word ("j'aime" as
 * "aime", German "hab'n" as "haben"). `isIgnored` filters out ignored words.
 */
export function countWordOccurrences(
  songs: SongLyrics[],
  isIgnored: (word: string, language: string) => boolean = () => false
): WordFrequency[] {
  const entries = new Map<string, { language: string; count: number; songs: Set<number>; sentences: Set<string>; spellings: Map<string, { count: number; midLine: number }> }>();

  songs.forEach((song, songIndex) => {
    const { songLanguage, words } = countSongWords(song);
    for (const [key, songEntry] of words) {
      let entry = entries.get(key);
      for (const [word, songSpelling] of songEntry.spellings) {
        if (isIgnored(word, songLanguage)) continue;
        if (!entry) {
          entry = { language: songEntry.language, count: 0, songs: new Set(), sentences: new Set(), spellings: new Map() };
          entries.set(key, entry);
        }
        entry.count += songSpelling.count;
        entry.songs.add(songIndex);
        for (const sentence of songSpelling.sentences) entry.sentences.add(sentence);
        const spelling = entry.spellings.get(word) ?? { count: 0, midLine: 0 };
        spelling.count += songSpelling.count;
        spelling.midLine += songSpelling.midLine;
        entry.spellings.set(word, spelling);
      }
    }
  });

  return [...entries.values()]
    .map((e) => ({
      // Spelled as it's most often written within a line, e.g. "des" over a line's first "Des"
      word: [...e.spellings.entries()].sort((a, b) => b[1].midLine - a[1].midLine || b[1].count - a[1].count)[0][0],
      language: e.language,
      count: e.count,
      songCount: e.songs.size,
      sentenceCount: e.sentences.size,
    }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

// The last ranking of every saved song's words, kept until the songs or ignored words change; Words and
// each word's Top #n share it
let lastRanking: { songs: unknown; ignored: unknown; list: WordFrequency[] } | null = null;

/** countWordOccurrences of the saved songs without the ignored words, remembered for the same songs and ignored words */
export function rankSavedWords<I>(songs: SongLyrics[], ignored: I, makeChecker: (ignored: I) => (word: string, language: string) => boolean): WordFrequency[] {
  if (lastRanking?.songs !== songs || lastRanking.ignored !== ignored) {
    lastRanking = { songs, ignored, list: countWordOccurrences(songs, makeChecker(ignored)) };
  }
  return lastRanking.list;
}

/** Whether rankSavedWords has these songs and ignored words ranked already, so Top #n is quick */
export const isRankingReady = (songs: SongLyrics[], ignored: unknown) =>
  lastRanking?.songs === songs && lastRanking.ignored === ignored && countsBySpelling.has(lastRanking.list);

/** A saved word as Top #n needs it */
interface RankedWord { word: string; language: string; forms?: string[] }

const countsBySpelling = new WeakMap<WordFrequency[], Map<string, number>>();

/**
 * Where a saved word stands among the saved words of its language, by how often they appear in the
 * saved lyrics (a merged form's appearances count for its word): 1 is the saved word seen most. Null
 * when the word isn't in the lyrics (a phrase, say). `languageOf` makes "fr" and "French" one language.
 */
export function rankAmongSavedWords(
  entry: RankedWord,
  saved: RankedWord[],
  frequencies: WordFrequency[],
  languageOf: (language: string) => string
): number | null {
  let counts = countsBySpelling.get(frequencies);
  if (!counts) {
    counts = new Map();
    for (const f of frequencies) {
      const key = `${languageOf(f.language)}\u0000${f.word.toLowerCase()}`;
      counts.set(key, (counts.get(key) ?? 0) + f.count);
    }
    countsBySpelling.set(frequencies, counts);
  }
  const language = languageOf(entry.language);
  const countOf = (w: RankedWord) => {
    let total = 0;
    for (const spelling of new Set([w.word, ...(w.forms ?? [])].map((x) => x.toLowerCase()))) {
      total += counts!.get(`${language}\u0000${spelling}`) ?? 0;
    }
    return total;
  };
  const own = countOf(entry);
  if (own === 0) return null;
  let ahead = 0;
  const seen = new Set<string>([entry.word.toLowerCase()]);
  for (const w of saved) {
    if (languageOf(w.language) !== language) continue;
    const key = w.word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const count = countOf(w);
    if (count > own || (count === own && w.word.localeCompare(entry.word) < 0)) ahead++;
  }
  return ahead + 1;
}

/**
 * The words in `lyrics` without punctuation, skipping tokens like "—", "...", "2" or the "x2" in "(x2)";
 * each Chinese, Japanese or Korean character is one, as Learn lets each be tapped
 */
function lyricWords(lyrics: string): string[] {
  return splitLyricTokens(lyrics).map(cleanToken).filter(isLyricWord);
}

/** The number of words in `lyrics`; dashes, ellipses, numbers and repeat markers aren't words to learn */
export function countWords(lyrics: string): number {
  return lyricWords(lyrics).length;
}

/**
 * Count the words in `lyrics` that `isKnown` accepts (saved or ignored), out of
 * the words countWords counts. A shortened word is
 * known when its full word is, e.g. "j'aime" when "aime" is, or "hab'n" when "haben" is. Each
 * character of a saved Chinese or Japanese word is known, e.g. both of 二人's.
 */
/** onUnknown hears each word that isn't known, as often as the lyrics have it */
export function countKnownWords(
  lyrics: string,
  isKnown: (word: string) => boolean,
  languages?: string[],
  onUnknown?: (word: string) => void,
  /** The first words of every known phrase (phraseStartsOf), so phrases are only looked for from them */
  phraseStarts?: Set<string>
): number {
  let count = 0;
  // Chinese and Japanese characters in a saved word like 二人 are each known
  const tokens = groupCjkTokens(splitLyricTokens(lyrics), isKnown);
  // Each word of a saved phrase like "tout à fait" or Vietnamese yêu thương is known
  for (const token of groupSpacedWords(tokens, isKnown, phraseStarts)) {
    if (/\s/.test(token.trim())) {
      if (isKnown(cleanLyricWord(token))) {
        count += lyricWords(token).length;
        continue;
      }
      for (const word of lyricWords(token)) {
        if (isKnown(withoutTrailingApostrophes(word)) || isKnown(word)) count++;
        else onUnknown?.(withoutTrailingApostrophes(word));
      }
      continue;
    }
    const cleaned = cleanToken(token);
    if (!isLyricWord(cleaned)) continue;
    if (isCjkWord(cleaned)) {
      if (isKnown(cleaned)) count += cjkCharacterCount(cleaned);
      else onUnknown?.(cleaned);
      continue;
    }
    const word = withoutTrailingApostrophes(cleaned);
    const full = getFullWord(cleaned, languages);
    // A word saved or ignored with its apostrophe, e.g. wünsch', is known too (Learn shows it as saved)
    if (isKnown(word) || (cleaned !== word && isKnown(cleaned)) || (full && isKnown(full))) count++;
    else onUnknown?.(word);
  }
  return count;
}
