/** The bars over the text (LYR-566), Liquid Glass on an iPhone and solid on Android: their sizes, and how the plain rows hide */

/** The glass pills: the Book or Song switch, and the buttons at the right */
export const GLASS_BAR_HEIGHT = 40;
/** The Word Editor's Wiktionary | Google and Save, at the bottom, under the thumb */
export const GLASS_SOURCE_HEIGHT = 48;
/** From the screen's bottom to them: just over the home indicator */
export const glassSourceBottom = (insetBottom: number) => Math.max(insetBottom - 6, 12);
/** Over and under them in Android's solid bar, which ends above the system's own buttons */
export const SOLID_SOURCE_PADDING = 8;
/** How much of the screen's bottom they cover */
export const sourceBarSpace = (solid: boolean, insetBottom: number) =>
  GLASS_SOURCE_HEIGHT + (solid ? 2 * SOLID_SOURCE_PADDING + insetBottom : glassSourceBottom(insetBottom));
/** Android's solid top bar reaches this far under its pills */
export const SOLID_BAR_BELOW = 8;
/** And this far over the screen's edge */
export const SOLID_BAR_OVER = 2;
/** A pill on a solid bar, over either of the bar's two colors */
export const SOLID_PILL = 'rgba(255, 255, 255, 0.07)';
/** Under this the pills with names are tighter */
export const NARROW_PHONE = 370;
/** From the glass to the first plain row */
export const GLASS_BAR_GAP = 10;
/** The fade ends this far under the glass, so the text doesn't stop at an edge */
export const GLASS_FADE_BELOW = 34;
/** Brighter than the muted grey, which is hard to read over glass */
export const GLASS_ICON = '#D4D4E4';

/** A move this big between two scroll events is the page being put somewhere, or rows joining above it, not a finger */
const JUMP = 300;

/**
 * How far the plain rows are slid up after the text scrolls from `from` to `to`: as the Library's rows (LYR-553), they
 * leave with a scroll down and come back with any scroll up. Only a finger hides them. The page also moves by itself: a
 * book opens in the middle of its chapter, and the voice or the song scrolls along.
 */
export function glassHiddenAfter(hidden: number, from: number, to: number, height: number, byHand: boolean): number {
  'worklet';
  const moved = byHand && Math.abs(to - from) < JUMP ? to - from : 0;
  return Math.max(0, Math.min(hidden + moved, height, to));
}

/** The fade behind the glass comes in as the rows leave: with the rows there, they have a background of their own */
export const glassFadeOpacity = (hidden: number): number => {
  'worklet';
  return Math.max(0, Math.min(1, hidden / 60));
};

/** Dark under the clock, lighter behind the glass, gone a little under it. `top` is the room over the glass */
export function glassFade(top: number, rgb = '15, 15, 26'): string {
  const height = top + GLASS_BAR_HEIGHT + GLASS_FADE_BELOW;
  const at = (y: number) => `${Math.round((y / height) * 100)}%`;
  return `linear-gradient(to bottom, rgba(${rgb}, 0.96) 0%, rgba(${rgb}, 0.9) ${at(top - 11)}, rgba(${rgb}, 0.5) ${at(top + 7)}, rgba(${rgb}, 0.26) ${at(height - 38)}, rgba(${rgb}, 0) 100%)`;
}
