import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** Which of the Books screen's two tabs is open (LYR-488), kept on this device */
export type BooksTab = 'books' | 'snippets';

const BOOKS_TAB_KEY = '@lyricsionary_books_tab';

interface BooksTabState {
  tab: BooksTab;
  setTab: (tab: BooksTab) => void;
}

export const useBooksTab = create<BooksTabState>((set) => ({
  tab: 'books',
  setTab: (tab) => {
    set({ tab });
    AsyncStorage.setItem(BOOKS_TAB_KEY, tab).catch((e) => console.error('Failed to save the Books tab', e));
  },
}));

AsyncStorage.getItem(BOOKS_TAB_KEY)
  .then((saved) => {
    if (saved === 'snippets') useBooksTab.setState({ tab: 'snippets' });
  })
  .catch((e) => console.error('Failed to load the Books tab', e));
