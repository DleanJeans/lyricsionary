import type { WordRect } from '../components/SelectableTranslation';

/**
 * A word's box for a drag across words. On web, onLayout only fires when a box changes size (a ResizeObserver),
 * not when it moves, so after the text reflows (the page narrows for the Word Editor panel, the window is
 * resized) the measured places are stale and a drag picks words elsewhere. The word's node is kept with its box
 * to be measured again as the drag happens. Native fires onLayout on moves too, and its boxes are used as they are.
 */
export type MeasuredRect = WordRect & { node?: unknown };

export const measuredRect = (event: { nativeEvent: { layout: WordRect; target?: unknown } }): MeasuredRect => ({
  ...event.nativeEvent.layout,
  node: event.nativeEvent.target,
});

type Box = { left: number; top: number; width: number; height: number };

/** The boxes where the words are drawn now, relative to the view the gesture event's x and y are in */
export function liveRects(
  rects: (MeasuredRect | undefined)[],
  at: { x: number; y: number; absoluteX: number; absoluteY: number },
): (MeasuredRect | undefined)[] {
  const left = at.absoluteX - at.x;
  const top = at.absoluteY - at.y;
  return Array.from(rects, (rect) => {
    const node = rect?.node as { getBoundingClientRect?: () => Box; isConnected?: boolean } | undefined;
    if (!node?.getBoundingClientRect || node.isConnected === false) return rect;
    const box = node.getBoundingClientRect();
    return { x: box.left - left, y: box.top - top, width: box.width, height: box.height, node };
  });
}
