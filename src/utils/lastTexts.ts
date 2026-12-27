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
