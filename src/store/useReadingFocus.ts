import { create } from 'zustand';

/**
 * Hide reading UI (LYR-214): the Read screen's full-screen mode. While on, the Read screen draws only the book
 * and the tab bar (and the wide sidebar) stays out of the way while Read is the tab shown.
 */
export const useReadingFocus = create<{ hidden: boolean; setHidden: (hidden: boolean) => void }>((set) => ({
  hidden: false,
  setHidden: (hidden) => set({ hidden }),
}));

/** Whether the tab bar hides: only on the Read tab, while its UI is hidden */
export const tabBarHiddenFor = (routeName: string | undefined, hidden: boolean) => hidden && routeName === 'Read';
