/** A grid tile's title as it changes with the version (LYR-535): the old one backspaced, then the new one typed */

const DELETE_MS = 240;
const TYPE_MS = 420;
/** A short title takes less than the full time, so it isn't typed one slow letter at a time */
const DELETE_STEP_MS = 20;
const TYPE_STEP_MS = 34;

export interface TypingFrame {
  /** The whole title being worked on; all of it is laid out, so words don't jump between lines as it's typed */
  title: string;
  /** How many of its characters show */
  shown: number;
  done: boolean;
}

export function typingFrame(from: string, to: string, elapsed: number): TypingFrame {
  const out = Array.from(from).length;
  const into = Array.from(to).length;
  const deleteMs = Math.min(DELETE_MS, out * DELETE_STEP_MS);
  if (elapsed < deleteMs) return { title: from, shown: Math.ceil(out * (1 - elapsed / deleteMs)), done: false };
  const typeMs = Math.min(TYPE_MS, into * TYPE_STEP_MS);
  const part = typeMs ? Math.min(1, (elapsed - deleteMs) / typeMs) : 1;
  return { title: to, shown: Math.floor(into * part), done: part === 1 };
}
