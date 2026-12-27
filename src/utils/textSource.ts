import { isLanguageExcluded } from '../store/useStore';
import type { TextSource, WordContext, WordEntry } from '../types';
import { dueReviewSetup } from './dueReviewSetup';
import type { ReviewSong } from './reviewQuiz';
import { isSnippetBookId } from './snippets/ids';

/** All | Songs | Books | Snippets: whose words Review asks and Words lists, each picked on its own */
export const TEXT_SOURCES: { key: TextSource; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'songs', label: 'Songs' },
  { key: 'books', label: 'Books' },
  { key: 'snippets', label: 'Snippets' },
];

export const isTextSource = (value: unknown): value is TextSource => TEXT_SOURCES.some((s) => s.key === value);

const fromBook = (c: WordContext) => !!c.bookId && !isSnippetBookId(c.bookId);
const fromSnippet = (c: WordContext) => isSnippetBookId(c.bookId);
const fromSong = (c: WordContext) => !c.bookId && !!(c.songId || c.fromSong);

/** A line with a song to name, as Words' Source column shows it */
const namesSong = (c: WordContext) => !c.bookId && !!c.songName?.trim() && !!c.context?.trim();

/** A word saved from a book, a snippet or a song, whatever else it was saved from */
export const isBookWord = (word: WordEntry) => !!word.contexts?.some(fromBook);
export const isSnippetWord = (word: WordEntry) => !!word.contexts?.some(fromSnippet);
export const isSongWord = (word: WordEntry) => !!word.contexts?.some(fromSong);

/** The words a review of a source asks; none for All */
export const REVIEW_FILTERS: Record<TextSource, ((word: WordEntry) => boolean) | undefined> = {
  all: undefined,
  songs: isSongWord,
  books: isBookWord,
  snippets: isSnippetWord,
};

/**
 * The review of a source's due words, as a setup the review picker starts from. Only the counts are worked
 * out here; a language's words are put in order when it's picked (LYR-290)
 */
export function sourceReviewSetup(
  source: TextSource,
  state: { words: WordEntry[]; songs: ReviewSong[]; excludedLanguages: string[] },
  now = Date.now()
) {
  const wordFilter = REVIEW_FILTERS[source];
  const setup = dueReviewSetup(state, (l) => isLanguageExcluded(state.excludedLanguages, l), wordFilter, now);
  return { source, ...setup, wordFilter };
}

/** Whether Words lists a word under a source. Songs needs a line that names its song (LYR-532) */
export function isWordOfSource(word: WordEntry, source: TextSource): boolean {
  if (source === 'all') return true;
  if (source === 'books') return isBookWord(word);
  if (source === 'snippets') return isSnippetWord(word);
  return !!word.contexts?.some(namesSong);
}

/** The saved line a Words row shows: the first from the source picked, else the first with a line */
export function wordsLineContext(contexts: WordContext[] | undefined, source: TextSource): WordContext | undefined {
  const withLine = contexts?.filter((c) => c.context?.trim()) ?? [];
  const ofSource = source === 'books' ? fromBook : source === 'snippets' ? fromSnippet : source === 'songs' ? namesSong : undefined;
  return (ofSource && withLine.find(ofSource)) ?? withLine[0];
}
