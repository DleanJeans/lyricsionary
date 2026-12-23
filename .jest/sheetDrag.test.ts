import { readFileSync } from 'fs';
import { join } from 'path';
import { dragSheet, settlesUp, takesDrag } from '../src/utils/sheetDrag';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Display settings sheet pulled up by scrolling (LYR-258)', () => {
  it('a swipe up grows the sheet first, and only what is past its tallest scrolls the content', () => {
    expect(dragSheet(300, -100, 300, 700)).toEqual({ height: 400, scroll: 0 });
    expect(dragSheet(300, -500, 300, 700)).toEqual({ height: 700, scroll: 100 });
    // Down again, never under its resting height
    expect(dragSheet(700, 200, 300, 700)).toEqual({ height: 500, scroll: 0 });
    expect(dragSheet(700, 900, 300, 700)).toEqual({ height: 300, scroll: 0 });
  });

  it('settles up or down by the fling, else by which is nearer', () => {
    expect(settlesUp(320, -1, 300, 700)).toBe(true);
    expect(settlesUp(690, 1, 300, 700)).toBe(false);
    expect(settlesUp(600, 0, 300, 700)).toBe(true);
    expect(settlesUp(400, 0, 300, 700)).toBe(false);
  });

  it('takes vertical drags while resting, and only a pull down from the top once up', () => {
    expect(takesDrag({ dx: 0, dy: -20 }, false, 0)).toBe(true);
    expect(takesDrag({ dx: 30, dy: -20 }, false, 0)).toBe(false);
    expect(takesDrag({ dx: 0, dy: -20 }, true, 0)).toBe(false);
    expect(takesDrag({ dx: 0, dy: 20 }, true, 0)).toBe(true);
    expect(takesDrag({ dx: 0, dy: 20 }, true, 50)).toBe(false);
  });

  it('the book settings reach the chapter select, the lyrics settings half the screen', () => {
    expect(src('screens/ReadScreen.tsx')).toMatch(/name="Book display settings"\s+growOnScroll\s+expandedTo="full"/);
    expect(src('screens/LearnScreen.tsx')).toMatch(/name="Lyrics display settings"\s+growOnScroll\s+resting=\{0\.35\}\s+expandedTo=\{0\.5\}/);
    expect(src('screens/ReadScreen.tsx')).toContain('topInset={uiHidden ? 0 : mainTop + headerTop + controlsEnd}');
    expect(src('components/WordSheet.tsx')).toContain('parentHeight - topInset - HANDLE_HEIGHT');
    for (const panel of ['BookSettingsPanel', 'LearnSettingsPanel']) {
      expect(src(`components/${panel}.tsx`)).toContain("from './SettingsControls'");
    }
  });
});
