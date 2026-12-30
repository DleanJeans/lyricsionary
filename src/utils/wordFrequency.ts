import { automaticIgnoresVersion, isKnownLanguageLine } from './automaticIgnores';
import { cachedText } from './cachedText';
import { lyricsToLearn } from './ignoredLines';
import { getLanguageNameFromCode } from '../constants/languages';
import { cjkCharacterCount, groupCjkTokens, groupSpacedWords, isCjkWord } from './cjkWords';
import { cleanLyricWord, isLyricWord, removeSpecialChars, splitLyricTokens } from './cleanLyrics';
import { isGermanLanguage } from '../languages/german';
import { getKoreanStem, isKoreanLanguage } from '../languages/korean';
import { getRomanceBaseWord, isElidingLanguage } from '../languages/romance';
import { getGermanExpandedForm } from '../languages/german/clipped';
import { splitElisionParts } from './wordTransform';

export interface WordFrequency {
  word: string;  // Most common spelling in the lyrics
  language: string;
  /**
   * Appearances: the lines of each song it's in, each line once however often the word is in it or the
   * line is sung (a chorus, "Foi, foi, foi"); lines match by their words ignoring case and punctuation
   */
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
  const key = languages?.join() ?? '';
  let ofLanguage = fullWords.get(key);
  if (!ofLanguage) fullWords.set(key, (ofLanguage = cachedText((asked) => findFullWord(asked, languages))));
  return ofLanguage(word);
}
// Asked for each word of every song, so each is worked out once
const fullWords = new Map<string, (word: string) => string | null>();

function findFullWord(word: string, languages: string[] | undefined): string | null {
  if (isGermanLanguage(languages)) return getGermanExpandedForm(word, 'German');
  // A Korean word without its particles, e.g. 너 for 너를
  if (isKoreanLanguage(languages)) return getKoreanStem(word);
  // A Spanish or Portuguese verb without its pronouns or a preposition without its article, e.g. di for
  // dímelo or de for del
  const romance = getRomanceBaseWord(word, languages, { contractions: false });
  if (romance) return romance;
  if (!languages?.some((language) => isElidingLanguage(language))) return null;
  const parts = splitElisionParts(word);
  return parts ? parts[parts.length - 1] : null;
}

/** One spelling of a word in one song: how often, how often within a line (both only to pick the spelling), and its distinct sentences */
interface SongSpelling { count: number; midLine: number; sentences: Set<string> }
/** One song's words by language and lowercase word, each with its spellings in the order they came up */
interface SongWordCounts { automatic: number; songLanguage: string; words: Map<string, { language: string; spellings: Map<string, SongSpelling> }> }

// Each song's words, counted once and kept until the song changes (a changed song is a new object), so
// listing the top words again after one song or the ignored words change needn't read every song again
const songWordCounts = new WeakMap<SongLyrics, SongWordCounts>();

function countSongWords(song: SongLyrics): SongWordCounts {
  const cached = songWordCounts.get(song);
  if (cached?.automatic === automaticIgnoresVersion()) return cached;
  const songLanguage = song.originalLanguages?.[0] || 'unknown';
  // By name, so a song saved as "fr" and one saved as "French" count together
  const language = getLanguageNameFromCode(songLanguage) ?? songLanguage;
  const words: SongWordCounts['words'] = new Map();
  // A line's first word is capitalized whatever it is, e.g. "Des" in "Des bijoux de chez Chanel"
  for (const line of lyricsToLearn(song).split('\n')) {
    // An English line in German lyrics has no German words
    if (isKnownLanguageLine(line, song.originalLanguages)) continue;
    const lineTokens = splitLyricTokens(line);
    // The line as Seen matches it: its words ignoring case and punctuation (the line itself if that leaves none)
    const sentence = lineTokens.map(cleanToken).filter(isLyricWord).join(' ').toLowerCase() || line.trim().toLowerCase();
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
  const counts = { automatic: automaticIgnoresVersion(), songLanguage, words };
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
  return songs.every((song) => songWordCounts.get(song)?.automatic === automaticIgnoresVersion());
}

// The same order as localeCompare, from one collator: localeCompare made a new one for each of the tens of
// thousands of comparisons when ranking every song's words, which took seconds on a phone
let collator: Intl.Collator | null | undefined;
const compareWords = (a: string, b: string): number => {
  if (collator === undefined) {
    try {
      collator = new Intl.Collator();
    } catch {
      collator = null;
    }
  }
  return collator ? collator.compare(a, b) : a.localeCompare(b);
};

/**
 * Count how often each word appears across the original lyrics of saved songs, sorted by appearances
 * (most first): each song's lines with the word, a line counting once however often the word is in it or
 * the line is sung again (a chorus). Words are grouped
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
      // The song's lines with the word, each once, whichever of its spellings they have
      const songLines = new Set<string>();
      for (const [word, songSpelling] of songEntry.spellings) {
        if (isIgnored(word, songLanguage)) continue;
        if (!entry) {
          entry = { language: songEntry.language, count: 0, songs: new Set(), sentences: new Set(), spellings: new Map() };
          entries.set(key, entry);
        }
        entry.songs.add(songIndex);
        for (const sentence of songSpelling.sentences) {
          entry.sentences.add(sentence);
          songLines.add(sentence);
        }
        const spelling = entry.spellings.get(word) ?? { count: 0, midLine: 0 };
        spelling.count += songSpelling.count;
        spelling.midLine += songSpelling.midLine;
        entry.spellings.set(word, spelling);
      }
      if (entry) entry.count += songLines.size;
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
    .sort((a, b) => b.count - a.count || compareWords(a.word, b.word));
}

/** Several rankings as one: a word's counts in each added up, and ranked again */
export function mergeFrequencies(lists: WordFrequency[][]): WordFrequency[] {
  const merged = new Map<string, WordFrequency>();
  // The longest list first, whose spelling of a word is the one kept
  for (const list of [...lists].sort((a, b) => b.length - a.length)) {
    for (const item of list) {
      const key = `${item.language}\u0000${item.word.toLowerCase()}`;
      const found = merged.get(key);
      if (!found) merged.set(key, { ...item });
      else {
        found.count += item.count;
        found.songCount += item.songCount;
        found.sentenceCount += item.sentenceCount;
      }
    }
  }
  return [...merged.values()].sort((a, b) => b.count - a.count || compareWords(a.word, b.word));
}

// The last ranking of every saved song's words, kept until the songs or ignored words change; Words and
// each word's Top #n share it
let lastRanking: { songs: SongLyrics[]; ignored: unknown; list: WordFrequency[] } | null = null;

/**
 * The same lyrics to rank: the same songs in the same order with the same lyrics, ignored lines and
 * languages. Opening a song makes a new list of songs (it notes when the song was opened), which isn't a
 * reason to merge and sort every song's words again: that took a second or more on a phone with many songs.
 */
export function sameRankedLyrics(a: SongLyrics[], b: SongLyrics[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x === y) continue;
    if (x.originalLyrics !== y.originalLyrics || x.ignoredLines !== y.ignoredLines || x.originalLanguages !== y.originalLanguages) return false;
  }
  return true;
}

