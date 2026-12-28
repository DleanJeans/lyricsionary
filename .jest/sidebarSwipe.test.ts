import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawerScreenOptions } from '../src/navigation/layoutNav';
import { sidebarSwipe } from '../src/utils/sidebarSwipe';

describe('swiping for the phone sidebar (LYR-609)', () => {
  it('opens on a swipe left, a slanted or quick one too', () => {
    expect(sidebarSwipe(false, -6, 0)).toBe('take');
    expect(sidebarSwipe(false, -9, 7)).toBe('take');
    expect(sidebarSwipe(false, -9, -10)).toBe('take');
    // The first a quick flick is heard of can be far past every limit
    expect(sidebarSwipe(false, -40, 28)).toBe('take');
  });

  it('waits while the finger has hardly moved', () => {
    expect(sidebarSwipe(false, -5, 3)).toBe('wait');
    expect(sidebarSwipe(false, -4, 9)).toBe('wait');
  });

  it('leaves a scroll by the edge alone, one that drifts sideways too', () => {
    expect(sidebarSwipe(false, 0, 12)).toBe('leave');
    expect(sidebarSwipe(false, -8, 20)).toBe('leave');
    expect(sidebarSwipe(true, 5, -30)).toBe('leave');
  });

  it('leaves a drag right to the words, unless the sidebar is open', () => {
    expect(sidebarSwipe(false, 6, 0)).toBe('leave');
    expect(sidebarSwipe(true, 6, 0)).toBe('take');
  });

  it('can start a little inside the edge, where Android\'s Back swipe ends', () => {
    expect(drawerScreenOptions(false).swipeEdgeWidth).toBeGreaterThan(60);
  });

  // On Android a drag across words is asked before the sidebar, so one that doesn't wait takes its swipe
  it('every drag across words waits for the sidebar', () => {
    const src = join(__dirname, '../src');
    const waiting = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx$/.test(f)).flatMap((f) => {
      const code = readFileSync(join(src, f), 'utf8');
      return [...code.matchAll(/Gesture\.Pan\(\)(\)?)\s*\.runOnJS\(true\)\s*\.activeOffsetX\(\[-8, 8\]\)/g)].map((m) => [f, m[1] === ')']);
    });
    expect(waiting).toHaveLength(3);
    expect(waiting.filter(([, waits]) => !waits)).toEqual([]);
  });
});
