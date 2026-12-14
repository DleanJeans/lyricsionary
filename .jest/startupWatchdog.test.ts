import { createStartupTracker, startStartupWatchdog, stuckMessage, STARTUP_TIMEOUT_MS } from '../src/utils/startupWatchdog';

declare const require: (path: string) => any;
declare const __dirname: string;
const read = (file: string): string => require('fs').readFileSync(require('path').join(__dirname, '..', file), 'utf8');

// LYR-87: a start step that never finished left the app on the launch screen with nothing shown
describe('startup watchdog', () => {
  it('names the steps still running, with how long they ran', async () => {
    let now = 1000;
    const tracker = createStartupTracker(() => now);
    let finishWords!: () => void;
    const words = tracker.track('words', new Promise<void>((resolve) => (finishWords = resolve)));
    const songs = tracker.track('songs', async () => 'ok');
    await expect(songs).resolves.toBe('ok');
    now = 21_000;
    expect(tracker.running()).toEqual([{ name: 'words', ms: 20_000 }]);
    expect(stuckMessage(tracker.running(), STARTUP_TIMEOUT_MS)).toBe('The app was still loading after 20 s. Still running: words (20 s)');
    finishWords();
    await words;
    expect(tracker.running()).toEqual([]);
  });

  it('a failed step stops counting as running', async () => {
    const tracker = createStartupTracker();
    await expect(tracker.track('saved review', async () => { throw new Error('bad'); })).rejects.toThrow('bad');
    expect(tracker.running()).toEqual([]);
  });

  it('says when no step is running (fonts or the first screen)', () => {
    expect(stuckMessage([], 20_000)).toContain('none (fonts or the first screen)');
  });

  it('reports once when the app is not open in time, and never when it opened', () => {
    const timers: (() => void)[] = [];
    const setTimer = (fn: () => void) => timers.push(fn);
    let stuck = 0;
    startStartupWatchdog({ isOpen: () => false, onStuck: () => stuck++, setTimer, clearTimer: () => {} });
    timers[0]();
    timers[0]();
    expect(stuck).toBe(1);

    let opened = 0;
    startStartupWatchdog({ isOpen: () => true, onStuck: () => opened++, setTimer, clearTimer: () => {} });
    timers[1]();
    expect(opened).toBe(0);

    let cancelled = 0;
    const cancel = startStartupWatchdog({ isOpen: () => false, onStuck: () => cancelled++, setTimer, clearTimer: () => {} });
    cancel();
    timers[2]();
    expect(cancelled).toBe(0);
  });

  it('the app tracks its start steps and shows the crash screen when the start is stuck', () => {
    const app = read('App.tsx');
    expect(app).toContain('startStartupWatchdog({');
    expect(app).toMatch(/onStuck: \(\) => \{[\s\S]*?reportCrash\(report\)/);
    for (const step of ["track('songs', loadSongs)", "track('words', loadWords)", "track('saved review', loadReviewState)"]) {
      expect(app).toContain(step);
    }
  });
});
