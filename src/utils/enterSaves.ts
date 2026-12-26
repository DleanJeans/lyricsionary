/** Spread on a Word Editor field where Enter on web presses Save (LYR-462); other fields keep their own Enter */
export const ENTER_SAVES = { dataSet: { enterSaves: 'true' } } as object;

/**
 * Whether this keydown is Enter in one of the marked fields inside `root`. Shift+Enter, a held key and the Enter
 * that confirms a word in an input method (Korean, Chinese) don't count.
 */
export function isSaveEnter(e: KeyboardEvent, root: { contains: (node: Node) => boolean } | null): boolean {
  if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return false;
  // Safari reports the confirming Enter after composition ends, only its key code 229 tells
  if (e.isComposing || e.keyCode === 229) return false;
  const target = e.target as HTMLElement | null;
  return !!target?.dataset?.enterSaves && !!root?.contains(target);
}
