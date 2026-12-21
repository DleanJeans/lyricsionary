import { isRomanized, isSameLanguage, getLanguageNameFromCode } from '../constants/languages';
import type { Song, WordEntry } from '../types';
import { cleanLyricWord, isLyricWord, splitLyricTokens } from './cleanLyrics';
import { lineIgnoreKey } from './ignoredLines';
import { buildLangCtx, type LangCtx } from './langCtx';
import { knownMeanings as knownMeaningsOf, meaningLookupWord, meaningsVersion, translationLanguageIndex } from './translationLanguage';

// Common words that tell Romance, German and English apart, for lines with no saved words (or few). A word in
// several languages shares its vote, so it's listed in each: in is German and English as well as Italian, so in
// a German line it goes by the words around it (LYR-195)
export const MARKERS: Record<string, string> = {
  french: "pourquoi je j suis es est pas mes mon ma même avec dans pour nous vous qui quoi comme t'en m'en s'en c'est n'a ne jamais toujours aussi très moi toi lui elle ils elles des du au aux le la les un une et ou où mais donc que cette ces ton tes ta sa ses son te me se de en tu ce si leur leurs sans sous sur être avoir faire aller peux veux dois fait dit",
  italian: "per sei sono è non mio mia miei mie tuo tua del della dei delle nel nella con ma anche perché cosa come io tu lui lei noi voi loro il lo la le gli un una uno e o che questo questa ci vi mi ti si di da in su più sempre mai già me te se",
  spanish: "de en si por para soy eres es son no mi mis tu tus del al los las con pero también porque qué cómo yo tú él ella nosotros ellos el la lo un una y o que este esta se me te nos más siempre nunca ya muy",
  portuguese: "de em por para sou és é são não meu minha meus minhas teu tua do da dos das no na nos nas com mas também porque quê como eu tu ele ela nós vocês o a os as um uma e ou que este esta se me te mais sempre nunca já muito",
  german: "ich du er sie es wir ihr nicht isch han hesch bisch nöd nid kei gsi öppis chli und oder aber mit für von zu der die das den dem ein eine mein dein ist bin bist sind war auch noch nur wenn dass wie was in im an am auf aus bei mir mich dir dich",
  english: "i you he she it we they not and or but with for from to the a an my your is am are was were also still only if that how what in on at of",
};
// Spellings only some languages have, for words that aren't common or saved: même and paradis aren't Italian,
// spaghetti isn't French
const SPELLINGS: Record<string, RegExp> = {
  french: /[çêâîôûëïœÿ]|(?:eaux?|aient|ais|ait|ez|eux|oir|oient)$/,
  italian: /[ìò]|..ù$|(?:zione|zioni|gli|ggi|cchi|cchio|[tlnspcfgmbdrz]{2}[aio])$/,
  spanish: /ñ|ción$|ciones$/,
  portuguese: /[ãõ]|ção$|ções$/,
  german: /[äöüß]|sch/,
};
// Italian words end in a vowel but for a few common ones (per, con, il), so a word ending in a consonant is in
// another of the song's languages
const CONSONANT_ENDINGS = new Set(['french', 'spanish', 'portuguese', 'german', 'english']);
const markerSets = new Map<string, Set<string>>();
const markerLanguage = (language: string) => (getLanguageNameFromCode(language) ?? language).toLowerCase();
const markersOf = (language: string): Set<string> | undefined => {
  const name = markerLanguage(language);
  if (!MARKERS[name]) return undefined;
  let set = markerSets.get(name);
  if (!set) markerSets.set(name, (set = new Set(MARKERS[name].split(' '))));
  return set;
};

/** Adds a vote of `weight` shared by the languages that match, or nothing when none do; how many matched */
function share(votes: number[], matches: boolean[], weight: number): number {
  const count = matches.filter(Boolean).length;
  if (count) matches.forEach((match, i) => { if (match) votes[i] += weight / count; });
  return count;
}

