import { readFileSync } from 'node:fs';
import { onShownAgain } from '../src/utils/shownAgain';

// LYR-333: Back from Word Details was slow after looking at or saving words there. The screen it goes back to was
// drawn again whole before it showed, and Word Details filled its form in again in the same moment

/** A screen's focus and blur events, as React Navigation sends them */
function screenEvents() {
  const listeners: Record<string, Set<() => void>> = { focus: new Set(), blur: new Set() };
  return {
    addListener: (type: string, listener: () => void) => {
      listeners[type].add(listener);
      return () => void listeners[type].delete(listener);
    },
    send: (type: 'focus' | 'blur') => listeners[type].forEach((l) => l()),
    count: () => listeners.focus.size + listeners.blur.size,
  };
}

const painted = () => vi.advanceTimersByTime(100);

describe('onShownAgain', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('catches up after the screen has been drawn, not as it comes back', () => {
    const nav = screenEvents();
    const catchUp = vi.fn();
    onShownAgain(nav, catchUp, () => {});
    nav.send('focus');
    expect(catchUp).not.toHaveBeenCalled();
    painted();
    expect(catchUp).toHaveBeenCalledTimes(1);
  });

  it('leaves at once, and a screen left again before it caught up stays as it was', () => {
    const nav = screenEvents();
    const catchUp = vi.fn();
    const leave = vi.fn();
    onShownAgain(nav, catchUp, leave);
    nav.send('focus');
    nav.send('blur');
    expect(leave).toHaveBeenCalledTimes(1);
    painted();
    expect(catchUp).not.toHaveBeenCalled();
    // and the next time it is shown it still catches up
    nav.send('focus');
    painted();
    expect(catchUp).toHaveBeenCalledTimes(1);
  });

  it('every part of the screen catches up in the same go', () => {
    const nav = screenEvents();
    const order: string[] = [];
    onShownAgain(nav, () => void order.push('words'), () => {});
    onShownAgain(nav, () => void order.push('songs'), () => {});
    nav.send('focus');
    setTimeout(() => order.push('later'), 100);
    vi.advanceTimersByTime(200);
    expect(order).toEqual(['words', 'songs', 'later']);
  });

  it('stops with its screen, even while it waits', () => {
    const nav = screenEvents();
    const catchUp = vi.fn();
    const stop = onShownAgain(nav, catchUp, () => {});
    nav.send('focus');
    stop();
    painted();
    expect(catchUp).not.toHaveBeenCalled();
    expect(nav.count()).toBe(0);
  });
});

describe('Back from Word Details', () => {
  const read = (file: string) => readFileSync(`src/${file}`, 'utf8');

  it('the screens it goes back to read the words with the hook that catches up afterwards', () => {
    const hook = read('hooks/useStoreWhileShown.ts');
    expect(hook).toContain('return onShownAgain(');
    // State, not a ref: the first draw of the screen still gets the words it was left with
    expect(hook).toContain('const shown = left.current === caughtUp && !hidden;');
    for (const screen of ['LearnScreen', 'ReadScreen', 'WordsScreen']) expect(read(`screens/${screen}.tsx`)).toMatch(/useStoreWhileShown\(/);
  });

  it('Word Details fills nothing in as it is left', () => {
    const screen = read('screens/WordLookupScreen.tsx');
    const onLeave = screen.match(/realNavigation\.addListener\('blur', \(\) => \{([\s\S]*?)\}\)/)?.[1] ?? '';
    expect(onLeave).toContain('leftCleanRef.current');
    expect(onLeave).not.toMatch(/set[A-Z]\w*\(/);
    expect(screen).toContain('if (!isNewLookup && leftCleanRef.current) return;');
  });

  it("lookups that come in don't draw the reader while it is out of sight", () => {
    expect(read('hooks/useBookPreload.ts')).toMatch(/if \(!enabledRef\.current\) missed\.current = true;\s*else if \(alive\.current && changed\.current\.size\) \{\s*batches\.current\.push\([^;]*\);\s*changed\.current\.clear\(\);\s*setVersion/);
  });
});
