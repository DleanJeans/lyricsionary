import { partWordRect, solidRunBoxes } from '../src/utils/solidRunBoxes';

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

  it('joins "very real" with "fact" highlighted up to the dash of "fact—" (LYR-352)', () => {
    const fact = partWordRect({ x: 62, y: 0, width: 54, height: 20 }, { x: 0, width: 30 }, 0, 4, 5, 2);
    const boxes = solidRunBoxes([{ x: 0, y: 0, width: 62, height: 20 }, fact]);
    expect(boxes).toEqual([{ x: 0, y: 0, width: 94, height: 20 }]);
  });
  it('keeps a piece apart from the side of the word it does not reach', () => {
    const word = { x: 50, y: 0, width: 60, height: 20 };
    const ve = partWordRect(word, { x: 8, width: 20 }, 1, 4, 4, 2);
    expect(ve).toMatchObject({ x: 60, width: 50 });
    expect(solidRunBoxes([{ x: 0, y: 0, width: 50, height: 20 }, ve])).toHaveLength(2);
    const fact = partWordRect(word, { x: 0, width: 20 }, 0, 4, 5, 2);
    expect(solidRunBoxes([fact, { x: 110, y: 0, width: 30, height: 20 }])).toHaveLength(2);
  });
});
