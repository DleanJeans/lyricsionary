// Letters that fold to more than one, so "coeur" finds "cœur" and "strasse" finds "Straße"
const LIGATURES: Record<string, string> = { œ: 'oe', æ: 'ae', ß: 'ss' };

/**
 * Text lowercased without accents ("Corazón" -> "corazon"), with the index in the original text
 * each folded character comes from, for mapping matches back
 */
function fold(text: string): { folded: string; origins: number[] } {
  let folded = '';
  const origins: number[] = [];
  let index = 0;
  for (const char of text) {
    const lower = char.toLowerCase();
    const plain = LIGATURES[lower] ?? lower.normalize('NFD').replace(/\p{M}/gu, '');
    for (const c of plain) {
      folded += c;
      origins.push(index);
    }
    index += char.length;
  }
  origins.push(index);
  return { folded, origins };
}

// Plain ASCII folds by lowercasing alone
const ASCII = /^[\x00-\x7f]*$/;
// Texts folded already (a search types several letters over the same thousands of words, meanings
// included): each was folded a character at a time on every key, which took a second on a phone
const foldedTexts = new Map<string, string>();
const FOLDED_KEPT = 50_000;

/** fold(text).folded, kept for the texts searched again and again */
export function foldText(text: string): string {
  if (ASCII.test(text)) return text.toLowerCase();
  let folded = foldedTexts.get(text);
  if (folded === undefined) {
    if (foldedTexts.size >= FOLDED_KEPT) foldedTexts.clear();
    folded = fold(text).folded;
    foldedTexts.set(text, folded);
  }
  return folded;
}

const QUOTES = '"\u201c\u201d\u201e\u00ab\u00bb';
const QUOTED = new RegExp(`^[${QUOTES}](.+)[${QUOTES}]$`, 's');
const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}\p{M}]/u.test(c);

/** A query in quotes ("e") asks for exactly that word, not any text containing it; returns the text inside */
export function exactQuery(query: string): string | null {
  const m = QUOTED.exec(query.trim());
  return m && m[1].trim() ? m[1].trim() : null;
}

/** The query without its quotes, for places that use the typed text itself (e.g. a Wiktionary look-up) */
export function plainQuery(query: string): string {
  return exactQuery(query) ?? query.trim();
}

/** Start index of each occurrence of q in folded; for an exact query only whole words count */
function occurrences(folded: string, q: string, exact: boolean): number[] {
  const found: number[] = [];
  for (let i = folded.indexOf(q); i >= 0; i = folded.indexOf(q, i + q.length)) {
    if (exact && (isWordChar(folded[i - 1]) || isWordChar(folded[i + q.length]))) continue;
    found.push(i);
  }
  return found;
}

/**
 * Where the query appears in the text, ignoring case and accents, as [start, end) ranges of the text.
 * A quoted query ("e") only matches the whole word.
 */
export function findSearchMatches(text: string, query: string): Array<[number, number]> {
  const exact = exactQuery(query);
  const q = foldText(exact ?? query.trim());
  if (!q) return [];
  const { folded, origins } = fold(text);
  const matches: Array<[number, number]> = [];
  for (const i of occurrences(folded, q, exact !== null)) {
    // The end extends over the whole last original character, e.g. both letters of "œ"
    const last = origins[i + q.length - 1];
    let end = origins[i + q.length];
    if (end === last) end = origins.find((o) => o > last) ?? text.length;
    matches.push([origins[i], end]);
  }
  return matches;
}

/** Whether the text contains the query, ignoring case and accents, e.g. "corazon" in "Mi corazón" */
export function matchesSearch(text: string | undefined, query: string): boolean {
  if (!text) return false;
  const exact = exactQuery(query);
  const q = foldText(exact ?? query.trim());
  if (!q) return true;
  const folded = foldText(text);
  return exact ? occurrences(folded, q, true).length > 0 : folded.includes(q);
}

type LyricSource = { originalLyrics: string; translations: Array<{ lyrics: string }> };

// Each song's lyrics folded once, so a search typed over many songs doesn't fold every line again per key
const foldedCache = new WeakMap<object, { original: string[]; sources: string[][] }>();

function foldedLines(song: LyricSource) {
  let cached = foldedCache.get(song);
  if (!cached) {
    const original = song.originalLyrics.split('\n');
    const sources = [original, ...song.translations.map((t) => t.lyrics.split('\n'))].map((lines) =>
      lines.map((line) => foldText(line)),
    );
    cached = { original, sources };
    foldedCache.set(song, cached);
  }
  return cached;
}

/**
 * The first line of the song's lyrics or of one of its translations containing the query,
 * with the song's own line at the same place (translations follow the song's lines)
 */
export function findLyricMatch(song: LyricSource, query: string): { line: string; original: string } | null {
  const exact = exactQuery(query);
  const q = foldText(exact ?? query.trim());
  if (!q) return null;
  const { original, sources } = foldedLines(song);
  const texts = [song.originalLyrics, ...song.translations.map((t) => t.lyrics)];
  for (let s = 0; s < sources.length; s++) {
    const folded = sources[s];
    for (let i = 0; i < folded.length; i++) {
      if (exact ? occurrences(folded[i], q, true).length > 0 : folded[i].includes(q)) return { line: texts[s].split('\n')[i].trim(), original: original[i] ?? '' };
    }
  }
  return null;
}

/** How well the text matches the query: 0 the whole text, 1 starts with it, 2 contains it, 3 not at all */
export function searchRank(text: string | undefined, query: string): number {
  if (!text) return 3;
  const exact = exactQuery(query);
  const q = foldText(exact ?? query.trim());
  if (!q) return 0;
  const folded = foldText(text).trim();
  if (folded === q) return 0;
  if (exact) return occurrences(folded, q, true).length ? 2 : 3;
  if (folded.startsWith(q)) return 1;
  return folded.includes(q) ? 2 : 3;
}

/**
 * Items best match first for a search: the word equal to the query, then words starting with it, then
 * the rest. Ties keep their order. `words` are the texts that count (a word and its forms); other
 * matches (a meaning, the language) come last.
 */
export function sortBySearch<T>(items: T[], query: string, words: (item: T) => Array<string | undefined>): T[] {
  if (!query.trim()) return items;
  const rank = (item: T) => Math.min(...words(item).map((w) => searchRank(w, query)), 3);
  return items
    .map((item, i) => ({ item, i, r: rank(item) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.item);
}
