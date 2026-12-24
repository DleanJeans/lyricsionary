// Web: Ctrl+F / Cmd+F opens a screen's own search instead of the browser's find.
export type KeyLike = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean };

export function isFindShortcut(e: KeyLike): boolean {
  return (e.key === 'f' || e.key === 'F') && !!(e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
}

export type FindShortcutState = {
  /** Whether the screen is the one in use */
  focused: boolean;
  /** Whether it has something to search */
  canFind: boolean;
  searchOpen: boolean;
};

// 'open' = open the search and focus it, 'focus' = it is already open, 'close' = Esc, null = leave the browser alone
export function findShortcutAction(e: KeyLike, s: FindShortcutState): 'open' | 'focus' | 'close' | null {
  if (!s.focused) return null;
  if (e.key === 'Escape') return s.searchOpen ? 'close' : null;
  if (!s.canFind || !isFindShortcut(e)) return null;
  return s.searchOpen ? 'focus' : 'open';
}
