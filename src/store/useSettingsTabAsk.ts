import { create } from 'zustand';
import type { SettingsTab } from '../utils/panelTabs';

/**
 * The tab Settings was asked to open on (LYR-306): General from the sidebar's name. Settings takes it, then clears
 * it, so asking again works after looking at another tab. Not a route param, which stays the same the second time.
 */
export const useSettingsTabAsk = create<{ ask: SettingsTab | null }>(() => ({ ask: null }));
