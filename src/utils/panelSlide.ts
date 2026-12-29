/**
 * The review's Skills panel goes out of the way of the bottom cards exactly as far as the quiz is scrolled, and
 * comes back the same way (LYR-621). The scroll view reaches down behind the panel, and Look up / Next and the panel
 * slide over it, so nothing is laid out again while scrolling.
 *
 * `viewport` is the scroll view's full height, `content` its content's without the room added at the end, and `panel`
 * the panel's height.
 */
export interface PanelScroll {
  viewport: number;
  content: number;
  panel: number;
}

/** How far the content reaches under the panel while the panel is up */
function overflow({ viewport, content, panel }: PanelScroll): number {
  'worklet';
  return content - viewport + panel;
}

/**
 * Room to leave at the content's end. The whole panel where it stays put, so the end can be scrolled clear of it.
 * While it moves with the scroll, only as much as it still covers at the end: none when there's enough to scroll,
 * else half of what's under it is scrolled up and the panel goes down the other half.
 */
export function endRoom(sizes: PanelScroll, moves: boolean): number {
  'worklet';
  if (!moves) return sizes.panel;
  return sizes.panel - Math.min(Math.max(0, overflow(sizes)), 2 * sizes.panel) / 2;
}

/** How far the panel is down at this scroll offset: a pixel for each pixel scrolled over the last stretch */
export function panelHidden(offset: number, sizes: PanelScroll): number {
  'worklet';
  if (!sizes.viewport || !sizes.panel) return 0;
  const room = endRoom(sizes, true);
  const hides = sizes.panel - room;
  const end = Math.max(0, overflow(sizes) + room - sizes.panel);
  // An iPhone bounces past the end, which pulls the panel back up with the content (LYR-575)
  if (offset > end) return Math.max(0, Math.min(hides, end) - (offset - end));
  return Math.min(Math.max(0, offset - (end - hides)), hides);
}

/** The offset that brings `bottom` of the content above the buttons, with the panel on its way down */
export function offsetShowing(bottom: number, sizes: PanelScroll): number {
  const room = endRoom(sizes, true);
  const hides = sizes.panel - room;
  const start = Math.max(0, overflow(sizes) + room - sizes.panel) - hides;
  // What has to be scrolled when the panel stays up
  const needed = bottom - (sizes.viewport - sizes.panel);
  if (needed <= start) return needed;
  return needed - start >= 2 * hides ? needed - hides : (needed + start) / 2;
}
