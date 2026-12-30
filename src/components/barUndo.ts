import { useCallback, useSyncExternalStore } from 'react';

/** How long a set bar offers Undo */
export const UNDO_MS = 5000;

/** Puts back what a tap on a bar changed */
export type Undo = () => unknown;

interface Offer {
  undo: Undo;
  /** When it was set: undoing also takes back what was set after it */
  at: number;
  timer: ReturnType<typeof setTimeout>;
}

// Kept outside the components, so an offer outlives the card that saves a new word giving way to the saved word's card
const offers = new Map<string, Offer>();
const listeners = new Set<() => void>();
let version = 0;
let order = 0;
const changed = () => {
  version++;
  listeners.forEach((listener) => listener());
};

const drop = (id: string) => {
  clearTimeout(offers.get(id)?.timer);
  offers.delete(id);
};

/** A bar was just set: offers its Undo for a while. Set again meanwhile, Undo still goes back to before the first tap */
export function offerUndo(scope: string, row: string, undo: Undo) {
  const id = `${scope}\n${row}`;
  const before = offers.get(id);
  clearTimeout(before?.timer);
  const timer = setTimeout(() => {
    drop(id);
    changed();
  }, UNDO_MS);
  offers.set(id, { undo: before?.undo ?? undo, at: before?.at ?? ++order, timer });
  changed();
}

/** The row's Undo, if it still has one */
export function undoOf(scope: string, row: string): Undo | undefined {
  const offer = offers.get(`${scope}\n${row}`);
  if (!offer) return undefined;
  return () => {
    // What was set since goes back too, so its Undo is over as well
    for (const [id, other] of offers) if (id.startsWith(`${scope}\n`) && other.at >= offer.at) drop(id);
    changed();
    offer.undo();
  };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The Undos of one word's bars: `set` runs a bar's change and offers what it gives back */
export function useBarUndos(scope: string) {
  useSyncExternalStore(subscribe, () => version, () => version);
  const set = useCallback(
    async (row: string, run: () => unknown) => {
      const undo = await run();
      if (typeof undo === 'function') offerUndo(scope, row, undo as Undo);
    },
    [scope]
  );
  return { set, undo: (row: string) => undoOf(scope, row) };
}

/** What a word's bars showed as one was tapped, for bars that mount straight after to run on from */
export interface ShownBars {
  skills: { points: number; locked: boolean }[];
  senses: Record<string, number>;
  score: number;
}

const tapped = new Map<string, { shown: ShownBars; at: number }>();

export const rememberShown = (scope: string, shown: ShownBars) => void tapped.set(scope, { shown, at: Date.now() });

export function shownBefore(scope: string): ShownBars | undefined {
  const last = tapped.get(scope);
  return last && Date.now() - last.at < 1500 ? last.shown : undefined;
}
