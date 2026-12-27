import { cachedText } from './cachedText';

/**
 * Cleans lyrics scraped from Genius by removing unwanted formatting elements
 *
 * Removes:
 * 1. First block containing "Translations", song title, and language-specific headers (e.g., [Paroles de "..."])
 * 2. Section tags like [Intro], [Refrain], [Couplet 1], [Outro], etc.
 * 3. Multiple consecutive empty lines (consolidates to single empty line)
 */
export function cleanGeniusLyrics(lyrics: string): string {
  if (!lyrics) return lyrics;

  let cleaned = lyrics;

  // Remove first block containing translations header and song title
  // This typically looks like:
  // Translations
  // Menteuse Lyrics
  // [Paroles de "Menteuse"]
  // or similar patterns in different languages

  // Pattern matches:
  // - Optional "Translations" line
  // - Optional song title with "Lyrics"
  // - Optional language-specific header like [Paroles de "..."], [Letra de "..."], etc.
  // We'll remove everything up to and including the first bracketed header that contains language indicators
  const firstBlockPattern = /^[\s\S]*?\[(?:Paroles|Letra|Testo|歌詞|가사)[^\]]*\]\s*/i;
  cleaned = cleaned.replace(firstBlockPattern, '');

  // If the first block pattern didn't match, try removing just "Translations" and title lines
  // Look for pattern: optional "Translations", followed by something with "Lyrics"
  // Only the first line, and only Genius's capitalized "Lyrics", so a first lyric line ending in
  // "lyrics" stays
  if (cleaned === lyrics) {
    const simplifiedPattern = /^(?:Translations\s+)?[^\n]*?[ \t]*Lyrics[ \t]*\n/;
    cleaned = cleaned.replace(simplifiedPattern, '');
  }

  // Remove section tags like [Intro], [Refrain], [Couplet 1], [Verse 2], [Chorus], [Outro], etc.
  // This pattern matches:
  // - Opening bracket [
  // - Any text (tag name and optional number/descriptor)
  // - Closing bracket ]
  // - Optional trailing whitespace
  // Common tags include: Intro, Verse, Chorus, Bridge, Outro, Refrain, Couplet, Pre-Chorus, Hook, Point, etc.
  cleaned = cleaned.replace(/^\s*\[([^\]]+)\]\s*$/gm, '');

  // Consolidate multiple consecutive empty lines to a single empty line
  // This pattern matches 2 or more consecutive newlines and replaces with exactly 2 (which is one empty line)
  cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, '\n\n');

  // Trim leading/trailing whitespace
  cleaned = cleaned.trim();

  return cleaned;
}

/**
 * The word sung with a stutter, without it: D-D-Dann -> Dann, L-l-liebe -> liebe, ich-ich-ich -> ich.
 * Every part before the last is a start of it, so a real hyphenated word (T-Shirt, well-known) stays.
 * Two whole words, like bye-bye, are left alone; only a shorter start (D-Dann) or three or more parts count.
 */
export const removeStutter = (word: string) => {
  if (!word.includes('-')) return word;
  const parts = word.split('-');
  if (parts.length < 2 || parts.some((part) => !part)) return word;
  const last = parts[parts.length - 1];
  const lower = last.toLowerCase();
  const starts = parts.slice(0, -1);
  if (!starts.every((part) => part.length <= last.length && lower.startsWith(part.toLowerCase()))) return word;
  if (parts.length === 2 && starts[0].length === last.length) return word;
  return last;
};

