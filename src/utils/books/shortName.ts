/**
 * Long book and chapter names in the Read header (LYR-517): a name that fits in two lines shows whole. A longer
 * one shows its main part, up to the first ":", dash or "(", and the full name is a tap away. Nothing is cut
 * with "...": a name with no such mark keeps every word, in smaller type.
 */
export interface ShortName {
  text: string;
  /** Part of the name is left out */
  cut: boolean;
  /** Still longer than two lines: draw it in smaller type */
  long: boolean;
}

/** A colon before a space ("3:16" stays whole), a dash between spaces, or an opening bracket */
const MARK = /\s*:\s|\s+[-–—]\s+|\s+\(/;
/** A main part that is only a number ("12 - Home") says nothing by itself */
const ONLY_NUMBER = /^(\d+|[IVXLC]+)\.?$/;

/** Estimated from the length, as titleFitsBeside does: web can't report how text wraps */
function fitsTwoLines(name: string, room: number, fontSize: number, fontScale: number): boolean {
  // Before the header is measured every name is taken to fit
  if (room <= 0) return true;
  return Math.ceil((name.length * fontSize * fontScale * 0.53) / room) <= 2;
}

export function shortName(name: string, room: number, fontSize: number, fontScale = 1): ShortName {
  const full = name.trim();
  if (fitsTwoLines(full, room, fontSize, fontScale)) return { text: name, cut: false, long: false };
  const at = full.search(MARK);
  const main = at > 0 ? full.slice(0, at).trim() : '';
  if (!main || ONLY_NUMBER.test(main)) return { text: name, cut: false, long: true };
  return { text: main, cut: true, long: !fitsTwoLines(main, room, fontSize, fontScale) };
}
