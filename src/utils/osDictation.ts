/**
 * Say the word in browsers without speech recognition: the OS's own Dictation (macOS fn fn, Windows
 * Win+H) types what it hears into a box that refuses typed letters, paste and drops, so only a spoken
 * answer gets in. It stops casual typing, not someone using DevTools.
 */

/** The keys that start Dictation on this computer, or null when unknown (phones, Linux) */
export function dictationKeys(userAgent: string): string[] | null {
  if (/iPhone|iPad|Android/i.test(userAgent)) return null;
  if (/Mac/i.test(userAgent)) return ['fn', 'fn'];
  if (/Windows/i.test(userAgent)) return ['Win', 'H'];
  return null;
}

/** A key press that would type into the dictation box: any character, or the paste and drop shortcuts */
export function isTypingKey(e: { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean }): boolean {
  const mod = e.metaKey || e.ctrlKey;
  if (mod) return /^[vy]$/i.test(e.key); // paste, and Ctrl+Y yank on Mac
  return e.key.length === 1;
}

/** Input that doesn't come from Dictation: pasted, dropped, yanked or autofilled text */
export const BLOCKED_INPUT_TYPES = ['insertFromPaste', 'insertFromPasteAsQuotation', 'insertFromDrop', 'insertFromYank', 'insertLink'];
export const isBlockedInput = (inputType: string | undefined) => !!inputType && BLOCKED_INPUT_TYPES.includes(inputType);

/** How long the box waits after the last dictated text before checking it (Dictation adds words as it goes) */
export const DICTATION_SETTLE_MS = 900;

/**
 * Takes the cursor out of the dictation box before it goes away: a page can't switch the OS's
 * Dictation off, but leaving the text box is what may end it, so it isn't still on for the next quiz
 */
export const releaseDictation = (el: { blur?: () => void } | null | undefined) => el?.blur?.();
