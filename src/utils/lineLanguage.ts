import { isSameLanguage } from '../constants/languages';
import type { Song, WordEntry } from '../types';
import { cleanLyricWord, splitLyricTokens } from './cleanLyrics';
import { lineIgnoreKey } from './ignoredLines';
import { buildLangCtx, type LangCtx } from './langCtx';

type LineSong = Partial<Pick<Song, 'originalLanguages' | 'originalLyrics' | 'lineLanguages'>>;
type CtxFor = (languages?: string[]) => LangCtx;

// One language context per language for each list of saved words (the store makes a new list when a word changes)
const ctxCaches = new WeakMap<WordEntry[], Map<string, LangCtx>>();
const ctxForWords = (words: WordEntry[]): CtxFor => {
  let cache = ctxCaches.get(words);
  if (!cache) ctxCaches.set(words, (cache = new Map()));
  return (languages) => {
    const key = (languages ?? []).join('\u0000');
    let ctx = cache!.get(key);
    if (!ctx) cache!.set(key, (ctx = buildLangCtx(words, languages)));
    return ctx;
  };
};

/**
 * The languages a line's words are looked up, saved and ignored in, first one first. A line set to a language
 * from its hold dialog has just that one. In a song in several languages, a line is in the one most of its
 * words are saved in, e.g. French in a German and French song; with none saved it goes by the nearest line
 * that has some, else the song's order. `cache` keeps each line's answer.
 */
export function lineLanguagesOf(
  song: LineSong | undefined,
  line: string | null | undefined,
  words: WordEntry[],
  ctxFor: CtxFor = ctxForWords(words),
  cache?: Map<string, string[] | undefined>
): string[] | undefined {
  const override = line ? song?.lineLanguages?.[lineIgnoreKey(line)] : undefined;
  if (override) return [override];
  const songLanguages = song?.originalLanguages;
  if (!line || !songLanguages || songLanguages.length < 2) return songLanguages;
  if (cache?.has(line)) return cache.get(line);
  // Each saved word votes for the language it's saved in; one saved in several (que in French and
  // Portuguese) shares its vote, so words only one language has decide
  const voteOf = (text: string): number[] | null => {
    const votes = songLanguages.map(() => 0);
    for (const token of splitLyricTokens(text)) {
      const word = cleanLyricWord(token);
      if (!word) continue;
      const matches = songLanguages.map((language) => !!ctxFor([language]).findWordEntry(word));
      const count = matches.filter(Boolean).length;
      if (count) matches.forEach((match, i) => { if (match) votes[i] += 1 / count; });
    }
    return votes.some((v) => v > 0) ? votes : null;
  };
  let votes = voteOf(line);
  // A line with no saved words is in the language of the nearest line that has some
  if (!votes) {
    const all = song?.originalLyrics?.split('\n') ?? [];
    const at = all.findIndex((l) => lineIgnoreKey(l) === lineIgnoreKey(line));
    for (let distance = 1; at >= 0 && !votes && distance < all.length; distance++) {
      for (const neighbor of [all[at - distance], all[at + distance]]) {
        if (neighbor && !votes) votes = voteOf(neighbor);
      }
    }
  }
  let best = 0;
  votes?.forEach((v, i) => { if (v > votes![best] + 1e-9) best = i; });
  const languages = best === 0 ? songLanguages : [songLanguages[best], ...songLanguages.filter((_, i) => i !== best)];
  cache?.set(line, languages);
  return languages;
}

// Each song's lines' languages for each list of saved words, so a review doesn't count every line's votes again
const songCaches = new WeakMap<WordEntry[], WeakMap<object, Map<string, string[] | undefined>>>();

/**
 * Whether the line is in the language, e.g. not a French line of a Portuguese and French song for the
 * Portuguese de. Without the saved words to tell a song's languages apart, a line is in the song's first
 * language unless it was set to another.
 */
export function isLineInLanguage(song: LineSong, line: string, language: string, words?: WordEntry[]): boolean {
  let languages: string[] | undefined;
  if (!words) {
    const override = song.lineLanguages?.[lineIgnoreKey(line)];
    languages = override ? [override] : song.originalLanguages;
  } else {
    let bySong = songCaches.get(words);
    if (!bySong) songCaches.set(words, (bySong = new WeakMap()));
    let cache = bySong.get(song);
    if (!cache) bySong.set(song, (cache = new Map()));
    languages = lineLanguagesOf(song, line, words, undefined, cache);
  }
  const first = languages?.[0];
  return !first || isSameLanguage(first, language);
}
