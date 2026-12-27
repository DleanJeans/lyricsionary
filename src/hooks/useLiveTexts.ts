import { useMemo } from 'react';
import { useBooks } from '../store/useBooks';
import { useLastTexts } from '../store/useLastTexts';
import { useSnippets } from '../store/useSnippets';
import { useStore } from '../store/useStore';
import { liveTexts, type LiveText } from '../utils/lastTexts';
import { useStoreWhileShown } from './useStoreWhileShown';

/** The texts opened last that are still here, newest first (LYR-494) */
export function useLiveTexts(): LiveText[] {
  const texts = useLastTexts((s) => s.texts);
  const songs = useStoreWhileShown((s) => s.songs);
  const books = useBooks((s) => s.books);
  const snippets = useSnippets((s) => s.snippets);
  return useMemo(() => liveTexts(texts, { songs, books, snippets }), [texts, songs, books, snippets]);
}

/** The text opened last, as things are now */
export const currentLastText = (): LiveText | undefined =>
  liveTexts(useLastTexts.getState().texts, { songs: useStore.getState().songs, books: useBooks.getState().books, snippets: useSnippets.getState().snippets })[0];
