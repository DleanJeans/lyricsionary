// react-native-web's Text has no onLongPress, so on web a hold is timed from its pointer events (LYR-471)
const HOLD_MS = 450;
const MOVE_SLOP = 8;

let timer: ReturnType<typeof setTimeout> | undefined;
let from = { x: 0, y: 0 };
let used = false;

const cancel = () => clearTimeout(timer);

type Point = { nativeEvent: { clientX: number; clientY: number; heldBy?: boolean } };

/** Press and hold handlers for a word. `hold` says whether it did something; if so the release isn't a press */
export function webHoldProps(press: (() => void) | undefined, hold: () => boolean) {
  return {
    onPointerDown: (e: Point) => {
      // A word inside a joined phrase takes the press: the event goes on up (dragging needs it) but is taken
      if (e.nativeEvent.heldBy) return;
      e.nativeEvent.heldBy = true;
      cancel();
      used = false;
      from = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
      timer = setTimeout(() => { used = hold(); }, HOLD_MS);
    },
    onPointerMove: (e: Point) => {
      if (Math.hypot(e.nativeEvent.clientX - from.x, e.nativeEvent.clientY - from.y) > MOVE_SLOP) cancel();
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onPress: () => {
      cancel();
      if (used) used = false;
      else press?.();
    },
  };
}
