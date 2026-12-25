import type { QuizKind } from './wordQuiz';

/**
 * The word that holding a pick option opens in Look Up, before and after answering (LYR-396): a word
 * option itself; for a meaning option, the word shown under it once answered. None, and there's nothing to hold.
 */
export function heldOptionWord(kind: QuizKind, label: string, shownWord?: string): string | undefined {
  return kind === 'lyric' ? label : shownWord;
}
