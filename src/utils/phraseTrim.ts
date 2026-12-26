import { cleanLyricWord } from './cleanLyrics';
import { joinLineWords } from './splitPhrases';

// The words of a phrase dragged across a line, some of which can be left out again (LYR-471)
export interface TrimPhrase {
  words: string[];
  /** Where each word starts and ends in its line */
  spans: [number, number][];
  dropped: number[];
}

/** The words of the tokens dragged across; `ends` is where each of them ends in the line */
export function trimPhrase(tokens: string[], ends: number[]): TrimPhrase {
  const words: string[] = [];
  const spans: [number, number][] = [];
  tokens.forEach((token, i) => {
    const word = cleanLyricWord(token);
    if (!word) return;
    words.push(word);
    spans.push([ends[i] - token.length, ends[i]]);
  });
  return { words, spans, dropped: [] };
}

const kept = (words: string[], dropped: number[]) =>
  words.map((word, index) => ({ word, index })).filter((w) => !dropped.includes(w.index));

/** Whether the selected word is still this phrase with its words left out */
export const isSelectedPhrase = (phrase: TrimPhrase, selected: string | null | undefined): boolean =>
  !!selected && joinLineWords(kept(phrase.words, phrase.dropped)).toLowerCase() === selected.toLowerCase();

/** The phrase's word at a place in the line, or -1 */
export const phraseWordAt = (phrase: TrimPhrase, at: number): number =>
  phrase.spans.findIndex(([from, to]) => at >= from && at < to);

/** Leaves a word out, or puts it back; null when it's the last one kept */
export function toggleWord(phrase: TrimPhrase, index: number): { dropped: number[]; kept: { word: string; index: number }[] } | null {
  const dropped = phrase.dropped.includes(index) ? phrase.dropped.filter((i) => i !== index) : [...phrase.dropped, index];
  const rest = kept(phrase.words, dropped);
  return rest.length ? { dropped, kept: rest } : null;
}

/** Fewer words than this have no word between others to leave out */
export const TRIM_WORDS = 3;
