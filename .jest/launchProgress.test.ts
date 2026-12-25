import { readFileSync } from 'fs';
import { join } from 'path';
import {
  finishLaunchStep,
  getLaunchProgress,
  hideLaunchCover,
  launchCoverGone,
  onLaunchStep,
  setLaunchPhase,
  shownAt,
  launchCenterShift,
  launchCreepFraction,
  launchCurrentStep,
  launchFraction,
  launchNextFraction,
  planLaunchSteps,
  resetLaunchPhase,
  resetLaunchProgress,
  updateBeforeLaunch,
} from '../src/navigation/launchLoading';

// LYR-177: the launch screen's bar fills with the start's real steps, and its content sits in the middle
// of the whole screen
describe('launch progress', () => {
  beforeEach(() => {
    resetLaunchProgress();
    resetLaunchPhase();
  });

  const native = ['update check', 'update resume', 'saved review', 'launch review', 'on screen'];

  it('starts empty and fills by the weight of each finished step', () => {
    planLaunchSteps(native);
    expect(launchFraction(getLaunchProgress())).toBe(0);
    // update check 3 of 11
    finishLaunchStep('update check');
    expect(launchFraction(getLaunchProgress())).toBeCloseTo(3 / 11);
    finishLaunchStep('update resume', 'saved review', 'launch review');
    expect(launchFraction(getLaunchProgress())).toBeCloseTo(8 / 11);
  });

  it('never reaches the end while a step is still running', () => {
    planLaunchSteps(native);
    finishLaunchStep('update check', 'update resume', 'saved review', 'launch review');
    const p = getLaunchProgress();
    expect(launchCurrentStep(p)).toBe('on screen');
    expect(launchFraction(p)).toBeLessThan(1);
    // The creep stays short of the running step's end
    expect(launchCreepFraction(p)).toBeLessThan(launchNextFraction(p));
    expect(launchCreepFraction(p)).toBeGreaterThan(launchFraction(p));
    expect(launchNextFraction(p)).toBe(1);
  });

  it('a step planned later (an update download) keeps what the bar shows and splits the rest', () => {
    planLaunchSteps(native);
    finishLaunchStep('update check');
    const before = launchFraction(getLaunchProgress());
    planLaunchSteps(['update download']);
    expect(launchFraction(getLaunchProgress())).toBeCloseTo(before);
    expect(launchCurrentStep(getLaunchProgress())).toBe('update download');
    // The download's own progress moves the bar while it runs
    const half = launchFraction(getLaunchProgress(), { step: 'update download', fraction: 0.5 });
    const most = launchFraction(getLaunchProgress(), { step: 'update download', fraction: 0.9 });
    expect(half).toBeGreaterThan(before);
    expect(most).toBeGreaterThan(half);
    finishLaunchStep('update download');
    expect(launchFraction(getLaunchProgress())).toBeGreaterThanOrEqual(most);
  });

  it('steps finished twice, never planned, or planned again change nothing', () => {
    planLaunchSteps(['update resume', 'on screen']);
    finishLaunchStep('update resume');
    const p = getLaunchProgress();
    finishLaunchStep('update resume');
    finishLaunchStep('update check');
    planLaunchSteps(['update resume', 'on screen']);
    expect(getLaunchProgress()).toBe(p);
  });

  it('the update check moves the bar on, and plans the download when there is one', async () => {
    planLaunchSteps(native);
    await updateBeforeLaunch({ check: async () => ({ isAvailable: false }), fetch: vi.fn(), reload: vi.fn() });
    expect(getLaunchProgress().done).toEqual(['update check']);

    resetLaunchProgress();
    resetLaunchPhase();
    planLaunchSteps(native);
    const steps: string[][] = [];
    await updateBeforeLaunch({
      check: async () => ({ isAvailable: true }),
      fetch: async () => {
        steps.push([...getLaunchProgress().steps]);
      },
      reload: async () => {},
    });
    expect(steps[0]).toContain('update download');
    expect(launchCurrentStep(getLaunchProgress())).toBe('update resume');
  });

  describe('in the middle of the screen', () => {
    it('a box that starts below the status bar moves its content up by half that', () => {
      // 844 tall screen, the box starts 56 down and reaches the bottom
      expect(launchCenterShift({ top: 56, height: 788 }, { top: 0, height: 844 }, 200)).toBe(-28);
    });

    it('a box with the tab bar under it too', () => {
      expect(launchCenterShift({ top: 56, height: 708 }, { top: 0, height: 844 }, 200)).toBe(12);
    });

    it('never moves the content out of its box', () => {
      expect(launchCenterShift({ top: 400, height: 300 }, { top: 0, height: 844 }, 200)).toBe(-50);
      expect(launchCenterShift({ top: 0, height: 844 }, { top: 0, height: 844 }, 200)).toBe(0);
    });
  });

  describe('wiring', () => {
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    const screen = readFileSync(join(__dirname, '../src/components/LaunchLoading.tsx'), 'utf8');

    it('App plans the steps before the update check and finishes them as the start goes', () => {
      const init = app.slice(app.indexOf('async function initialize()'));
      expect(init.indexOf('planLaunchSteps(')).toBeGreaterThan(-1);
      expect(init.indexOf('planLaunchSteps(')).toBeLessThan(init.indexOf('updateBeforeLaunch('));
      const finishes = (app.match(/finishLaunchStep\([^)]*\)/g) ?? []).join(' ');
      for (const step of ['update resume', 'saved review', 'launch review']) expect(finishes).toContain(`'${step}'`);
      // Every step it plans is one the bar knows the weight of
      const planned = init.slice(init.indexOf('planLaunchSteps('), init.indexOf(');', init.indexOf('planLaunchSteps(')));
      expect(planned).toContain("'on screen'");
    });

    it('the bar is driven by the steps, with no looping sweep', () => {
      expect(screen).toContain('launchFraction(');
      expect(screen).not.toMatch(/sweep/);
      expect(screen).not.toContain('Animated.loop');
      expect(screen).toContain('measureInWindow');
      expect(screen).toContain('launchCenterShift(');
    });
  });
});

