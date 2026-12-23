import { startPointerDrag } from '../src/utils/pointerDrag';
import {
  isPopoverSize,
  POPOVER_MARGIN,
  POPOVER_MIN_HEIGHT,
  POPOVER_MIN_WIDTH,
  popoverEdges,
  popoverPlace,
  resizePopover,
} from '../src/utils/books/wordDetailsPlace';

const area = { width: 900, height: 700 };
const word = { x: 300, y: 40, width: 80, height: 30 };

// LYR-289: the Word Details popover resizes by its edges
describe('resizing the Word Details popover', () => {
  const start = popoverPlace(word, area)!;

  it('has no handle on the edge by the word', () => {
    expect(popoverEdges(true).some((e) => e.y === 'top')).toBe(false);
    expect(popoverEdges(false).some((e) => e.y === 'bottom')).toBe(false);
    expect(popoverEdges(true)).toHaveLength(5);
  });

  it('moves the dragged edge and keeps the opposite one', () => {
    const right = resizePopover(start, { x: 'right' }, 50, 0, area);
    expect(right).toEqual({ size: { width: start.width + 50 }, left: start.left });
    const left = resizePopover(start, { x: 'left' }, -50, 0, area);
    expect(left).toEqual({ size: { width: start.width + 50 }, left: start.left - 50 });
  });

  it('resizes both ways from a corner, above the word too', () => {
    const above = popoverPlace({ ...word, y: 600 }, area)!;
    const next = resizePopover(above, { x: 'right', y: 'top' }, 20, 100, area);
    expect(next.size).toEqual({ width: above.width + 20, height: above.height - 100 });
    const placed = popoverPlace({ ...word, y: 600 }, area, next.size, next.left)!;
    expect(placed.left).toBe(above.left);
    expect(placed.top + placed.height).toBe(above.top + above.height);
  });

  it('stops at the smallest size and at the page margins', () => {
    expect(resizePopover(start, { x: 'right', y: 'bottom' }, -999, -999, area).size).toEqual({
      width: POPOVER_MIN_WIDTH,
      height: POPOVER_MIN_HEIGHT,
    });
    const wide = resizePopover(start, { x: 'right', y: 'bottom' }, 999, 999, area);
    expect(start.left + wide.size.width!).toBe(area.width - POPOVER_MARGIN);
    expect(start.top + wide.size.height!).toBe(area.height - POPOVER_MARGIN);
    expect(resizePopover(start, { x: 'left' }, -999, 0, area).left).toBe(POPOVER_MARGIN);
  });

  it('opens at the saved size, cut to what the page has room for', () => {
    expect(popoverPlace(word, area, { width: 500, height: 300 })).toMatchObject({ width: 500, height: 300 });
    const small = popoverPlace(word, { width: 400, height: 500 }, { width: 800, height: 900 })!;
    expect(small.width).toBe(400 - 2 * POPOVER_MARGIN);
    expect(small.top + small.height).toBe(500 - POPOVER_MARGIN);
  });

  it('drops a broken saved size', () => {
    expect(isPopoverSize({ width: 500 })).toBe(true);
    expect(isPopoverSize({ width: 'big' })).toBe(false);
    expect(isPopoverSize(null)).toBe(false);
  });

  it('follows the pointer both ways while dragging', () => {
    const listeners: Record<string, (e: never) => void> = {};
    const win = {
      addEventListener: (type: string, fn: (e: never) => void) => (listeners[type] = fn),
      removeEventListener: () => {},
      document: { body: { style: {} as Record<string, string> } },
    };
    const onEnd = vi.fn();
    startPointerDrag({ clientX: 10, clientY: 20 }, { onMove: () => {}, onEnd, cursor: 'ns-resize' }, win);
    expect(win.document.body.style.cursor).toBe('ns-resize');
    listeners.pointerup({ clientX: 15, clientY: 50 } as never);
    expect(onEnd).toHaveBeenCalledWith(5, 30);
  });
});
