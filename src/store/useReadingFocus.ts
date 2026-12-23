import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist } from '../services/storageWrites';

/** How the Read screen was left: kept on this device so a reload opens it the same way (not synced) */
export const READ_VIEW_KEY = '@lyricsionary_read_view';

interface ReadingFocusState {
  /**
   * Hide reading UI (LYR-214): the Read screen's full-screen mode. While on, the Read screen draws only the book
   * and the tab bar (and the wide sidebar) stays out of the way while Read is the tab shown.
   */
  hidden: boolean;
  /** The cover and title shrunk into the mini-cover on the button row (LYR-227) */
  coverMini: boolean;
  /** Reads the saved view, before the app first draws */
  load: () => Promise<void>;
  setHidden: (hidden: boolean) => void;
  setCoverMini: (coverMini: boolean) => void;
}

export const useReadingFocus = create<ReadingFocusState>((set, get) => {
  const change = (next: Partial<Pick<ReadingFocusState, 'hidden' | 'coverMini'>>) => {
    const now = get();
    if (Object.entries(next).every(([k, v]) => now[k as keyof typeof next] === v)) return;
    set(next);
    persist(READ_VIEW_KEY, () => JSON.stringify({ hidden: get().hidden, coverMini: get().coverMini })).catch((e) =>
      console.warn('Saving the Read view failed', e),
    );
  };
  return {
    hidden: false,
    coverMini: false,
    load: async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(READ_VIEW_KEY)) ?? 'null');
        if (saved) set({ hidden: saved.hidden === true, coverMini: saved.coverMini === true });
      } catch (e) {
        console.warn('Reading the Read view failed', e);
      }
    },
    setHidden: (hidden) => change({ hidden }),
    setCoverMini: (coverMini) => change({ coverMini }),
  };
});

/** Whether the tab bar hides: only on the Read tab, while its UI is hidden */
export const tabBarHiddenFor = (routeName: string | undefined, hidden: boolean) => hidden && routeName === 'Read';
