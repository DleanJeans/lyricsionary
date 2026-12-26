/** How much of the screen a keyboard is taken to cover until its height is known */
export const GUESSED_COVER = 0.4;
/** The height is the keyboard's own once it has stopped changing this long */
export const SETTLED_MS = 60;

interface KeyboardTrackerOptions {
  /** The bottom edge of the app's window, where a height is measured up from */
  bottom: () => number;
  /** The keyboard's top edge, or null while there is no keyboard */
  onTop: (top: number | null) => void;
  /** Android can say the keyboard is up before it knows how tall it is; elsewhere a height of 0 is right */
  canComeEarly: boolean;
}

/**
 * Where the keyboard's top edge is (LYR-416). Android sends keyboardDidShow once, as soon as the keyboard counts as
 * visible. The first time it opens that is before it has been laid out, so the event has no height (0, or less the
 * system navbar) and puts its top at the bottom of the screen, and no other event follows. The live height, which
 * follows the keyboard as it slides in, then says where it is; until it does, the keyboard is taken to cover a
 * usual share of the screen.
 */
export function createKeyboardTracker({ bottom, onTop, canComeEarly }: KeyboardTrackerOptions) {
  let up = false;
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    shown({ screenY, height }: { screenY: number; height: number }) {
      up = true;
      onTop(canComeEarly && height <= 0 ? bottom() * (1 - GUESSED_COVER) : screenY);
    },
    hidden() {
      up = false;
      clearTimeout(timer);
      onTop(null);
    },
    /** The keyboard's live height, on every change */
    height(height: number) {
      const falling = height <= last;
      last = height;
      // Sliding out after it was hidden
      if (!up && falling) return;
      clearTimeout(timer);
      timer = setTimeout(() => onTop(height > 0 ? bottom() - height : null), SETTLED_MS);
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
