import { startTransition } from 'react';
import { afterPaint } from './afterPaint';

type Navigation = { addListener: (type: any, listener: () => void) => () => void };

let waiting = new Set<() => void>();

/** Every part that catches up on one return does it in the same go, so the screen is drawn once, not once per part */
function catchUpTogether(work: () => void) {
  waiting.add(work);
  if (waiting.size > 1) return;
  void afterPaint(() => {
    const all = waiting;
    waiting = new Set();
    startTransition(() => all.forEach((run) => run()));
  });
}

/**
 * For a screen that kept what it showed while another one was over it (LYR-333). Going back shows it as it was
 * left, at once; `catchUp` runs after that frame, with its redraw split into small pieces, so the next tap or
 * press of Back isn't held up by it. Done in the same go as coming back, the redraw of a whole song or book page
 * kept the screen being left up until it finished. `leave` runs at once, and a screen left again before it
 * caught up doesn't.
 */
export function onShownAgain(navigation: Navigation, catchUp: () => void, leave: () => void): () => void {
  let shown = false;
  const run = () => {
    if (shown) catchUp();
  };
  const offFocus = navigation.addListener('focus', () => {
    shown = true;
    catchUpTogether(run);
  });
  const offBlur = navigation.addListener('blur', () => {
    shown = false;
    leave();
  });
  return () => {
    shown = false;
    offFocus();
    offBlur();
  };
}
