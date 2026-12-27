import type { LastText } from '../store/useLastTexts';
import type { Book, Snippet, Song } from '../types';
import { snippetBookId, snippetSource } from './snippets/snippets';

/** A text of the last-opened list as it is now */
export type LiveText = LastText & { title: string; author?: string };

/** The last texts that are still here: a deleted one is skipped */
export function liveTexts(texts: LastText[], { songs, books, snippets }: { songs: Song[]; books: Book[]; snippets: Snippet[] }): LiveText[] {
  return texts.flatMap((t): LiveText[] => {
    if (t.kind === 'song') {
      const song = songs.find((s) => s.id === t.id);
      return song ? [{ ...t, title: song.songName, author: song.artistName }] : [];
    }
    if (t.kind === 'book') {
      const book = books.find((b) => b.id === t.id);
      return book ? [{ ...t, title: book.title, author: book.author }] : [];
    }
    const snippet = snippets.find((s) => s.id === t.id);
    return snippet ? [{ ...t, title: snippet.text, author: snippetSource(snippet) }] : [];
  });
}

/** The id the reader opens a book or snippet by */
export const readerId = (text: Pick<LastText, 'kind' | 'id'>): string => (text.kind === 'snippet' ? snippetBookId(text.id) : text.id);

export type LearnRoute = 'Learn' | 'Read';

/** Where the Learn tab goes (LYR-494): whichever of Learn and the reader showed last, else the text opened last */
export function learnTarget(shown: LearnRoute | null, last: Pick<LastText, 'kind' | 'id'> | undefined): { name: LearnRoute; params?: object } {
  if (shown) return { name: shown };
  if (!last) return { name: 'Learn' };
  return last.kind === 'song' ? { name: 'Learn', params: { songId: last.id } } : { name: 'Read', params: { bookId: readerId(last) } };
}
