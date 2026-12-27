import type { AppMode } from '../types';

/** The tabs Settings can go back to; Look Up and Settings itself aren't among them */
export const SETTINGS_RETURN_TABS = ['Editor', 'Web', 'Learn', 'Library', 'Songs', 'Words', 'Books', 'Snippets', 'Read'] as const;

/** Where Settings' back arrow goes: the tab it was opened from, else Learn (where the app opens), or the
 * reader in Books mode, so going back never switches modes (LYR-187) */
export function settingsBackTarget(from: string | undefined, mode?: AppMode): string {
  if (from && (SETTINGS_RETURN_TABS as readonly string[]).includes(from)) return from;
  return mode === 'books' ? 'Read' : 'Learn';
}
