import { readFileSync } from 'fs';
import { join } from 'path';
import { endRoom, offsetShowing, panelHidden } from '../src/utils/panelSlide';

// LYR-621: the Skills panel follows the scroll instead of popping down and up
describe('skills panel following the scroll', () => {
  // 500 tall, 400 showing above a 100 panel
  const long = { viewport: 500, content: 900, panel: 100 };
  const end = (s: typeof long) => Math.max(0, s.content + endRoom(s, true) - s.viewport);

  it('goes down a pixel for each pixel of the last stretch, and back up the same way', () => {
    expect(end(long)).toBe(400);
    expect(panelHidden(0, long)).toBe(0);
    expect(panelHidden(300, long)).toBe(0);
    expect(panelHidden(350, long)).toBe(50);
    expect(panelHidden(400, long)).toBe(100);
  });

  it('is up at the top and as far down as needed at the end, however short the overflow', () => {
    for (let content = 401; content <= 700; content++) {
      const sizes = { viewport: 500, content, panel: 100 };
      const last = end(sizes);
      expect(panelHidden(0, sizes)).toBe(0);
      // The content's end sits right above the footer, neither under it nor with a gap
      expect(content - last).toBeCloseTo(500 - 100 + panelHidden(last, sizes));
    }
  });

  it('stays put when everything shows above it', () => {
    const short = { viewport: 500, content: 380, panel: 100 };
    expect(end(short)).toBe(0);
    expect(panelHidden(0, short)).toBe(0);
  });

  it('keeps the whole panel’s room at the end when it does not move', () => {
    expect(endRoom(long, false)).toBe(100);
  });

  it('comes back as far as an iPhone bounces past the end (LYR-575)', () => {
    expect(panelHidden(430, long)).toBe(70);
    expect(panelHidden(600, long)).toBe(0);
  });

  it('finds the offset that shows a card above the footer', () => {
    for (const content of [450, 550, 900]) {
      const sizes = { viewport: 500, content, panel: 100 };
      for (const bottom of [420, content]) {
        if (bottom > content) continue;
        const y = offsetShowing(bottom, sizes);
        expect(y + 400 + panelHidden(y, sizes)).toBeCloseTo(bottom);
      }
    }
  });

  it('is what the review draws: the footer rides on the panel over the scroll', () => {
    const read = (path: string) => readFileSync(join(__dirname, '../src/components', path), 'utf8');
    expect(read('MoreBelowScroll.tsx')).toContain('useScrollOffset(scroll)');
    expect(read('MoreBelowScroll.tsx')).toMatch(/\{footer\}\s*\{panel \?/);
    expect(read('ReviewSession.tsx')).toContain('usePanelHeld={usePanelHeldForPoints}');
  });
});
