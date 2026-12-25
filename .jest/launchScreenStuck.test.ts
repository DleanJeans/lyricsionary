declare const require: (path: string) => any;
declare const __dirname: string;
// LYR-87: a crash before the app opened left it on the launch screen, with the crash screen hidden under it
const read = (file: string): string => require('fs').readFileSync(require('path').join(__dirname, '..', file), 'utf8');

describe('launch screen', () => {
  it('the crash screen hides the launch screen and drops a remembered review', () => {
    const guard = read('src/components/CrashGuard.tsx');
    const effect = guard.slice(guard.indexOf('if (!report) return;'));
    expect(effect.indexOf('SplashScreen.hideAsync()')).toBeGreaterThan(0);
    expect(effect.indexOf('clearReviewProgress()')).toBeGreaterThan(0);
    expect(effect.indexOf('SplashScreen.hideAsync()')).toBeLessThan(effect.indexOf('}, [report]);'));
  });

  it('the app opens even when loading or picking the start fails', () => {
    const app = read('App.tsx');
    const init = app.slice(app.indexOf('async function initialize()'), app.indexOf('async function loadSaved()'));
    // The loading is caught, and the data counts as loaded after it either way
    expect(init).toMatch(/try \{\s*await loadSaved\(\);\s*\} catch/);
    expect(init.indexOf('setDataLoaded(true)')).toBeGreaterThan(init.indexOf('} catch'));
    // LYR-158: the update check comes before picking the start, which is caught too and opens the app
    expect(init).toContain('updateBeforeLaunch(');
    expect(init).toMatch(/try \{\s*await pickStart\(\);\s*\} catch[\s\S]*?setLaunchPhase\(\{ kind: 'ready' \}\)/);
    // A saved review that can't be rebuilt is dropped instead of stopping the launch
    const pick = app.slice(app.indexOf('async function pickStart()'));
    expect(pick).toMatch(/try \{\s*const left = saved \? restoreReviewItems[\s\S]*?\} catch \(error\) \{[\s\S]*?clearReviewProgress\(\);/);
  });
});