// Nhọm: the bar went to about half, stopped, then the screen went before it filled
describe('launch bar keeps moving and fills before the screen goes', () => {
  beforeEach(() => resetLaunchProgress());

  const run = { from: 0.2, to: 0.4, creepTo: 0.6, start: 1000, moveMs: 250, creepMs: 3000 };

  it('knows where the bar is at any moment of its run, without asking the native side', () => {
    expect(shownAt(run, 900)).toBe(0.2);
    expect(shownAt(run, 1000 + 125)).toBeGreaterThan(0.2);
    expect(shownAt(run, 1000 + 125)).toBeLessThan(0.4);
    expect(shownAt(run, 1250)).toBeCloseTo(0.4);
    expect(shownAt(run, 1250 + 1500)).toBeGreaterThan(0.4);
    expect(shownAt(run, 1250 + 1500)).toBeLessThan(0.6);
    expect(shownAt(run, 99999)).toBe(0.6);
    expect(shownAt({ ...run, creepMs: 0 }, 99999)).toBe(0.4);
  });

  it('only ever moves forward along a run', () => {
    let last = 0;
    for (let t = 900; t < 5000; t += 37) {
      const v = shownAt(run, t);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('the screen stays after the app is ready until it says it has filled', () => {
    expect(launchCoverGone()).toBe(false);
    hideLaunchCover();
    expect(launchCoverGone()).toBe(true);
  });

  describe('wiring', () => {
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    const screen = readFileSync(join(__dirname, '../src/components/LaunchLoading.tsx'), 'utf8');
    const learn = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');

    it('the bar starts its move in the same commit, never waiting on an answer from the native side', () => {
      expect(screen).not.toContain('stopAnimation');
      expect(screen).toContain('useLayoutEffect(');
      expect(screen).toContain('shownAt(barRun');
    });

    it('the review steps finish, with a frame for the bar, before the review is handed to Learn', () => {
      for (const set of ['setLaunchReview(launch.review)', 'setResumedReview(carried.review)']) {
        const at = app.indexOf(set);
        const before = app.slice(Math.max(0, at - 600), at);
        expect(before).toContain("finishLaunchStep('launch review')");
        expect(before).toContain('await paint()');
      }
    });

    it('Learn keeps the screen up until it has filled and faded', () => {
      expect(learn).toMatch(/const launchCover = launchCoverShown \?/);
      expect(screen).toContain('hideLaunchCover');
    });
  });
});

// Nhọm: the bar rubber-banded, and the start takes about 10 seconds
describe('launch bar on the UI thread, and the start timed', () => {
  beforeEach(() => {
    resetLaunchProgress();
    resetLaunchPhase();
  });

  it('moves on the UI thread, where a redraw of the screen cannot put it back', () => {
    const screen = readFileSync(join(__dirname, '../src/components/LaunchLoading.tsx'), 'utf8');
    expect(screen).toContain("from 'react-native-reanimated'");
    expect(screen).toContain('scheduleOnUI(');
    // A React Native Animated value would be drawn again at its old value on each redraw
    expect(screen).not.toMatch(/new Animated\.Value|\.interpolate\(/);
    // Never back: the UI thread starts from wherever the bar is
    expect(screen).toMatch(/Math\.max\(fill\.value, goal\)/);
  });

  it('tells the timing recorder each step as it ends and each phase as it begins', () => {
    const seen: string[] = [];
    const stop = onLaunchStep((s) => seen.push(s));
    planLaunchSteps(['update check', 'on screen']);
    setLaunchPhase({ kind: 'checking' });
    finishLaunchStep('update check');
    setLaunchPhase({ kind: 'ready' });
    stop();
    finishLaunchStep('on screen');
    expect(seen).toEqual(['checking', 'update check done', 'ready']);
  });

  it('App marks the start in the timing recorder, with the review built timed', () => {
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    expect(app).toMatch(/onLaunchStep\(\(step\) => perfMark\(/);
    expect(app).toContain("perfTime('start: launch review built', () => launchReviewNow())");
  });
});

// Nhọm's recording: "launch review built 4849 ms" on a phone with 1,880 words, for a review that opened on
// the language picker, which builds its own quizzes once a language is picked
describe('launch review with several languages due', () => {
  const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
  const body = app.slice(app.indexOf('const launchReviewNow = () => {'), app.indexOf('// Back to setup from a review carried on'));

  it('counts the due words first and builds no quizzes when more than one language is due', () => {
    expect(body.indexOf('dueWords(')).toBeGreaterThan(-1);
    expect(body.indexOf('if (languages.length > 1) return { review: [] as ReviewItem[], totals };')).toBeGreaterThan(body.indexOf('dueWords('));
    expect(body.indexOf('buildLaunchReview(')).toBeGreaterThan(body.indexOf('if (languages.length > 1)'));
  });

  it('the picker gets the due counts and builds from each language when picked', () => {
    expect(app).toMatch(/startReview\(\{ dueItems: launchReview, dueTotals: launchTotals, wordsForLanguage: launchTotals \? launchWordsFor : undefined \}\)/);
    const session = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    // With due counts, the picker's languages and counts come from them, not from the built quizzes
    expect(session).toContain('props.dueTotals ? Object.keys(props.dueTotals) : props.dueItems.map');
    expect(session).toContain('const byLanguage = !!props.wordsForLanguage && !!props.dueTotals;');
  });
});

// Nhọm's recording: "render Review picker 1260 ms", drawn twice as the app opened
describe('review picker draws first, counts its tally after', () => {
  const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
  const part = src.slice(src.indexOf('const [savedTally, setSavedTally]'), src.indexOf('const tallied = useMemo('));

  it('works the due tally out after the first frame, not while drawing', () => {
    expect(part).toMatch(/afterPaint\(\(\) => \{\s*if \(live\) setSavedTally\(dueTallyKept\(/);
    // Nothing in the draw itself goes through every saved word
    expect(part).not.toMatch(/useMemo\([\s\S]*dueTally\(/);
  });

  it('keeps the tally, so the picker drawn again (Learn changing layout) reuses it', () => {
    expect(part).toContain('useState<SkillTally | null>(() => (props.dueTotals ? keptDueTally(poolWords, excludedLanguages) : null))');
    expect(src).toMatch(/export function keptDueTally[\s\S]*?tallyKept\.words === words && tallyKept\.excluded === excluded/);
  });

  it('until the tally is in, the counts are the ones the picker was opened with', () => {
    expect(src).toContain('const liveDue = props.dueTotals ? tallied : null;');
    expect(src).toContain('languages.map((l) => [l, liveDue ? liveDue[l] ?? 0 : props.dueTotals?.[l] ?? tallied?.[l] ?? 0])');
  });
});
