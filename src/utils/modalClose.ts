import { Platform } from 'react-native';

/**
 * iOS drops a popup or file picker asked for while a Modal is still closing, and leaving a screen then can leave the
 * Modal stuck over it: nothing opens again until the app restarts (LYR-528, LYR-529). So they wait here for the close.
 * On Android and web nothing waits.
 */

/** Longer than a Modal's fade or slide: ends the wait for one that never says it's gone */
export const CLOSE_GIVE_UP_MS = 700;

const closing = new Map<object, ReturnType<typeof setTimeout>>();
let waiting: (() => void)[] = [];

/** AppModal says when one starts closing, and when it's gone */
export function modalClosing(modal: object) {
  clearTimeout(closing.get(modal));
  closing.set(modal, setTimeout(() => modalClosed(modal), CLOSE_GIVE_UP_MS));
}

export function modalClosed(modal: object) {
  if (!closing.has(modal)) return;
  clearTimeout(closing.get(modal));
  closing.delete(modal);
  if (closing.size) return;
  const ready = waiting;
  waiting = [];
  ready.forEach((run) => run());
}

/** Runs now, or once no Modal is closing. Returns what calls it off */
export function whenNoModalCloses(run: () => void): () => void {
  if (!closing.size) run();
  else waiting.push(run);
  return () => {
    waiting = waiting.filter((w) => w !== run);
  };
}

/** For what a menu, sheet or popover closes itself to do: open another screen or app */
export function afterModalsClose(run: () => void) {
  if (Platform.OS !== 'ios') return run();
  // By the next turn the close asked for in this tap has been drawn, so the Modal counts as closing
  setTimeout(() => whenNoModalCloses(run), 0);
}

export const modalsClosed = () => new Promise<void>((resolve) => afterModalsClose(resolve));
