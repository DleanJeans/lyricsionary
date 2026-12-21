import { firstLineEnd, toolbarLeft } from '../src/utils/firstLineEnd';
declare const __dirname: string;
declare const require: (path: string) => any;
const fs = require('fs');
const path = require('path');

const box = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom });

describe('Learn hover toolbar at the end of the first line (LYR-196)', () => {
  it('ends the first line at its rightmost word, ignoring the wrapped words below', () => {
    // Words with IPA above are taller, but a line's words share their bottom
    const words = [box(0, 20, 30, 50), box(24, 80, 10, 50), box(84, 300, 30, 50), box(0, 90, 60, 80)];
    expect(firstLineEnd(words)).toEqual({ x: 300, bottom: 50 });
  });
  it('right to left, the first line ends at its leftmost word', () => {
    expect(firstLineEnd([box(200, 300, 0, 40), box(120, 190, 0, 40), box(250, 300, 50, 90)], true)).toEqual({ x: 120, bottom: 40 });
  });
  it('skips empty boxes and gives nothing for an empty line', () => {
    expect(firstLineEnd([box(5, 5, 0, 0), box(0, 40, 0, 30)])).toEqual({ x: 40, bottom: 30 });
    expect(firstLineEnd([])).toBeNull();
  });
  it('puts the toolbar right after the line and keeps it inside the window', () => {
    expect(toolbarLeft(300, 176, 1280)).toBe(304);
    expect(toolbarLeft(1200, 176, 1280)).toBe(1104);
    expect(toolbarLeft(120, 176, 1280, true)).toBe(0);
  });
  it('keeps no room for the buttons beside the line and floats them in a portal', () => {
    const hover = fs.readFileSync(path.join(__dirname, '../src/components/LineHoverActions.tsx'), 'utf8');
    expect(hover).not.toContain('paddingRight');
    expect(hover).toContain('createPortal(');
    expect(hover).toContain('firstLineEnd(');
  });
});
