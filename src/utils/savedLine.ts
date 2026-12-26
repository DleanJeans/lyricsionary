import type { WordContext, WordEntry } from '../types';
import { meaningKey } from './wordMeanings';

export interface LinePlace {
  context: string;
  songId?: string;
  bookId?: string;
  occurrence?: number;
}

const sameText = (a: string | undefined, b: string | undefined) => (a ?? '').trim() === (b ?? '').trim();

/**
 * Which saved context is the line a word was looked up from, or -1 when it isn't saved (LYR-408). A lookup
 * doesn't always say where its line is from (a quiz asked from a book's sentence), so with no song or book
 * any saved context of that line is it, one with a song or book before one without.
 */
export function savedLineIndex(contexts: readonly LinePlace[], place: LinePlace): number {
  if (!place.context.trim()) return -1;
  let best = -1;
  let bestRank = Infinity;
  contexts.forEach((c, i) => {
    if (!sameText(c.context, place.context)) return;
    if (place.bookId ? c.bookId !== place.bookId : place.songId && c.songId !== place.songId) return;
    const occurrence = c.occurrence || 1;
    if (place.occurrence && occurrence !== place.occurrence) return;
    const sourceless = !place.bookId && !place.songId && !c.bookId && !c.songId;
    const rank = (sourceless ? 2 : 0) + (occurrence === 1 ? 0 : 1);
    if (rank < bestRank) {
      best = i;
      bestRank = rank;
    }
  });
  return best;
}

/** Lookup params filled in from the saved context of their line: its song or book, and which word of the line */
export function withSavedPlace<T extends { lyricsLine?: string; songId?: string; songName?: string; bookId?: string; occurrence?: number }>(
  params: T,
  contexts: WordContext[] | undefined,
): T {
  const line = params.lyricsLine;
  if (!line || !contexts) return params;
  const saved = contexts[savedLineIndex(contexts, { context: line, songId: params.songId, bookId: params.bookId, occurrence: params.occurrence })];
  if (!saved) return params;
  return {
    ...params,
    lyricsLine: saved.context,
    songId: saved.songId,
    songName: saved.bookId ? saved.songName : saved.songName ?? params.songName,
    ...(saved.bookId ? { bookId: saved.bookId, bookTitle: saved.bookTitle, bookAt: saved.bookAt } : {}),
    occurrence: saved.occurrence || 1,
  };
}

// The book's context keeps what it has and takes what only the copy has
function withCopy(book: WordContext, copy: WordContext): WordContext {
  const meaning = book.definition?.trim() ? {} : {
    definition: copy.definition,
    partOfSpeech: copy.partOfSpeech,
    definitionAt: copy.definitionAt,
    highlight: copy.highlight,
    hideAbove: copy.hideAbove,
  };
  return {
    ...book,
    ...meaning,
    emoji: book.emoji || copy.emoji,
    ipa: book.ipa || copy.ipa,
    translation: book.translation || copy.translation,
  };
}

/**
 * Folds the copies Look up saved of a book's sentence before LYR-408 (the same line with no song or book) into
 * that sentence's book context. A copy with another meaning stays, so no meaning is lost. Words with no copy
 * are the same objects.
 */
export function foldBookLineCopies(words: WordEntry[]): WordEntry[] {
  return words.map((word) => {
    if (!word.contexts?.some((c) => c.bookId)) return word;
    const contexts = [...word.contexts];
    for (let i = contexts.length - 1; i >= 0; i--) {
      const copy = contexts[i];
      if (copy.bookId || copy.songId || !copy.context?.trim()) continue;
      const lines = contexts.flatMap((c, at) => (c.bookId && sameText(c.context, copy.context) ? [at] : []));
      const meaning = meaningKey(copy.definition);
      const into =
        lines.find((at) => meaningKey(contexts[at].definition) === meaning) ??
        lines.find((at) => !meaning || !meaningKey(contexts[at].definition));
      if (into === undefined) continue;
      contexts[into] = withCopy(contexts[into], copy);
      contexts.splice(i, 1);
    }
    return contexts.length === word.contexts.length ? word : { ...word, contexts };
  });
}
