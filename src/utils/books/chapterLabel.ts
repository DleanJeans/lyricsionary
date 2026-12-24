/**
 * The font of the chapter selector's label (LYR-356): the button keeps its 40px height whatever the chapter is called.
 * Two lines fit at the normal size; a title too long for two gets a smaller one with three. Nothing is cut.
 */
export function chapterLabelFont(length: number, width: number, fontScale = 1): { fontSize: number; lineHeight: number } {
  // About half the font size a character, so two lines of 14px hold this many
  const fitsTwoLines = 2 * Math.floor(width / (7.4 * fontScale));
  return width > 0 && length > fitsTwoLines ? { fontSize: 11, lineHeight: 12 } : { fontSize: 14, lineHeight: 17 };
}
