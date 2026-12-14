import { solidRunBoxes } from '../src/utils/solidRunBoxes';

describe('solidRunBoxes', () => {
  it('joins two neighboring words on one line into one box, seam included', () => {
    const boxes = solidRunBoxes([undefined, { x: 10, y: 0, width: 50, height: 20 }, { x: 61, y: 0, width: 40, height: 20 }, undefined]);
    expect(boxes).toEqual([{ x: 10, y: 0, width: 91, height: 20 }]);
  });
  it('starts a new box on the next line and after an unhighlighted word', () => {
    const boxes = solidRunBoxes([
      { x: 100, y: 0, width: 40, height: 20 },
      { x: 0, y: 22, width: 30, height: 20 },
      undefined,
      { x: 50, y: 22, width: 30, height: 20 },
    ]);
    expect(boxes).toHaveLength(3);
  });
  it('does not change the rects it is given', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    solidRunBoxes([a, { x: 11, y: 0, width: 10, height: 10 }]);
    expect(a.width).toBe(10);
  });
});
