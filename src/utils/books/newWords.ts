import { hasContractedPrefix, splitElisionParts } from '../wordTransform';
import { hasLanguage } from '../../languages';
import { wordsToPreload } from '../../hooks/useBookPreload';

export interface PageWord {
  word: string;
  /** Where it first comes up on the page */
  paragraph: number;
  sentence: number;
}

/**
 * The new words of the paragraphs on screen (LYR-473): not saved, ignored or in a known list, each once, in
 * reading order. French and Italian elisions count as the word after the apostrophe, as the page draws them.
 */
export function newWordsOnPage(
  paragraphs: string[][],
  visible: { from: number; to: number },
  language: string,
  isSaved: (word: string) => boolean,
  isSkipped: (word: string) => boolean,
): PageWord[] {
  const elides = hasLanguage([language], 'french') || hasLanguage([language], 'italian');
  const out: PageWord[] = [];
  const seen = new Set<string>();
  for (let p = Math.max(0, visible.from); p <= Math.min(paragraphs.length - 1, visible.to); p++) {
    (paragraphs[p] ?? []).forEach((text, sentence) => {
      for (const token of wordsToPreload([[text]], () => false, () => false)) {
        const parts = elides && hasContractedPrefix(token) && !isSaved(token) ? splitElisionParts(token) : null;
        const word = parts ? parts[parts.length - 1] : token;
        const key = word.toLowerCase();
        if (!word || seen.has(key)) continue;
        seen.add(key);
        if (!isSaved(word) && !isSkipped(word) && !isSkipped(token)) out.push({ word, paragraph: p, sentence });
      }
    });
  }
  return out;
}
