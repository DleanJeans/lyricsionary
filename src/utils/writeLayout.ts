/** Write mode's own width at which What's on your mind and My translation sit side by side (LYR-144) */
export const WRITE_SIDE_BY_SIDE_WIDTH = 560;
/** Write mode's own width at which Saved stays open in a right panel instead of a tab (LYR-144) */
export const WRITE_PANEL_WIDTH = 1000;
/** The right panel's width: Saved, or Word Details after a word is clicked */
export const WRITE_PANEL_SIZE = 380;

export interface WriteLayout {
  /** What's on your mind and My translation side by side, and DeepL's and yours after Check */
  sideBySide: boolean;
  /** Saved (or Word Details) in a right panel, so the New | Saved tabs go away */
  panel: boolean;
}

/** How Write mode lays out at its own width (0 before it is measured: the phone layout) */
export function writeLayout(width: number): WriteLayout {
  return { sideBySide: width >= WRITE_SIDE_BY_SIDE_WIDTH, panel: width >= WRITE_PANEL_WIDTH };
}

/** Ctrl+Enter (Cmd+Enter on a Mac) checks from either box on web */
export function isCheckShortcut(e: { key?: string; ctrlKey?: boolean; metaKey?: boolean } | undefined): boolean {
  return !!e && e.key === 'Enter' && (!!e.ctrlKey || !!e.metaKey);
}
