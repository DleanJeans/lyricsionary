/** When the app was last used: a tap, a scroll, a key, typing or speaking. Time counts only for a while after it (LYR-428) */
let lastTouch = 0;
let readers = 0;

/** Called on every touch: only stores the time, so nothing re-renders */
export function markTouched() {
  lastTouch = Date.now();
}

export const lastTouchedAt = () => lastTouch;

/** For a box's onChangeText: a phone's keyboard touches nothing in the app, so typing says it's in use */
export const typing =
  (change: (text: string) => void) =>
  (text: string) => {
    markTouched();
    change(text);
  };

/** Time goes on counting while a book is read aloud (LYR-419), though nothing is touched; returns how to stop */
export function countWhileReadingAloud() {
  readers++;
  return () => {
    readers--;
  };
}

export const isReadingAloud = () => readers > 0;