// Thai vowel and tone marks are part of the word, e.g. the ั and ้ in รักน้ำ
// A curly or other apostrophe between letters counts as the plain one, e.g. J’ai -> J'ai
// A footnote number stuck to a word isn't part of it, e.g. foutu[10] -> foutu (LYR-467)
const FOOTNOTE_MARK = /(?<=[^\s[])\[\d{1,4}\]/g;
// Asked for each word of every lyric line, over and over, so each spelling is cleaned once and kept (LYR-515)
export const removeSpecialChars = cachedText((word: string) => {
  return removeStutter(word.replace(FOOTNOTE_MARK, '').replace(/(?<=\p{L})[\u2019\u2018\u02BC\u2032`´](?=\p{L})/gu, "'").replace(/[^\p{L}\p{N}\u0E31\u0E34-\u0E3A\u0E47-\u0E4E'-]/gu, ''));
});
// A real hyphenated word rarely has more parts than this, e.g. state-of-the-art and je-ne-sais-quoi have 4
const MIN_SENTENCE_PARTS = 5;

/**
 * A sentence written with hyphens for spaces, e.g. tu-ne-fumeras-plus-jamais, as its words and the hyphens
 * between them; any other token alone. Hyphenated words (grand-mère), spelled-out letters (b-e-a-u-t-y)
 * and stutters (la-la-la-la-la) stay whole.
 */
export const splitHyphenSentence = (token: string): string[] => {
  if (!token.includes('-') && !token.includes('\u2010') && !token.includes('\u2011')) return [token];
  const pieces = token.split(/([-‐‑])/);
  const parts = pieces.filter((_, i) => i % 2 === 0);
  if (parts.length < MIN_SENTENCE_PARTS || !parts.every((part) => /\p{L}/u.test(part))) return [token];
  if (parts.filter((part) => /\p{L}.*\p{L}/u.test(part)).length < 2) return [token];
  const { core } = splitEdgePunctuation(token);
  return removeStutter(core) === core ? pieces : [token];
};

/**
 * A lyric line's words, spaces and punctuation, as Learn lays them out to tap: a dash between words
 * ends the word before it, e.g. "Ich—du" -> "Ich—", "du". A sentence written with hyphens splits into
 * its words, each hyphen a token of its own (splitHyphenSentence). Chinese, Japanese
 * and Thai don't separate words with spaces, so each of their characters is its own token, with a
 * Japanese long vowel mark kept on the kana before it, e.g. "「ラーメン」" -> "「", "ラー", "メ", "ン", "」",
 * and a Thai consonant kept with its vowels and tone marks, e.g. "ไม่เป็นไร" -> "ไม่", "เป็", "น", "ไร"
 */
export const splitLyricTokens = (text: string): string[] =>
  text.match(
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]ー*|[เแโใไ]?[\u0E01-\u0E2E][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*[ะาำๅ]?|\p{Script=Thai}|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}‒–—―⸺⸻]+[‒–—―⸺⸻]*|[‒–—―⸺⸻]+|\s+/gu
  )?.flatMap(splitHyphenSentence) ?? [];

/**
 * Text split into words at spaces and at dashes, which often join words with no space around them,
 * e.g. "chair—even" -> "chair—", "even". The dash stays on the word before it; a hyphen doesn't
 * split, so "well-known" stays one word, unless it's a whole sentence written with hyphens, e.g.
 * "never-ever-smoking-weed-again" -> "never-", "ever-", ... Each word comes with where it starts in the text.
 */
export const splitDashedWords = (text: string): { text: string; start: number }[] =>
  Array.from(text.matchAll(/[^\s‒–—―⸺⸻]+[‒–—―⸺⸻]*|[‒–—―⸺⸻]+/g)).flatMap((match) => {
    const pieces = splitHyphenSentence(match[0]);
    let start = match.index ?? 0;
    const words: { text: string; start: number }[] = [];
    for (let i = 0; i < pieces.length; i += 2) {
      const word = pieces[i] + (pieces[i + 1] ?? '');
      words.push({ text: word, start });
      start += word.length;
    }
    return words;
  });

// A lyric token's punctuation before and after the word, e.g. "(mich?)" -> "(", "mich", "?)"
export const splitEdgePunctuation = (token: string) => {
  const leading = token.match(/^[^\p{L}\p{N}'-]*/u)?.[0] ?? '';
  // A footnote number stuck to the word is left uncolored with the punctuation around it, e.g. foutu[10].” (LYR-467)
  const trailing = token.slice(leading.length).match(/(?:(?<=.)\[\d{1,4}\][^\p{L}\p{N}'-]*|[^\p{L}\p{N}'-]*)$/u)?.[0] ?? '';
  return { leading, core: token.slice(leading.length, token.length - trailing.length), trailing };
};
// A lyric token without punctuation; a word of several, like Vietnamese "yêu thương,", keeps one space between them
export const cleanLyricWord = cachedText((token: string) => token.split(/\s+/).map(removeSpecialChars).filter(Boolean).join(' '));
// Whether a cleaned lyric token is a word to learn: it has a letter and isn't a repeat marker like "x2" in "(x2)"
export const isLyricWord = cachedText((cleaned: string) => /\p{L}/u.test(cleaned) && !/^(x\d+|\d+x)$/i.test(cleaned));

// Whether a cleaned lyric token can be tapped in Learn: a word, or a number like 42 or 2024 to note down how it's written out
export const isTappableLyric = (cleaned: string) => isLyricWord(cleaned) || (/\p{N}/u.test(cleaned) && !/^(x\d+|\d+x)$/i.test(cleaned));
