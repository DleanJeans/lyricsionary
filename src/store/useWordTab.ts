import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist } from '../services/storageWrites';
import { isWordTab, WORD_TAB_KEY, type WordTab } from '../utils/panelTabs';

/**
 * Word Details' open tab (LYR-332): the one used last on this device, for every word. A store read once
 * when the app starts, not usePersistedState: the web panel is built anew for each word opened from closed, and
 * would show Meanings for a moment before the saved tab.
 */
interface State {
  /** Undefined until the saved one is read, so no other tab shows first */
  tab: WordTab | undefined;
  load: () => Promise<void>;
  set: (tab: WordTab) => void;
}

export const useWordTab = create<State>((set) => ({
  tab: undefined,
  load: () =>
    AsyncStorage.getItem(WORD_TAB_KEY)
      .then((json) => (json ? (JSON.parse(json) as unknown) : null))
      .catch(() => null)
      // A tab picked before the read finished stays
      .then((saved) => set((s) => ({ tab: s.tab ?? (isWordTab(saved) ? saved : 'meanings') }))),
  set: (tab) => {
    set({ tab });
    persist(WORD_TAB_KEY, JSON.stringify(tab)).catch((e) => console.error(`Failed to save ${WORD_TAB_KEY}`, e));
  },
}));

void useWordTab.getState().load();
