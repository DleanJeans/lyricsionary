import type { RootTabParamList, WordContext } from '../types';

type LookupParams = NonNullable<RootTabParamList['WordLookup']>;

/**
 * Which look-up Word Details shows: a new key is a new word (or the same word from another line), whose
 * page starts over with its details drawn just after the header, and with the browser sheet down
 */
export function lookupKeyOf(params: Partial<LookupParams> | undefined): string {
  if (!params) return '';
  const { wordId, word, songId, lyricsLine, occurrence, source, quizLine } = params;
  return [wordId, word, songId, lyricsLine, occurrence, source, quizLine ? 1 : ''].map((v) => v ?? '').join('\u0000');
}

/** How many of a long list's cards to draw first, and how many more each frame after, so a page opens at once */
export const FIRST_CARDS = 6;
export const MORE_CARDS = 12;

/** The cards drawn after one more frame: a few more until all `total` are */
export function moreCards(shown: number, total: number): number {
  return Math.min(total, Math.max(shown, FIRST_CARDS) + MORE_CARDS);
}

/** What a word's unsaved sentences are looked for by, of its saved contexts: their songs and lines */
export function savedContextsKey(contexts: Pick<WordContext, 'context' | 'songId'>[]): string {
  return contexts.map((c) => `${c.songId ?? ''}\u0001${c.context ?? ''}`).join('\u0000');
}
