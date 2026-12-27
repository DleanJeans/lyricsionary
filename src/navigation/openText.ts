import { autoPlaySong } from '../services/music';
import { downloadBook } from '../services/driveBooks';
import { useBooks } from '../store/useBooks';
import { isReimporting } from '../store/useReimports';
import { useStore } from '../store/useStore';
import type { Book, Song } from '../types';
import { isQuizSongLocked } from '../utils/quizSongLock';
import { findLyricMatch } from '../utils/search';
import { snippetBookId } from '../utils/snippets/ids';

/* Opening a card, the same from its own Library screen, All and Learn's "Opened lately" (LYR-494) */

type Navigation = { navigate: (name: string, params?: object) => void };

/** Opens a song in Learn; false when the quiz has it locked. fillIn opens it with its saved words as gaps */
export function openSongCard(song: Song, navigation: Navigation, { fillIn = false, query = '' }: { fillIn?: boolean; query?: string } = {}): boolean {
  // The song of the quiz question being asked stays shut until it's answered
  if (isQuizSongLocked(song.id)) return false;
  useStore.getState().setIsLoadingSong(true);
  // Defer expensive operations to next tick to avoid blocking navigation
  setTimeout(() => {
    useStore.getState().setCurrentSongId(song.id);
    void useStore.getState().trackSongOpen(song.id);
    void autoPlaySong(song.songName, song.artistName ?? '');
    // Found by searching the lyrics: opens at the line
    const match = query.trim() && !fillIn ? findLyricMatch(song, query) : null;
    const focus = match?.original.trim() ? { line: match.original } : undefined;
    navigation.navigate('Learn', { songId: song.id, fillIn, focus, openKey: Date.now() });
  }, 0);
  return true;
}

export async function openBookCard(book: Book, navigation: Navigation): Promise<void> {
  // Its card says it opens once the reimport is done (LYR-468)
  if (isReimporting(book.id)) return;
  // A book from another device downloads first, then opens at its synced place
  if (book.notHere && !(await downloadBook(book.id))) return;
  useBooks.getState().openBook(book.id);
  navigation.navigate('Read', { bookId: book.id });
}

export const openSnippetCard = (snippetId: string, navigation: Navigation) => navigation.navigate('Read', { bookId: snippetBookId(snippetId) });
