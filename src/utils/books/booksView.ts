import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** How the Books list shows books (LYR-243): cards in a list, or a grid of covers. Kept on this device. */
export type BooksView = 'list' | 'grid';

export const BOOKS_VIEW_KEY = '@lyricsionary_books_view';

/** A saved view, or the list for anything else */
export function parseBooksView(value: unknown): BooksView {
  return value === 'grid' ? 'grid' : 'list';
}

interface BooksViewState {
  view: BooksView;
  setView: (view: BooksView) => void;
}

export const useBooksView = create<BooksViewState>((set) => ({
  view: 'list',
  setView: (view) => {
    set({ view });
    AsyncStorage.setItem(BOOKS_VIEW_KEY, view).catch((e) => console.error('Failed to save the Books view', e));
  },
}));

AsyncStorage.getItem(BOOKS_VIEW_KEY)
  .then((saved) => {
    if (saved !== null) useBooksView.setState({ view: parseBooksView(saved) });
  })
  .catch((e) => console.error('Failed to load the Books view', e));

/** What the Books header's view button switches to (LYR-251) */
export function otherBooksView(view: BooksView): BooksView {
  return view === 'grid' ? 'list' : 'grid';
}
