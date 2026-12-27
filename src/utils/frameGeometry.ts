/**
 * Where a selected word's frame goes (LYR-463), from the letters rather than the line box, so it looks the same
 * at every line spacing and on every platform, which all center the font in its line. Sizes are Google Sans', in ems.
 */

/** The baseline sits this far under the middle of its line: (ascent - descent) / 2 */
const BASELINE = 0.34;
const ASCENDER = 0.74;
/** A capital with an accent, e.g. É */
const ACCENTED_CAPITAL = 0.91;
const DESCENDER = 0.23;
const SPACE = 0.232;
/** The room wide spacing adds, a margin on both sides of the space */
const WIDE_SPACE = 0.6;
/** Of the space to the next word, how much a side may take */
const SPACE_SHARE = 0.75;
const MIN_SIDE = 1.5;
/** A side with no space next to it, e.g. before a comma */
export const TIGHT_SIDE = 1;

export const spaceBetween = (fontSize: number, wide: boolean): number => fontSize * (SPACE + (wide ? WIDE_SPACE : 0));

/** How far a side stands off the word: the slider's padding, stopping short of the next word */
export const frameSide = (padding: number, space: number): number =>
  Math.max(TIGHT_SIDE, Math.min(Math.max(padding, MIN_SIDE), space * SPACE_SHARE));

/**
 * The frame's height and its bottom from the word's line box. It leaves the same room over the word's ascenders
 * as under its baseline, or under its descenders when it has them. `joined` words of a phrase all take the same.
 */
export function frameHeight({ letters, fontSize, lineHeight, padding, joined }: {
  letters: string;
  fontSize: number;
  lineHeight: number;
  padding: number;
  joined?: boolean;
}): { bottom: number; height: number } {
  // Room inside the border, 1px at the least
  const room = 2.5 + padding / 2;
  const top = !joined && /[À-ÖØ-Þ]|[Ạ-ỹ]/.test(letters) ? ACCENTED_CAPITAL : ASCENDER;
  const under = joined || /[gjpqyçşţęą()[\]]/.test(letters) ? DESCENDER : 0;
  return {
    bottom: lineHeight / 2 - (BASELINE + under) * fontSize - room,
    height: (top + under) * fontSize + 2 * room,
  };
}
