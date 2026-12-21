import { readFileSync } from 'fs';
import { join } from 'path';
import {
  getLaunchPhase,
  launchReviewShown,
  launchSongShown,
  launchText,
  languagesLine,
  resetLaunchPhase,
  setLaunchPhase,
  updateBeforeLaunch,
  type LaunchPhase,
} from '../src/navigation/launchLoading';

// LYR-158: a loading screen while the app starts, which checks for an update first and restarts into it
// before the review is built
describe('launch loading screen', () => {
  beforeEach(() => resetLaunchPhase());

  describe('what it says', () => {
    it('a new review: the words due and their languages, most first', () => {
      expect(launchText({ kind: 'review', totals: { Spanish: 4, French: 20 } })).toEqual({
        title: 'Preparing your review',
        detail: '24 words due · French, Spanish',
      });
      expect(launchText({ kind: 'review', totals: { French: 1 } }).detail).toBe('1 word due · French');
    });

    it('an unfinished review: the words left of the whole', () => {
      expect(launchText({ kind: 'resume', left: 8, total: 20, languages: ['French'] })).toEqual({
        title: 'Picking up your review',
        detail: '8 of 20 words left · French',
      });
      expect(launchText({ kind: 'resume', left: 3, total: 3, languages: [] }).detail).toBe('3 words left');
    });

    it('a song: its name and artist', () => {
      expect(launchText({ kind: 'song', title: 'Ne me quitte pas', artist: 'Jacques Brel' })).toEqual({
        title: 'Opening your song',
        detail: 'Ne me quitte pas · Jacques Brel',
      });
    });

    it('nothing to open: the saved words', () => {
      expect(launchText({ kind: 'plain', saved: 1240 }).detail).toBe('Nothing due right now · 1,240 words saved');
      expect(launchText({ kind: 'plain', saved: 0 }).detail).toBeUndefined();
    });

    it('many languages: three, then how many more', () => {
      expect(languagesLine({ fr: 5, es: 4, de: 3, it: 2, pt: 1 })).toMatch(/^French, Spanish, German \+2$/);
    });
  });

  describe('update check before the review', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('an update: downloads, then restarts, and the review is never built', async () => {
      const phases: LaunchPhase['kind'][] = [];
      const reload = vi.fn(async () => {});
      const fetch = vi.fn(async () => {
        phases.push(getLaunchPhase().kind);
      });
      const outcome = await updateBeforeLaunch({
        check: async () => {
          phases.push(getLaunchPhase().kind);
          return { isAvailable: true };
        },
        fetch,
        reload: async () => {
          phases.push(getLaunchPhase().kind);
          await reload();
        },
      });
      expect(outcome).toBe('restarting');
      expect(phases).toEqual(['checking', 'downloading', 'restarting']);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('no update: the app goes on', async () => {
      const fetch = vi.fn();
      const reload = vi.fn();
      expect(await updateBeforeLaunch({ check: async () => ({ isAvailable: false }), fetch, reload })).toBe('none');
      expect(fetch).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
    });

    it('the check fails (offline): the app goes on', async () => {
      const reload = vi.fn();
      expect(await updateBeforeLaunch({ check: async () => { throw new Error('offline'); }, fetch: vi.fn(), reload })).toBe('failed');
      expect(reload).not.toHaveBeenCalled();
    });

    it('a slow check: stops waiting, and an update found later only downloads for next time', async () => {
      let answer: (u: { isAvailable: boolean }) => void = () => {};
      const fetch = vi.fn(async () => {});
      const reload = vi.fn();
      const pending = updateBeforeLaunch({ check: () => new Promise((r) => (answer = r)), fetch, reload, checkTimeoutMs: 4000 });
      await vi.advanceTimersByTimeAsync(4000);
      expect(await pending).toBe('slow');
      answer({ isAvailable: true });
      await vi.runAllTimersAsync();
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(reload).not.toHaveBeenCalled();
    });

    it('a slow download: the app opens and never restarts under the person', async () => {
      let done: () => void = () => {};
      const reload = vi.fn();
      const pending = updateBeforeLaunch({
        check: async () => ({ isAvailable: true }),
        fetch: () => new Promise<void>((r) => (done = r)),
        reload,
        downloadTimeoutMs: 30000,
      });
      await vi.advanceTimersByTimeAsync(30000);
      expect(await pending).toBe('slow');
      done();
      await vi.runAllTimersAsync();
      expect(reload).not.toHaveBeenCalled();
    });
  });

  describe('when it goes', () => {
    it('waits for the review, not a song', () => {
      setLaunchPhase({ kind: 'preparing', title: 'Preparing your review', waitFor: 'review' });
      launchSongShown();
      expect(getLaunchPhase().kind).toBe('preparing');
      launchReviewShown();
      expect(getLaunchPhase().kind).toBe('ready');
    });

    it('waits for the song, not a review', () => {
      setLaunchPhase({ kind: 'preparing', title: 'Opening your song', waitFor: 'song' });
      launchReviewShown();
      expect(getLaunchPhase().kind).toBe('preparing');
      launchSongShown();
      expect(getLaunchPhase().kind).toBe('ready');
    });

    it('once the app is open it never comes back', () => {
      setLaunchPhase({ kind: 'ready' });
      setLaunchPhase({ kind: 'checking' });
      expect(getLaunchPhase().kind).toBe('ready');
    });
  });

  describe('wiring', () => {
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    const learn = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');

    it('App checks for the update before it picks the start (and the review)', () => {
      const init = app.slice(app.indexOf('async function initialize()'));
      expect(init.indexOf('updateBeforeLaunch(')).toBeGreaterThan(-1);
      expect(init.indexOf('updateBeforeLaunch(')).toBeLessThan(init.indexOf('await pickStart()'));
      // No second check after the review opened, which restarted the app mid-review
      expect(app.match(/checkForUpdateAsync/g)).toHaveLength(1);
      // Restarting from the launch check doesn't reopen a song: the app starts as usual
      expect(app).toContain('reloadForUpdate({ resume: false })');
    });

    it('with updates applied on next launch, the launch only downloads in the background (LYR-191)', () => {
      const init = app.slice(app.indexOf('async function initialize()'));
      expect(init).toContain("const blocksOnUpdate = checksUpdate && !nextLaunch;");
      expect(init).toMatch(/if \(checksUpdate && nextLaunch\) \{\s*void downloadUpdateInBackground\(/);
      expect(init).toContain('if (blocksOnUpdate) {');
    });

    it('Learn covers every layout while the app starts, and the review tells it when it shows', () => {
      const covers = learn.match(/\{launchCover\}/g) ?? [];
      const wrappers = learn.match(/<\/ScreenWrapper>/g) ?? [];
      expect(covers.length).toBe(wrappers.length);
      expect(learn).toMatch(/onReviewStatus = useCallback\(\(status: ReviewStatus\) => \{\s*\/\/[^\n]*\n\s*launchReviewShown\(\);/);
    });
  });
});

// Nhọm: no bottom tab bar while "Getting things ready" shows (nor during the update check)
describe('launch loading screen and the tab bar', () => {
  it('hides the phone tab bar until there is a review or song to wait for', async () => {
    const { launchHidesTabBar } = await import('../src/navigation/launchLoading');
    expect(launchHidesTabBar({ kind: 'preparing', title: 'Getting things ready', waitFor: 'none' })).toBe(true);
    expect(launchHidesTabBar({ kind: 'checking' })).toBe(true);
    expect(launchHidesTabBar({ kind: 'downloading' })).toBe(true);
    expect(launchHidesTabBar({ kind: 'restarting' })).toBe(true);
    expect(launchHidesTabBar({ kind: 'preparing', title: 'Preparing your review', waitFor: 'review' })).toBe(false);
    expect(launchHidesTabBar({ kind: 'ready' })).toBe(false);
  });

  it('the tab bar asks it on phones, after all its hooks', () => {
    const bar = readFileSync(join(__dirname, '../src/navigation/CustomTabBar.tsx'), 'utf8');
    expect(bar).toMatch(/if \(!isWide && launchHidesTabBar\(launchPhase\)\) return null;\s*\n\s*\/\* ─── Wide/);
  });
});