/** countWordOccurrences of the saved songs without the ignored words, remembered for the same lyrics and ignored words */
export function rankSavedWords<I>(songs: SongLyrics[], ignored: I, makeChecker: (ignored: I) => (word: string, language: string) => boolean): WordFrequency[] {
  if (!lastRanking || lastRanking.ignored !== ignored || !sameRankedLyrics(lastRanking.songs, songs)) {
    lastRanking = { songs, ignored, list: countWordOccurrences(songs, makeChecker(ignored)) };
  } else if (lastRanking.songs !== songs) {
    lastRanking.songs = songs;
  }
  return lastRanking.list;
}

/** Whether rankSavedWords has these songs and ignored words ranked already, so Top #n is quick */
export const isRankingReady = (songs: SongLyrics[], ignored: unknown) =>
  !!lastRanking && lastRanking.ignored === ignored && sameRankedLyrics(lastRanking.songs, songs) && placesBySpelling.has(lastRanking.list);

/** A word as Top #n needs it */
interface RankedWord { word: string; language: string; forms?: string[] }

// Each spelling's place in its language's list, from 1, per ranking
const placesBySpelling = new WeakMap<WordFrequency[], Map<string, number>>();

/**
 * A word's place in Words › Top › Seen of its language: every word of the saved lyrics, saved or not,
 * by appearances, numbered as that list numbers them (1 is the word seen most), so the Top #n pill and
 * the list it opens always agree. A saved word whose own spelling isn't in the lyrics takes its
 * best-placed merged form. Null when none is in the lyrics (a phrase, say). `languageOf` makes "fr"
 * and "French" one language.
 */
export function rankInSeenList(
  entry: RankedWord,
  frequencies: WordFrequency[],
  languageOf: (language: string) => string
): number | null {
  let places = placesBySpelling.get(frequencies);
  if (!places) {
    places = new Map();
    const next = new Map<string, number>();
    for (const f of frequencies) {
      const language = languageOf(f.language);
      const place = (next.get(language) ?? 0) + 1;
      next.set(language, place);
      const key = `${language}\u0000${f.word.toLowerCase()}`;
      if (!places.has(key)) places.set(key, place);
    }
    placesBySpelling.set(frequencies, places);
  }
  const language = languageOf(entry.language);
  const placeOf = (spelling: string) => places!.get(`${language}\u0000${spelling.toLowerCase()}`);
  const own = placeOf(entry.word);
  if (own !== undefined) return own;
  const forms = (entry.forms ?? []).map(placeOf).filter((p): p is number => p !== undefined);
  return forms.length ? Math.min(...forms) : null;
}

// A song's tokens, split once: its words, known ones and progress are each counted from them
const lyricsTokens = cachedText(splitLyricTokens, 500);

/**
 * The words in `lyrics` without punctuation, skipping tokens like "—", "...", "2" or the "x2" in "(x2)";
 * each Chinese, Japanese or Korean character is one, as Learn lets each be tapped
 */
function lyricWords(lyrics: string): string[] {
  return lyricsTokens(lyrics).map(cleanToken).filter(isLyricWord);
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
  const tokens = groupCjkTokens(lyricsTokens(lyrics), isKnown);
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