/**
 * What a word tells about its language: votes from common words (a word only one language has counts double
 * against a saved word's single vote) and spellings, and how many of the song's languages have it as a
 * common word, e.g. 2 for la in an Italian and French song
 */
function wordHints(word: string, songLanguages: string[]): { votes: number[]; markedIn: number } {
  const lower = word.toLowerCase().replace(/[’]/g, "'");
  const names = songLanguages.map(markerLanguage);
  const votes = songLanguages.map(() => 0);
  const markers = songLanguages.map((language) => !!markersOf(language)?.has(lower));
  const markedIn = markers.filter(Boolean).length;
  share(votes, markers, markedIn === 1 ? 2 : 1);
  if (!markedIn && lower.length >= 3) {
    if (!share(votes, names.map((name) => !!SPELLINGS[name]?.test(lower)), 1) && names.includes('italian') && /[b-df-hj-np-tv-z]$/.test(lower)) {
      share(votes, names.map((name) => CONSONANT_ENDINGS.has(name)), 1);
    }
  }
  return { votes, markedIn };
}

type LineSong = Partial<Pick<Song, 'originalLanguages' | 'originalLyrics' | 'lineLanguages' | 'translations'>>;

// Each song's English translation by its original line, for telling a word's language by its meaning
const englishBySong = new WeakMap<object, Map<string, string>>();
/** The line's English translation, which a word's meanings are compared with (translationLanguage.ts) */
export function englishLineTranslation(song: LineSong | undefined, line: string): string | undefined {
  if (!song?.translations?.length || !song.originalLyrics) return undefined;
  let byLine = englishBySong.get(song);
  if (!byLine) {
    byLine = new Map();
    const originals = song.originalLyrics.split('\n');
    const english = song.translations.filter((t) => t.language === 'English' && !isRomanized(t.language) && !!t.lyrics?.trim()).map((t) => t.lyrics.split('\n'));
    originals.forEach((original, i) => {
      const key = lineIgnoreKey(original);
      const text = english.map((rows) => rows[i]?.trim() ?? '').filter(Boolean).join(' / ');
      if (key && text && !byLine!.has(key)) byLine!.set(key, text);
    });
    englishBySong.set(song, byLine);
  }
  return byLine.get(lineIgnoreKey(line));
}
type CtxFor = (languages?: string[]) => LangCtx;

// One language context per language for each list of saved words (the store makes a new list when a word changes)
const ctxCaches = new WeakMap<WordEntry[], Map<string, LangCtx>>();
export const ctxForWords = (words: WordEntry[]): CtxFor => {
  let cache = ctxCaches.get(words);
  if (!cache) ctxCaches.set(words, (cache = new Map()));
  return (languages) => {
    const key = (languages ?? []).join('\u0000');
    let ctx = cache!.get(key);
    if (!ctx) cache!.set(key, (ctx = buildLangCtx(words, languages)));
    return ctx;
  };
};

/** What a line's words tell about its languages (see lineLanguagesOf and wordLanguagesOf) */
export interface LineAnalysis {
  /** The line's languages, the one most of its words are in first */
  languages: string[] | undefined;
  /** Each word's language, by its lowercase spelling, where the line mixes the song's languages */
  wordLanguages?: Map<string, string>;
}
export type LineLanguageCache = Map<string, LineAnalysis>;

