import { isSameLanguage } from '../constants/languages';
import type { WordEntry } from '../types';
import { firstIpa } from './ipaList';
import { givenWordMeaning, meaningAbove, savedSpelled } from './meaningDisplay';
import { savedTypeOf, shownDefinition } from './partOfSpeech';
import type { QuizKind } from './wordQuiz';

export interface PickResultOption {
  text: string;
  state: 'right' | 'wrong' | 'other';
  /** Under the option once answered: a word option's meaning, or the word a meaning option belongs to */
  note?: string;
  /** Right-aligned beside the option once answered (LYR-163): the IPA of the option's word, or of the word a meaning option belongs to */
  ipa?: string;
}

/** The word whose saved meaning (as quiz options show it) is this text, e.g. "still" -> ancora */
function wordWithMeaning(meaning: string, language: string, words: WordEntry[]): string {
  const lower = meaning.trim().toLowerCase();
  if (!lower) return '';
  const owner = words.find(
    (w) =>
      isSameLanguage(w.language, language) &&
      [
        ...(w.contexts ?? []).map((c) => c.definition && shownDefinition(c.definition.trim(), c.partOfSpeech)),
        ...(w.definitions ?? []).map((d) => d.text && shownDefinition(d.text.trim(), savedTypeOf(d.text, w.contexts))),
      ].some((text) => !!text && text.toLowerCase() === lower)
  );
  return owner?.word ?? '';
}

/** A saved word's IPA without its slashes: its pronunciation, else the first one saved with a line */
export function savedWordIpa(word: string, language: string, words: WordEntry[]): string {
  const saved = savedSpelled(word, language, words);
  if (!saved) return '';
  const ipa = saved.pronunciation || saved.contexts?.find((c) => c.ipa)?.ipa;
  return firstIpa(ipa).replace(/[/[\]]/g, '').trim();
}

/**
 * A pick quiz's options once answered, in the order they were shown: the answer right, a wrong pick wrong,
 * the rest other. Each gets a note for the meanings view: for word options (lyric quiz) the word's meaning,
 * for meaning options the word it means (the answer's being the quiz word itself). The answer word's note
 * is the meaning the quiz asked (`asked`), as the word card shows, not another saved meaning of its spelling (LYR-395).
 */
export function pickResultOptions(
  options: string[],
  answerIndex: number,
  chosen: number | null,
  kind: QuizKind,
  entry: Pick<WordEntry, 'word' | 'language'> & Partial<Pick<WordEntry, 'contexts'>>,
  words: WordEntry[],
  labels: Record<number, string> = {},
  asked?: string
): PickResultOption[] {
  const askedNote = asked
    ? meaningAbove(
        { word: entry.word, contexts: [], definitions: [] } as unknown as WordEntry,
        { definition: asked, partOfSpeech: savedTypeOf(asked, entry.contexts) }
      )
    : '';
  return options.map((option, index) => {
    const text = labels[index] ?? option;
    const state = index === answerIndex ? 'right' : index === chosen ? 'wrong' : 'other';
    const note =
      kind === 'meaning'
        ? index === answerIndex
          ? entry.word
          : wordWithMeaning(option, entry.language, words)
        : (index === answerIndex && askedNote) || givenWordMeaning(option, entry.language, words);
    // The IPA of the word the option stands for: the option itself, or the word a meaning belongs to
    const ipaWord = kind === 'meaning' ? (index === answerIndex ? entry.word : note) : option;
    const ipa = ipaWord ? savedWordIpa(ipaWord, entry.language, words) : '';
    return { text, state, note: note || undefined, ...(ipa ? { ipa } : {}) };
  });
}

/**
 * The answer's option with the IPA it shows: none while the word waits to be said (LYR-205), else its saved one,
 * else the one looked up for the quiz word (LYR-410). A line's other form of the word doesn't get the word's IPA.
 */
export function answerOptionIpa(option: PickResultOption, kind: QuizKind, word: string, hidden: boolean, ipa: string | undefined): PickResultOption {
  if (hidden) return { ...option, ipa: undefined };
  if (option.ipa || !ipa) return option;
  const isWord = kind === 'meaning' || option.text.trim().toLowerCase() === word.trim().toLowerCase();
  return isWord ? { ...option, ipa } : option;
}
