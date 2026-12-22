/** How far a screen's content sits in from its sides on a phone (ScreenWrapper's padding) */
export const SCREEN_PADDING = 16;

/**
 * The sides of the sheet over the bottom of a phone screen (WordSheet): in from the screen's as far as the
 * screen's content, the slimmer frame the reader's sheet had (LYR-224), so a song's and a book's sheets look
 * the same. `parentInset` is how far the sheet's parent already sits in, e.g. a padded ScreenWrapper.
 */
export const sheetInset = (parentInset = 0) => {
  const side = Math.max(0, SCREEN_PADDING - parentInset);
  return { left: side, right: side };
};
