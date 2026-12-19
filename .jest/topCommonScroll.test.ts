import { readFileSync } from 'node:fs';

// Captures the snapshot functions the review hooks hand to useSyncExternalStore
const snapshots: (() => unknown)[] = [];
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return { ...actual, useSyncExternalStore: (_sub: unknown, get: () => unknown) => { snapshots.push(get); return get(); } };
});
vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));

const screen = () => readFileSync('src/screens/WordsScreen.tsx', 'utf8');

describe('Words > Top Common opened from the Review pill scrolls smoothly (LYR-152)', () => {
  it("doesn't change for Words while the running review's quizzes are built", async () => {
    const { endReview, startReview, updateReview, useIsReviewHosted } = await import('../src/navigation/reviewHost');
    snapshots.length = 0;
    useIsReviewHosted();
    const hosted = snapshots[0];
    expect(hosted()).toBe(false);
    const key = startReview({ dueItems: [] });
    expect(hosted()).toBe(true);
    updateReview(key, () => ({ building: { done: 10, total: 100 } }));
    updateReview(key, () => ({ dueItems: [], building: undefined }));
    expect(hosted()).toBe(true);
    endReview();
    expect(hosted()).toBe(false);
  });

  it('keeps Words and its strip off the whole review', () => {
    expect(screen()).not.toMatch(/useHostedReview\(/);
    expect(readFileSync('src/components/BackToReviewStrip.tsx', 'utf8')).not.toMatch(/useHostedReview\(/);
  });

  it('draws a Common row again only when what it shows changes', () => {
    const s = screen();
    expect(s).toMatch(/const CommonRow = React\.memo\(/);
    const render = s.slice(s.indexOf('const renderCommonItem = '), s.indexOf('// A Missed row'));
    expect(render).toMatch(/<CommonRow/);
    expect(render).toMatch(/actions=\{rowActions\}/);
    expect(render).not.toMatch(/=>\s*setHeld|navigation \}/);
  });

  it("stops jumping to the pill's word once the list is scrolled by hand", () => {
    const s = screen();
    const common = s.slice(s.indexOf('const commonList = '), s.indexOf('const missedList = '));
    expect(common).toMatch(/onScrollBeginDrag=\{stopJumps\}/);
    const jumps = s.slice(s.indexOf('const timers = [50, 400, 1000]'), s.indexOf('return () => timers.forEach'));
    expect(jumps).toMatch(/jumpDoneRef\.current === highlight\) return/);
  });
});