// A comma, full stop or the like ends a part of a line, which mostly keeps to one language: "Per te, je refuserai"
const clauseEndRegex = /[,;:.!?…]["'»”’)\]]*$/;

const uniqueBest = (votes: number[]): number => {
  let best = -1;
  let tied = false;
  votes.forEach((v, i) => {
    if (v <= 1e-9) return;
    if (best < 0 || v > votes[best] + 1e-9) { best = i; tied = false; }
    else if (Math.abs(v - votes[best]) <= 1e-9) tied = true;
  });
  return tied ? -1 : best;
};

/**
 * The language of each of the line's words, as an index into songLanguages, or -1 where nothing tells. A
 * common word only one language has (pourquoi, per) or a spelling (même, spaghetti) tells first; a word common
 * in several (la, te) is in the language of the words around it; else the language it's saved in. A word
 * nothing tells is in the language most words of its part of the line are in, else the nearest word's.
 * `unsaved` is a word whose saved language doesn't count, e.g. the word a quiz asks about.
 */
function wordLanguageIndexes(text: string, songLanguages: string[], ctxFor: CtxFor, unsaved?: string, translation?: string) {
  // own: what the word itself tells; byMeaning: the language its meaning in the translation tells, for a
  // common word several languages have (ma, tu), which goes by the words around it first
  const found: { lower: string; own: number; byMeaning: number; clause: number; votes: number[] }[] = [];
  let clause = 0;
  for (const token of splitLyricTokens(text)) {
    const word = cleanLyricWord(token);
    if (word && isLyricWord(word)) {
      const { votes: hints, markedIn } = wordHints(word, songLanguages);
      const saved = songLanguages.map(() => 0);
      if (word.toLowerCase() !== unsaved) share(saved, songLanguages.map((language) => !!ctxFor([language]).findWordEntry(word)), 1);
      let own = uniqueBest(hints);
      // Else the language whose meanings are in the line's translation: isola "island" is Italian in "But you
      // are the island" (LYR-13). A common word in several languages (ma, tu) goes by its neighbors first
      const byMeaning = own < 0 ? translationLanguageIndex(word, songLanguages, translation) : -1;
      if (own < 0 && markedIn < 2) own = byMeaning;
      if (own < 0 && markedIn < 2) own = uniqueBest(saved);
      found.push({ lower: word.toLowerCase(), own, byMeaning, clause, votes: hints.map((h, i) => h + saved[i]) });
    }
    if (clauseEndRegex.test(token.trim())) clause++;
  }
  const assigned = found.map((w, i) => {
    if (w.own >= 0) return w.own;
    // Between two words in the same language, it's in theirs: tu in "Ma tu sei" is Italian, ma counting by
    // its meaning "but"
    const told = (j: number) => (found[j].own >= 0 ? found[j].own : found[j].byMeaning);
    let before = -1;
    let after = -1;
    for (let j = i - 1; j >= 0 && before < 0; j--) before = told(j);
    for (let j = i + 1; j < found.length && after < 0; j++) after = told(j);
    if (before >= 0 && before === after) return before;
    // Else its meaning in the translation: ma "but" at the start of "Ma tu sei" is Italian
    if (w.byMeaning >= 0) return w.byMeaning;
    const counts = songLanguages.map(() => 0);
    for (const other of found) if (other.clause === w.clause && other.own >= 0) counts[other.own]++;
    const inClause = uniqueBest(counts);
    if (inClause >= 0) return inClause;
    for (let distance = 1; distance < found.length; distance++) {
      const before = found[i - distance]?.own ?? -1;
      if (before >= 0) return before;
      const after = found[i + distance]?.own ?? -1;
      if (after >= 0) return after;
    }
    return -1;
  });
  return { found, assigned };
}

function analyzeLine(song: LineSong, line: string, songLanguages: string[], ctxFor: CtxFor, unsaved?: string): LineAnalysis {
  const order = (best: number) => (best <= 0 ? songLanguages : [songLanguages[best], ...songLanguages.filter((_, i) => i !== best)]);
  const { found, assigned } = wordLanguageIndexes(line, songLanguages, ctxFor, unsaved, englishLineTranslation(song, line));
  if (assigned.some((a) => a >= 0)) {
    // The line is in the language most of its words are in, the votes telling a tie apart
    const counts = songLanguages.map(() => 0);
    assigned.forEach((a) => { if (a >= 0) counts[a]++; });
    let best = uniqueBest(counts);
    if (best < 0) {
      const votes = songLanguages.map((_, i) => (counts[i] === Math.max(...counts) ? found.reduce((sum, w) => sum + w.votes[i], 0) : 0));
      best = Math.max(0, uniqueBest(votes));
    }
    const lineLanguage = songLanguages[best];
    const wordLanguages = new Map<string, string>();
    found.forEach((w, i) => {
      const language = assigned[i] >= 0 ? songLanguages[assigned[i]] : lineLanguage;
      if (!wordLanguages.has(w.lower)) wordLanguages.set(w.lower, language);
      // The word after an elided start too: isola in l'isola
      const rest = meaningLookupWord(w.lower);
      if (rest !== w.lower && !wordLanguages.has(rest)) wordLanguages.set(rest, language);
    });
    const mixed = [...wordLanguages.values()].some((language) => language !== lineLanguage);
    return { languages: order(best), wordLanguages: mixed ? wordLanguages : undefined };
  }
  // A line nothing tells about is in the language of the nearest line that tells
  const all = song.originalLyrics?.split('\n') ?? [];
  const at = all.findIndex((l) => lineIgnoreKey(l) === lineIgnoreKey(line));
  for (let distance = 1; at >= 0 && distance < all.length; distance++) {
    for (const neighbor of [all[at - distance], all[at + distance]]) {
      if (!neighbor?.trim() || song.lineLanguages?.[lineIgnoreKey(neighbor)]) continue;
      const near = wordLanguageIndexes(neighbor, songLanguages, ctxFor, unsaved, englishLineTranslation(song, neighbor)).assigned;
      if (!near.some((a) => a >= 0)) continue;
      const counts = songLanguages.map(() => 0);
      near.forEach((a) => { if (a >= 0) counts[a]++; });
      return { languages: order(Math.max(0, uniqueBest(counts))) };
    }
  }
  return { languages: songLanguages };
}

function lineAnalysis(
  song: LineSong | undefined,
  line: string | null | undefined,
  words: WordEntry[],
  ctxFor: CtxFor,
  cache?: LineLanguageCache,
  unsaved?: string
): LineAnalysis {
  const override = line ? song?.lineLanguages?.[lineIgnoreKey(line)] : undefined;
  if (override) return { languages: [override] };
  const songLanguages = song?.originalLanguages;
  if (!line || !song || !songLanguages || songLanguages.length < 2) return { languages: songLanguages };
  // Meanings read since (translationLanguage.ts) can tell words apart that couldn't be before
  const key = `${meaningsVersion()}\u0000${line}${unsaved ? `\u0000${unsaved}` : ''}`;
  const kept = cache?.get(key);
  if (kept) return kept;
  const analysis = analyzeLine(song, line, songLanguages, ctxFor, unsaved);
  cache?.set(key, analysis);
  return analysis;
}

/**
 * The languages a line's words are looked up, saved and ignored in, first one first. A line set to a language
 * from its hold dialog has just that one. In a song in several languages, a line is in the one most of its
 * words are in (wordLanguagesOf), e.g. French in a German and French song; with nothing to tell it goes by
 * the nearest line that has something, else the song's order. `cache` keeps each line's answer.
 */
export function lineLanguagesOf(
  song: LineSong | undefined,
  line: string | null | undefined,
  words: WordEntry[],
  ctxFor: CtxFor = ctxForWords(words),
  cache?: LineLanguageCache
): string[] | undefined {
  return lineAnalysis(song, line, words, ctxFor, cache).languages;
}

/**
 * The languages one word of a line is looked up and saved in, its own first. A line that mixes the song's
 * languages has each word in its own: in "Per te, je refuserai le paradis" per and te are Italian and the
 * rest French. Other words are in the line's languages (lineLanguagesOf). With `ignoreOwnSaved`, the
 * language the word is saved in doesn't count, so the other words tell: a word saved as French in a German
 * line is German there.
 */
export function wordLanguagesOf(
  song: LineSong | undefined,
  line: string | null | undefined,
  word: string | null | undefined,
  words: WordEntry[],
  ctxFor: CtxFor = ctxForWords(words),
  cache?: LineLanguageCache,
  ignoreOwnSaved = false
): string[] | undefined {
  const unsaved = ignoreOwnSaved && word ? word.toLowerCase() : undefined;
  const { languages, wordLanguages } = lineAnalysis(song, line, words, ctxFor, cache, unsaved);
  const own = word ? wordLanguages?.get(word.toLowerCase()) : undefined;
  if (!own || !languages || own === languages[0]) return languages;
  return [own, ...languages.filter((language) => language !== own)];
}

// Each song's lines' languages for each list of saved words, so a review doesn't count every line's votes again
const songCaches = new WeakMap<WordEntry[], WeakMap<object, LineLanguageCache>>();

/**
 * Whether the line is in the language, e.g. not a French line of a Portuguese and French song for the
 * Portuguese de. Given a word, whether that word of the line is: je in "Per te, je refuserai" is French even
 * where the line counts as Italian. The word's own saved language doesn't count, only the other words, so a
 * word saved as French isn't asked in a German line (in any of the song's languages). Without the saved words to tell a song's languages apart, a line is in
 * the song's first language unless it was set to another.
 */
export function isLineInLanguage(song: LineSong, line: string, language: string, words?: WordEntry[], word?: string): boolean {
  let languages: string[] | undefined;
  if (!words) {
    const override = song.lineLanguages?.[lineIgnoreKey(line)];
    languages = override ? [override] : song.originalLanguages;
  } else {
    let bySong = songCaches.get(words);
    if (!bySong) songCaches.set(words, (bySong = new WeakMap()));
    let cache = bySong.get(song);
    if (!cache) bySong.set(song, (cache = new Map()));
    languages = wordLanguagesOf(song, line, word, words, undefined, cache, true);
  }
  const first = languages?.[0];
  return !first || isSameLanguage(first, language);
}

/** A line's saved-word lookup where each word is found in its own language (wordLanguagesOf) */
export interface LineWordFinder {
  /** The word's language in the line, its own first */
  languageOf: (word: string) => string | undefined;
  /** The saved word a lyric word of the line stands for, in that language */
  findEntry: (word: string) => WordEntry | undefined;
}

/**
 * Finds each word of a line in its own language: in "Per te, je refuserai le paradis" of an Italian and
 * French song, te among Italian words and refuserai among French ones (LYR-13). Lines of a song in one
 * language find every word in it.
 */
export function lineWordFinder(
  song: LineSong | undefined,
  line: string,
  words: WordEntry[],
  ctxFor: CtxFor = ctxForWords(words),
  cache?: LineLanguageCache
): LineWordFinder {
  const languagesOf = (word: string) => wordLanguagesOf(song, line, word, words, ctxFor, cache);
  return {
    languageOf: (word) => languagesOf(word)?.[0],
    findEntry: (word) => ctxFor(languagesOf(word)).findSavedEntry(word),
  };
}

/**
 * The words of a mixed line whose language the common words and spellings don't tell, with the song's
 * languages their meanings aren't read in yet: Learn reads them from Wiktionary so the line's English
 * translation can tell (translationLanguage.ts). Nothing for a song in one language, a line set to a
 * language, or a line with no English translation.
 */
export function wordsNeedingMeanings(song: LineSong | undefined, line: string): { word: string; languages: string[] }[] {
  const songLanguages = song?.originalLanguages;
  if (!song || !songLanguages || songLanguages.length < 2 || song.lineLanguages?.[lineIgnoreKey(line)]) return [];
  if (!englishLineTranslation(song, line)) return [];
  const out: { word: string; languages: string[] }[] = [];
  const seen = new Set<string>();
  for (const token of splitLyricTokens(line)) {
    const word = cleanLyricWord(token);
    if (!word || !isLyricWord(word)) continue;
    const lookup = meaningLookupWord(word).toLowerCase();
    if (seen.has(lookup) || lookup.length < 2) continue;
    seen.add(lookup);
    if (uniqueBest(wordHints(word, songLanguages).votes) >= 0) continue;
    const missing = songLanguages.filter((language) => !knownMeaningsOf(word, language));
    if (missing.length) out.push({ word: meaningLookupWord(word), languages: missing });
  }
  return out;
}
