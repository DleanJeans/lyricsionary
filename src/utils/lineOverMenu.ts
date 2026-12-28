/** Room between the held line and the menu under it */
export const LINE_MENU_GAP = 10;
/** The menu keeps this much for its rows, however long the line is; the rest of them scroll */
export const LINE_MENU_MIN = 220;

export interface LineOverMenu {
  /** Where the lyrics scroll to, so the whole line shows over the menu */
  scrollTo: number;
  /** How tall the menu may be, for a line that needs more room than its full height leaves; undefined when it fits */
  maxHeight?: number;
}

/**
 * Puts a held line and its translation right over the menu when they don't fit above it already (LYR-585).
 * All in points from the screen's top, `lineTop` with the lyrics unscrolled.
 */
export function lineOverMenu({ screen, menu, top, lineTop, lineHeight }: { screen: number; /** The menu's full height */ menu: number; /** Where the lyrics can first be read, under the header that stays */ top: number; lineTop: number; lineHeight: number }): LineOverMenu {
  const room = screen - top - lineHeight - LINE_MENU_GAP;
  const height = Math.min(menu, Math.max(room, LINE_MENU_MIN));
  return {
    scrollTo: Math.max(0, Math.round(lineTop + lineHeight + LINE_MENU_GAP - (screen - height))),
    ...(height < menu && { maxHeight: Math.floor(height) }),
  };
}

/** Whether the lyrics are back where they were; phones round where they scroll to */
export const isBack = (y: number, to: number): boolean => Math.abs(y - to) <= 2;
