/** The tabs of the sidebar's progress, of Settings (LYR-306) and of Word Details (LYR-332). Each opens on the one used last on this device (not synced) */

export type SidebarTab = 'today' | 'progress' | 'songs';
export const SIDEBAR_TABS: { key: SidebarTab; label: string; icon: 'sunny-outline' | 'stats-chart-outline' | 'musical-notes-outline' }[] = [
  { key: 'today', label: 'Today', icon: 'sunny-outline' },
  { key: 'progress', label: 'Progress', icon: 'stats-chart-outline' },
  { key: 'songs', label: 'Songs', icon: 'musical-notes-outline' },
];
export const SIDEBAR_TAB_KEY = '@lyricsionary_sidebar_tab';
export const isSidebarTab = (v: unknown): v is SidebarTab => SIDEBAR_TABS.some((t) => t.key === v);

export type SettingsTab = 'general' | 'learning' | 'books' | 'anki' | 'data' | 'dev';
export const SETTINGS_TABS = [
  { key: 'general', label: 'General', icon: 'settings-outline' },
  { key: 'learning', label: 'Learning', icon: 'school-outline' },
  { key: 'books', label: 'Books', icon: 'library-outline' },
  { key: 'anki', label: 'Anki', icon: 'albums-outline' },
  { key: 'data', label: 'Data', icon: 'archive-outline' },
  { key: 'dev', label: 'Dev', icon: 'construct-outline' },
] as const satisfies readonly { key: SettingsTab; label: string; icon: string }[];
export const SETTINGS_TAB_KEY = '@lyricsionary_settings_tab';
export const isSettingsTab = (v: unknown): v is SettingsTab => SETTINGS_TABS.some((t) => t.key === v);

export type WordTab = 'word' | 'meanings' | 'skills';
export const WORD_TABS = [
  { key: 'word', label: 'Word', icon: 'text-outline' },
  { key: 'meanings', label: 'Meanings', icon: 'document-text-outline' },
  { key: 'skills', label: 'Skills', icon: 'barbell-outline' },
] as const satisfies readonly { key: WordTab; label: string; icon: string }[];
export const WORD_TAB_KEY = '@lyricsionary_word_tab';
export const isWordTab = (v: unknown): v is WordTab => WORD_TABS.some((t) => t.key === v);

/** The room Settings' six names need side by side with their icons; with less, each icon goes above its name */
export const SETTINGS_PILLS_WIDTH = 700;
export const settingsTabsAsPills = (room: number) => room >= SETTINGS_PILLS_WIDTH;

/** From this width the web sidebar's three tabs have icons too; below it, and in the phone's drawer, only their names */
export const SIDEBAR_TAB_ICONS_WIDTH = 320;
