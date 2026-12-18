import { isSameLanguage } from '../constants/languages';
import type { WordEntry } from '../types';
import { givenWordMeaning } from './meaningDisplay';
import { shownDefinition } from './partOfSpeech';
import type { QuizKind } from './wordQuiz';

/** How a pick quiz's options show in Review's result: a chip row in the word card, or a grid with each option's meaning */
export type PickResultView = 'compact' | 'meanings';
/** The saved choice; auto follows the platform (compact on phones, meanings on web) */
export type PickResultViewSetting = 'auto' | PickResultView;

export interface PickResultOption {
  text: string;
  state: 'right' | 'wrong' | 'other';
  /** Under the option in the meanings view: a word option's meaning, or the word a meaning option belongs to */
  note?: string;
}

export const resolvePickResultView = (setting: PickResultViewSetting, os: string): PickResultView =>
  setting === 'auto' ? (os === 'web' ? 'meanings' : 'compact') : setting;

/** The word whose saved meaning (as quiz options show it) is this text, e.g. "still" -> ancora */
function wordWithMeaning(meaning: string, language: string, words: WordEntry[]): string {
  const lower = meaning.trim().toLowerCase();
  if (!lower) return '';
  const owner = words.find(
    (w) =>
      isSameLanguage(w.language, language) &&
      [
        ...(w.contexts ?? []).map((c) => c.definition && shownDefinition(c.definition.trim(), c.partOfSpeech)),
        ...(w.definitions ?? []).map((d) => d.text && shownDefinition(d.text.trim())),
      ].some((text) => !!text && text.toLowerCase() === lower)
  );
  return owner?.word ?? '';
}

/**
 * A pick quiz's options once answered, in the order they were shown: the answer right, a wrong pick wrong,
 * the rest other. Each gets a note for the meanings view: for word options (lyric quiz) the word's meaning,
 * for meaning options the word it means (the answer's being the quiz word itself).
 */
export function pickResultOptions(
  options: string[],
  answerIndex: number,
  chosen: number | null,
  kind: QuizKind,
  entry: Pick<WordEntry, 'word' | 'language'>,
  words: WordEntry[],
  labels: Record<number, string> = {}
): PickResultOption[] {
  return options.map((option, index) => {
    const text = labels[index] ?? option;
    const state = index === answerIndex ? 'right' : index === chosen ? 'wrong' : 'other';
    const note =
      kind === 'meaning'
        ? index === answerIndex
          ? entry.word
          : wordWithMeaning(option, entry.language, words)
        : givenWordMeaning(option, entry.language, words);
    return { text, state, note: note || undefined };
  });
}
