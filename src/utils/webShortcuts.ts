/**
 * Web keyboard shortcuts (LYR-474): a control says its key with `shortcut('P')`, and Alt (⌥ on Mac) plus that key
 * presses it (hooks/useWebShortcuts.ts). '⇧…' keys are the Word Editor's, 'Esc' goes back or closes, 'Find' only
 * labels a search button with Ctrl F (useFindShortcut handles it).
 */
export const shortcut = (key: string) => ({ dataSet: { shortcut: key } }) as object;

/** A ⋮ button holding controls with these keys (separated by spaces): the key opens the menu and presses the one inside */
export const shortcutMenu = (...keys: string[]) => ({ dataSet: { shortcutMenu: keys.join(' ') } }) as object;

export type ShortcutKeyEvent = { key: string; code?: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean };

const PUNCTUATION: Record<string, string> = { Comma: ',', Backslash: '\\' };

/**
 * The shortcut this Alt keydown stands for, or null. A letter is the one printed on the key where that's a Latin
 * letter (AZERTY, Dvorak), else the physical key (Mac Option types å, ∑…; Cyrillic, Korean). Numbers are always
 * the physical key. Ctrl with Alt is AltGr, so it never counts.
 */
export function shortcutOf(e: ShortcutKeyEvent): string | null {
  if (!e.altKey || e.ctrlKey || e.metaKey) return null;
  const code = e.code ?? '';
  const digit = /^Digit([0-9])$/.exec(code)?.[1];
  const letter = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : /^Key([A-Z])$/.exec(code)?.[1];
  const key = digit ?? (e.key === ',' || e.key === '\\' ? e.key : letter ?? PUNCTUATION[code]);
  if (!key) return null;
  return e.shiftKey ? `⇧${key}` : key;
}

/** What a hint says for a control's key */
export function shortcutHint(key: string, mac: boolean): string {
  if (key === 'Find') return mac ? '⌘F' : 'Ctrl F';
  return key;
}
