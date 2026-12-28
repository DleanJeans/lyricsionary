import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const platform = { OS: 'ios' };
const system = vi.fn(() => ({ remove: vi.fn() }));
vi.mock('react-native', () => ({ Platform: platform, BackHandler: { addEventListener: system } }));

const { appBack, pressBack } = await import('../src/utils/appBack');
const { isSwipeBack, swipeBackMove, isOnWords } = await import('../src/utils/swipeBack');

describe('iPhone swipe back (LYR-536)', () => {
  it('asks the newest listener first, and stops at the one that closes something', () => {
    const asked: string[] = [];
    const screen = appBack.addEventListener('hardwareBackPress', () => (asked.push('screen'), true));
    const closed = appBack.addEventListener('hardwareBackPress', () => (asked.push('closed'), false));
    expect(pressBack()).toBe(true);
    expect(asked).toEqual(['closed', 'screen']);
    screen.remove();
    expect(pressBack()).toBe(false);
    closed.remove();
    expect(system).not.toHaveBeenCalled();
  });

  it('leaves Android\'s Back button to the system', () => {
    platform.OS = 'android';
    appBack.addEventListener('hardwareBackPress', () => true);
    expect(system).toHaveBeenCalledTimes(1);
    platform.OS = 'ios';
    expect(pressBack()).toBe(false);
  });

  it('needs a long or quick swipe that did not turn back', () => {
    expect(isSwipeBack(80, 0)).toBe(true);
    expect(isSwipeBack(40, 900)).toBe(true);
    expect(isSwipeBack(40, 100)).toBe(false);
    expect(isSwipeBack(120, -600)).toBe(false);
  });

  it('starts anywhere with nothing that drags sideways, and always at the left edge (LYR-613)', () => {
    expect(swipeBackMove(200, false, 14, 3)).toBe('take');
    expect(swipeBackMove(200, false, 8, 3)).toBe('wait');
    expect(swipeBackMove(200, false, 14, 20)).toBe('leave');
    expect(swipeBackMove(200, false, -14, 0)).toBe('leave');
    expect(swipeBackMove(200, true, 14, 0)).toBe('leave');
    expect(swipeBackMove(10, true, 14, 0)).toBe('take');
  });

  it('tells a drag on the words from one on empty space beside them', () => {
    const rects = [{ x: 20, y: 0, width: 40, height: 20 }, undefined];
    expect(isOnWords(rects, 30, 10)).toBe(true);
    expect(isOnWords(rects, 70, 10)).toBe(true);
    expect(isOnWords(rects, 200, 10)).toBe(false);
    expect(isOnWords(rects, 30, 60)).toBe(false);
  });

  // A listener on BackHandler itself never hears an iPhone's swipe
  it('every back listener goes through appBack', () => {
    const src = join(__dirname, '../src');
    const own = ['utils/appBack.ts', 'hooks/useBackToQuit.ts'];
    const direct = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && !own.includes(f.replace(/\\/g, '/')))
      .filter((f) => readFileSync(join(src, f), 'utf8').includes('BackHandler.addEventListener'));
    expect(direct).toEqual([]);
  });
});
