import { nextFramePageCount } from '../src/utils/framePages';

describe('nextFramePageCount', () => {
  it('counts each page the iframe loads', () => {
    expect(nextFramePageCount(0, false)).toBe(1);
    expect(nextFramePageCount(1, false)).toBe(2);
  });
  it('goes down when the load follows going back, never below 1', () => {
    expect(nextFramePageCount(3, true)).toBe(2);
    expect(nextFramePageCount(1, true)).toBe(1);
  });
});
