import { removeSpecialChars, splitLyricTokens } from './cleanLyrics';
import { isCjkWord } from './cjkWords';
import { matchesWithoutHyphens, missedHyphen, plainHyphens } from './hyphens';

export type DictationMark = 'right' | 'close' | 'missed';

export interface DictationWord {
  /** The word as the lyrics write it, with its punctuation */
  text: string;
  mark: DictationMark;
  /** Where the word starts in the line */
  start: number;
  /** Typed without its hyphen, which the result marks (LYR-659) */
  noHyphen?: boolean;
}

export interface DictationResult {
  words: DictationWord[];
  /** Words typed that aren't in the line */
  extra: string[];
  /** The typed words in order, each marked when it isn't in the line */
  typedWords: { text: string; extra: boolean }[];
  right: number;
}

/** A line's words, or for a line written without spaces, e.g. Japanese, its characters */
function pieces(line: string): string[] {
  return splitLyricTokens(line).filter((token) => token.trim() && /[\p{L}\p{N}]/u.test(removeSpecialChars(token)));
}

const plain = (word: string) => removeSpecialChars(plainHyphens(word)).toLowerCase().replace(/[’`]/g, "'");
// Without accents, e.g. "coeur" for cœur or "deja" for déjà, which counts as close
const bare = (word: string) => plain(word).normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');

/**
 * Compares a typed line with the lyrics word by word, lining them up so a missed or extra word
 * doesn't throw off the rest: right, close (only accents differ) or missed. A hyphenated word may be
 * typed without its hyphen, as one word or as its parts.
 */
export function checkDictation(line: string, typed: string): DictationResult {
  const expected = pieces(line);
  // Typed text for a line without spaces is split the same way
  const typedPieces = isCjkWord(expected[0] ?? '') ? pieces(typed.replace(/\s+/g, '')) : pieces(typed);
  // Where each word of the line starts
  const starts: number[] = [];
  let at = 0;
  for (const piece of expected) {
    const found = line.indexOf(piece, at);
    starts.push(found < 0 ? at : found);
    at = found < 0 ? at : found + piece.length;
  }
  const a = expected.map(bare);
  const b = typedPieces.map(bare);
  // How many typed words from the j-th on are the line's i-th word, 0 when they aren't: one, or for a
  // hyphenated word typed with spaces, e.g. "dis moi" for dis-moi, as many as its parts
  const span = (i: number, j: number) => {
    for (let n = a[i].split('-').length; n > 0; n--) {
      if (j + n <= b.length && matchesWithoutHyphens(b.slice(j, j + n).join(' '), a[i])) return n;
    }
    return 0;
  };
  // Longest common subsequence, ignoring accents
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const n = span(i, j);
      lcs[i][j] = Math.max(lcs[i + 1][j], lcs[i][j + 1], n ? lcs[i + 1][j + n] + 1 : 0);
    }
  }
  const words: DictationWord[] = [];
  const extra: string[] = [];
  const typedWords: { text: string; extra: boolean }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const n = i < a.length && j < b.length ? span(i, j) : 0;
    if (n && lcs[i][j] === lcs[i + 1][j + n] + 1) {
      const text = typedPieces.slice(j, j + n).join(' ');
      const typedPlain = typedPieces.slice(j, j + n).map(plain).join(' ');
      words.push({
        text: expected[i],
        mark: matchesWithoutHyphens(typedPlain, plain(expected[i])) ? 'right' : 'close',
        start: starts[i],
        ...(missedHyphen(typedPlain, plain(expected[i])) ? { noHyphen: true } : {}),
      });
      typedWords.push({ text, extra: false });
      i++;
      j += n;
    } else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) {
      extra.push(typedPieces[j]);
      typedWords.push({ text: typedPieces[j], extra: true });
      j++;
    } else {
      words.push({ text: expected[i], mark: 'missed', start: starts[i] });
      i++;
    }
  }
  return { words, extra, typedWords, right: words.filter((w) => w.mark === 'right').length };
}
