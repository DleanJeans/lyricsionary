import { currentLearnFrom, learnFromFirst } from './learnFrom';
import { isRomanized, languageKey } from '../constants/languages';
import type { Song, WordContext, WordEntry } from '../types';
import { findWordOccurrences } from './wordOccurrences';
import { getFaviconUrl } from './getFaviconUrl';

/** A small string hash, so each day lands on the same word all day */
function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * The day's word: a saved word with a meaning that isn't Known yet (or any with a meaning once all are),
 * and its line from a song, if one was saved
 */
export function wordOfTheDay(
  words: WordEntry[],
  day: string
): { entry: WordEntry; context: WordContext; definition: string } | null {
  const withMeaning = words
    .map((entry) => {
      const context = entry.contexts?.find((c) => c.definition?.trim() && c.context?.trim() && c.songId) ??
        entry.contexts?.find((c) => c.definition?.trim());
      return context ? { entry, context, definition: context.definition!.trim() } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.entry.id.localeCompare(b.entry.id));
  const learning = withMeaning.filter((item) => item.entry.masteryLevel !== 'Known');
  const pool = learning.length ? learning : withMeaning;
  return pool.length ? pool[hash(day) % pool.length] : null;
}

export type WordOfTheDayPick = NonNullable<ReturnType<typeof wordOfTheDay>>;

/** Seconds each language's word shows before the card moves on to the next language */
export const WORD_OF_THE_DAY_SECONDS = 7;

/** The day's word for each language that isn't excluded, in the order each language first appears in the words */
export function wordsOfTheDay(
  words: WordEntry[],
  day: string,
  isExcluded: (language: string) => boolean
): { language: string; pick: WordOfTheDayPick }[] {
  const byLanguage = new Map<string, { language: string; words: WordEntry[] }>();
  for (const word of words) {
    if (isExcluded(word.language)) continue;
    const key = languageKey(word.language);
    const group = byLanguage.get(key) ?? { language: word.language, words: [] };
    group.words.push(word);
    byLanguage.set(key, group);
  }
  return [...byLanguage.values()].flatMap((group) => {
    const pick = wordOfTheDay(group.words, day);
    return pick ? [{ language: group.language, pick }] : [];
  });
}

/** The next index in a rotation of `count` items, looping back to the first */
export const nextRotationIndex = (index: number, count: number) => (count > 0 ? (index + 1) % count : 0);

/**
 * The line split around the day's word, so it can be highlighted: the saved occurrence of the word,
 * or of one of its merged forms when the line has the form instead. No highlight if neither is there.
 */
export function highlightWord(
  line: string,
  spellings: string[],
  occurrence = 1
): { before: string; word: string; after: string } | null {
  for (const spelling of spellings) {
    const ranges = findWordOccurrences(line, spelling);
    if (!ranges.length) continue;
    const [start, end] = ranges[Math.min(Math.max(occurrence, 1), ranges.length) - 1];
    return { before: line.slice(0, start), word: line.slice(start, end), after: line.slice(end) };
  }
  return null;
}

// Each song's lines by their text and each translation's lines, split once: a review looks up a line's translation
// for every line a word is in, and splitting the whole song each time took longer than the rest of it (LYR-515).
// The store makes a new song or translation when its text changes; the text is compared too, to be sure
const songLineIndexes = new WeakMap<object, { text: string; first: Map<string, number> }>();
const translationRows = new WeakMap<object, { text: string; rows: string[] }>();
const foldLine = (line: string) => line.trim().toLowerCase();
function lineIndexOf(song: Song, line: string): number {
  let kept = songLineIndexes.get(song);
  if (kept?.text !== song.originalLyrics) {
    const first = new Map<string, number>();
    song.originalLyrics.split('\n').forEach((l, i) => {
      const key = foldLine(l);
      if (!first.has(key)) first.set(key, i);
    });
    songLineIndexes.set(song, (kept = { text: song.originalLyrics, first }));
  }
  return kept!.first.get(foldLine(line)) ?? -1;
}
function rowsOf(translation: Song['translations'][number]): string[] {
  let kept = translationRows.get(translation);
  if (kept?.text !== translation.lyrics) translationRows.set(translation, (kept = { text: translation.lyrics, rows: translation.lyrics.split('\n') }));
  return kept!.rows;
}

/**
 * The song's translation of a line (each line of it, for a saved context over a few lines), from
 * every translation that isn't the Romanized one and says something other than the line itself. The one in
 * the language the song's is learned from (Settings) comes first
 */
export function lineTranslation(song: Song, line: string): string | null {
  const translations = learnFromFirst(song.translations, song.originalLanguages?.[0], currentLearnFrom())
    .filter((t) => !isRomanized(t.language))
    .map(rowsOf);
  if (!translations.length) return null;
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const translated = line
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((contextLine) => {
      const index = lineIndexOf(song, contextLine);
      if (index < 0) return '';
      return translations
        .map((lines) => lines[index]?.trim() ?? '')
        .filter((text) => text && !same(text, contextLine))
        .join(' / ');
    });
  return translated.some(Boolean) ? translated.filter(Boolean).join('\n') : null;
}

/**
 * Like lineTranslation, with each translation of each line on its own line. With several translations
 * each line carries its site's icon, to tell them apart
 */
export function lineTranslationLines(song: Song, line: string): { text: string; icons: (string | null)[] } | null {
  const originalLines = song.originalLyrics.split('\n').map((l) => l.trim());
  const translations = song.translations.filter((t) => !isRomanized(t.language));
  if (!translations.length) return null;
  const rows = translations.map((t) => t.lyrics.split('\n'));
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const out: { text: string; icon: string | null }[] = [];
  line.split('\n').map((l) => l.trim()).filter(Boolean).forEach((contextLine) => {
    const index = originalLines.findIndex((l) => same(l, contextLine));
    if (index < 0) return;
    rows.forEach((lines, ti) => {
      const text = lines[index]?.trim() ?? '';
      if (text && !same(text, contextLine)) {
        out.push({ text, icon: translations.length > 1 ? getFaviconUrl(translations[ti].sourceUrl ?? '') : null });
      }
    });
  });
  return out.length ? { text: out.map((o) => o.text).join('\n'), icons: out.map((o) => o.icon) } : null;
}

/** contextTranslation, one translation per line, with the icons of their sites */
export function contextTranslationLines(
  song: Song | undefined,
  line: string | undefined,
  saved?: string
): { text: string; icons: (string | null)[] } | undefined {
  const fresh = song?.originalLyrics && song.translations && line ? lineTranslationLines(song, line) : null;
  if (fresh) return fresh;
  const text = saved?.trim();
  return text ? { text, icons: [] } : undefined;
}

/**
 * A saved context's translation: what the song's translation says about its line now (so editing
 * the translation in the Editor shows up), else the copy saved with the context
 */
export function contextTranslation(song: Song | undefined, line: string | undefined, saved?: string): string | undefined {
  const fresh = song?.originalLyrics && song.translations && line ? lineTranslation(song, line) : null;
  return fresh || saved?.trim() || undefined;
}
