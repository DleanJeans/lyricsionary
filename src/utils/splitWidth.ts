export const SPLIT_MIN_RIGHT = 300;
export const SPLIT_MIN_LEFT = 360;

/** Width of the right panel of a split, kept so both panels stay usable; 0 (or nothing) when no width was dragged yet */
export function clampSplitWidth(value: unknown, total: number): number {
  if (typeof value !== 'number' || !isFinite(value) || value <= 0) return 0;
  const max = Math.max(SPLIT_MIN_RIGHT, total - SPLIT_MIN_LEFT);
  return Math.round(Math.min(max, Math.max(SPLIT_MIN_RIGHT, value)));
}

/**
 * Style for a panel kept at a dragged width. Not `flex: 0`: on web that becomes `flex: 0 1 0%`, whose
 * 0% basis wins over `width`, so the panel shrank to its narrowest word and couldn't be resized.
 */
export function fixedSplitWidth(width: number) {
  return { flexGrow: 0, flexShrink: 0, flexBasis: width, width };
}

/**
 * Max width of the quiz header's name row in a split: the left half minus the header's 16px side padding,
 * so the song pill ends at the left half's right end instead of the screen's. Null when it spans the screen.
 */
export function quizHeaderRowWidth(inWideQuiz: boolean, leftWidth: number): number | null {
  return inWideQuiz && leftWidth > 32 ? leftWidth - 32 : null;
}

/** Wide layouts keep the search, check and settings buttons right beside the Song/Review/Write switch; narrow ones pin them to the top right */
export function headerButtonsBesideSwitch(isWide: boolean, showSwitch: boolean, inQuiz: boolean): boolean {
  return isWide && showSwitch && !inQuiz;
}

/** Wide layouts (web) have no word card: tapping a word opens Look Up in the right panel; the card stays on phones */
export function opensLookupDirectly(isWide: boolean, inQuiz: boolean, hasOtherPanel: boolean): boolean {
  return isWide && !inQuiz && !hasOtherPanel;
}

/** What Learn does with the right-hand Look Up when a word is tapped: open it, close an open one, or leave it */
export function lookupEffectAction(opensDirectly: boolean, hasWord: boolean): 'open' | 'close' | 'none' {
  if (opensDirectly) return 'open';
  return hasWord ? 'close' : 'none';
}

/** Beside the lyrics, Word Details' header shows its actions (Split, Web tab, Copy, Ignore) as icons when they fit, else in the menu */
export function headerActionsFit(headerWidth: number, actionCount: number): boolean {
  // The close button, the menu button and a title of about 160px, then 36px an icon
  return headerWidth >= 56 + 56 + 160 + actionCount * 36;
}

/** The header's ⋮ menu shows when the actions are collapsed into it, or for what has no icon (Keep IPA on an ignored word) */
export function headerHasOverflow(actionsAsIcons: boolean, hasMenuOnlyItem: boolean): boolean {
  return !actionsAsIcons || hasMenuOnlyItem;
}

/** Learn's header buttons: their width and the gaps between them, and between the switch and the buttons */
export const HEADER_BUTTON_WIDTH = 44;
export const HEADER_BUTTON_GAP = 8;
export const HEADER_SWITCH_GAP = 12;

/**
 * Whether the header buttons become one ⋮ menu: the switch and all of them don't fit in one row, where they
 * would stack (LYR-383). Not before both are measured.
 */
export function headerButtonsCollapse(rowWidth: number, switchWidth: number, buttons: number): boolean {
  if (rowWidth <= 0 || switchWidth <= 0) return false;
  return rowWidth < switchWidth + HEADER_SWITCH_GAP + buttons * HEADER_BUTTON_WIDTH + (buttons - 1) * HEADER_BUTTON_GAP;
}
