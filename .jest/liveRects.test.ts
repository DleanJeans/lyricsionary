import { liveRects, measuredRect } from '../src/utils/liveRects';

describe('Drag across words after the text reflows (LYR-464)', () => {
  const node = (left: number, top: number) => ({ isConnected: true, getBoundingClientRect: () => ({ left, top, width: 40, height: 20 }) });
  // The view the gesture is on starts at 100, 200 in the window
  const at = { x: 5, y: 5, absoluteX: 105, absoluteY: 205 };

  it('measures a word again where it is drawn now, relative to the view dragged on', () => {
    const rect = measuredRect({ nativeEvent: { layout: { x: 0, y: 0, width: 40, height: 20 }, target: node(150, 230) } });
    expect(liveRects([rect, undefined], at)).toMatchObject([{ x: 50, y: 30, width: 40, height: 20 }, undefined]);
  });

  it('keeps the onLayout box without a DOM node, as on native', () => {
    const rect = measuredRect({ nativeEvent: { layout: { x: 7, y: 8, width: 40, height: 20 }, target: 42 } });
    expect(liveRects([rect], at)[0]).toBe(rect);
  });
});
