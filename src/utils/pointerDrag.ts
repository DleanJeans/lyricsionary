// Mouse drag for resize handles on web. PanResponder's mouse handling loses the drag in
// Firefox-based browsers (Firefox, Zen): the mousedown starts a text selection / native drag and
// the move events stop reaching the handle. Pointer events on the window, with the default action
// prevented and the text selection switched off while dragging, work in every browser.

export interface PointerDragHandlers {
  onStart?: () => void;
  onMove: (dx: number, dy: number) => void;
  onEnd: (dx: number, dy: number) => void;
  /** The mouse cursor while dragging; the column resizers' by default */
  cursor?: string;
}

interface PointerLike {
  clientX: number;
  clientY?: number;
  pointerId?: number;
  button?: number;
  preventDefault?: () => void;
  stopPropagation?: () => void;
  currentTarget?: unknown;
}

interface WindowLike {
  addEventListener: (type: string, fn: (e: never) => void) => void;
  removeEventListener: (type: string, fn: (e: never) => void) => void;
  document?: { body?: { style: Record<string, string> } };
}

/** Starts following a drag from a pointerdown; returns a function that stops it early. */
export function startPointerDrag(down: PointerLike, handlers: PointerDragHandlers, win: WindowLike): () => void {
  if (down.button != null && down.button !== 0) return () => {};
  down.preventDefault?.();
  down.stopPropagation?.();
  const startX = down.clientX;
  const startY = down.clientY ?? 0;
  const target = down.currentTarget as { setPointerCapture?: (id: number) => void } | undefined;
  try {
    if (down.pointerId != null) target?.setPointerCapture?.(down.pointerId);
  } catch {
    // Capture is a nicety; the window listeners below still see the moves
  }
  const body = win.document?.body?.style;
  const oldSelect = body?.userSelect;
  const oldCursor = body?.cursor;
  if (body) {
    body.userSelect = 'none';
    body.cursor = handlers.cursor ?? 'col-resize';
  }
  handlers.onStart?.();
  let lastDx = 0;
  let lastDy = 0;
  const follow = (e: PointerLike) => {
    lastDx = e.clientX - startX;
    lastDy = (e.clientY ?? startY) - startY;
  };
  const move = (e: PointerLike) => {
    e.preventDefault?.();
    follow(e);
    handlers.onMove(lastDx, lastDy);
  };
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    win.removeEventListener('pointermove', move as (e: never) => void);
    win.removeEventListener('pointerup', up as (e: never) => void);
    win.removeEventListener('pointercancel', cancel);
    if (body) {
      body.userSelect = oldSelect ?? '';
      body.cursor = oldCursor ?? '';
    }
  };
  const up = (e: PointerLike) => {
    follow(e);
    stop();
    handlers.onEnd(lastDx, lastDy);
  };
  // A cancelled pointer has no position, so the drag ends where it last was
  const cancel = () => {
    stop();
    handlers.onEnd(lastDx, lastDy);
  };
  win.addEventListener('pointermove', move as (e: never) => void);
  win.addEventListener('pointerup', up as (e: never) => void);
  win.addEventListener('pointercancel', cancel);
  return stop;
}
