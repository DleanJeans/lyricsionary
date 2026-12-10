import type { WordEntry } from '../types';

/**
 * What a Fill in the blank option reads after its word was held and edited in Look Up (e.g. made lowercase):
 * the saved word it was opened with (by id), else the word saved since in the same language that is spelled
 * like it apart from case. An option that was never edited reads as it was.
 */
export function refreshedOption(option: string, language: string, words: Pick<WordEntry, 'id' | 'word' | 'language'>[], wordId?: string | null): string {
  if (wordId) return words.find((w) => w.id === wordId)?.word ?? option;
  const lower = option.toLowerCase();
  return words.find((w) => w.language === language && w.word.toLowerCase() === lower)?.word ?? option;
}

/** Holding an option opens Look Up in the right panel when Learn shows one (wide), else as a full screen */
export function lookupInPanel(hosted: string | null): boolean {
  return hosted === 'Learn';
}
