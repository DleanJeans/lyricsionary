/** The tabs Settings can go back to; Look Up and Settings itself aren't among them */
export const SETTINGS_RETURN_TABS = ['Editor', 'Web', 'Learn', 'Library', 'Songs', 'Words', 'Books', 'Snippets', 'Read'] as const;

/** Where Settings' and Review history's back arrow goes: the tab it was opened from, else Learn's target */
export function settingsBackTarget<T extends { name: string; params?: object }>(from: string | undefined, fallback: T): T | { name: string; params?: object } {
  return from && (SETTINGS_RETURN_TABS as readonly string[]).includes(from) ? { name: from } : fallback;
}
