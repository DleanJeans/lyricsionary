import { useSyncExternalStore } from 'react';
import { getLanguageNameFromCode, languageLabel } from '../constants/languages';

/**
 * The loading screen Learn shows while the app starts (LYR-158): it checks for an update first (and restarts
 * into it), then says what it's opening until the review (or song) is on screen.
 */
export type LaunchPhase =
  | { kind: 'checking' }
  | { kind: 'downloading' }
  | { kind: 'restarting' }
  /** waitFor 'review': until Learn's review reports what it shows; 'song': until Learn has drawn the song; 'none': nothing more */
  | { kind: 'preparing'; title: string; detail?: string; waitFor: 'review' | 'song' | 'none' }
  | { kind: 'ready' };

let phase: LaunchPhase = { kind: 'preparing', title: 'Getting things ready', waitFor: 'none' };
const listeners = new Set<() => void>();

export function getLaunchPhase(): LaunchPhase {
  return phase;
}

export function setLaunchPhase(next: LaunchPhase) {
  // Once the app is open it stays open: a late step can't bring the loading screen back
  if (phase.kind === 'ready') return;
  if (next.kind !== phase.kind) stepWatchers.forEach((w) => w(next.kind));
  phase = next;
  listeners.forEach((l) => l());
}

/** Told each step of the start as it ends, and each phase as it begins, for the timing recorder (LYR-177) */
const stepWatchers = new Set<(step: string) => void>();
export function onLaunchStep(watcher: (step: string) => void): () => void {
  stepWatchers.add(watcher);
  return () => {
    stepWatchers.delete(watcher);
  };
}

/** Learn's review has shown its first screen (the language picker or a quiz) */
export function launchReviewShown() {
  if (phase.kind === 'preparing' && phase.waitFor === 'review') setLaunchPhase({ kind: 'ready' });
}

/** Learn has drawn the song it opens with */
export function launchSongShown() {
  if (phase.kind === 'preparing' && phase.waitFor === 'song') setLaunchPhase({ kind: 'ready' });
}

/** The longest the loading screen waits for the review or song before the app opens anyway */
export const LAUNCH_WAIT_CAP_MS = 10000;

/** While the app hasn't opened yet (the update check, "Getting things ready"), the phone's tab bar stays hidden */
export function launchHidesTabBar(p: LaunchPhase): boolean {
  return p.kind === 'checking' || p.kind === 'downloading' || p.kind === 'restarting' || (p.kind === 'preparing' && p.waitFor === 'none');
}

export function useLaunchPhase(): LaunchPhase {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getLaunchPhase,
    getLaunchPhase
  );
}

/** Tests only */
export function resetLaunchPhase(next: LaunchPhase = { kind: 'preparing', title: 'Getting things ready', waitFor: 'none' }) {
  phase = next;
}

/**
 * How far the start is (LYR-177): the bar fills with the steps the loading screen waits on, each weighted by
 * how long it usually takes. Steps are planned as soon as they're known; one planned later (an update to
 * download) splits what's left of the bar, so the bar never goes back.
 */
export interface LaunchProgress {
  /** The share of the bar filled before the current plan */
  base: number;
  /** The steps of the current plan, in order */
  steps: string[];
  /** Those of them that are finished */
  done: string[];
}

/** How long each step usually takes, as its share of the bar (a step not listed counts 1) */
export const LAUNCH_STEP_WEIGHTS: Record<string, number> = {
  'update check': 3,
  'update download': 6,
  'update resume': 1,
  'saved review': 1,
  'launch review': 3,
  'on screen': 3,
};
const weightOf = (step: string) => LAUNCH_STEP_WEIGHTS[step] ?? 1;

/** How long a step may take, so the bar creeps across it at about that pace */
export function launchStepExpectMs(step: string | undefined): number {
  if (step === 'update check') return UPDATE_CHECK_TIMEOUT_MS;
  if (step === 'on screen') return 3000;
  return 1500;
}

/** The share of the bar (0 to 1) for these steps done, plus `part` of one step still running (a download) */
export function launchFraction(p: LaunchProgress, part?: { step: string; fraction: number }): number {
  const total = p.steps.reduce((sum, s) => sum + weightOf(s), 0);
  if (!total) return p.base;
  let done = p.done.reduce((sum, s) => sum + weightOf(s), 0);
  if (part && p.steps.includes(part.step) && !p.done.includes(part.step)) done += weightOf(part.step) * Math.max(0, Math.min(1, part.fraction));
  return p.base + (1 - p.base) * Math.min(1, done / total);
}

/** The step running now: the first of the plan that isn't finished */
export function launchCurrentStep(p: LaunchProgress): string | undefined {
  return p.steps.find((s) => !p.done.includes(s));
}

/** Where the bar would be once the step running now finishes; the bar creeps toward it, never past it */
export function launchNextFraction(p: LaunchProgress): number {
  const step = launchCurrentStep(p);
  return step ? launchFraction({ ...p, done: [...p.done, step] }) : launchFraction(p);
}

/** What the bar creeps to while the running step has no progress of its own: most of the way to that step's end */
export function launchCreepFraction(p: LaunchProgress): number {
  const now = launchFraction(p);
  return now + (launchNextFraction(p) - now) * 0.8;
}

/** One move of the launch bar: quickly to `to`, then a slow creep to `creepTo` */
export interface BarRun {
  from: number;
  to: number;
  creepTo: number;
  start: number;
  moveMs: number;
  creepMs: number;
}

/**
 * Where the bar is at `now` on its run, worked out the way the animation draws it (ease-out quad for the
 * move, ease-out cubic for the creep), so the next move starts from it without asking the native side.
 */
export function shownAt(run: BarRun, now: number): number {
  const t = now - run.start;
  if (t <= 0) return run.from;
  if (t < run.moveMs) {
    const k = t / run.moveMs;
    return run.from + (run.to - run.from) * (1 - (1 - k) * (1 - k));
  }
  const c = t - run.moveMs;
  if (!run.creepMs || c >= run.creepMs) return run.creepMs ? run.creepTo : run.to;
  const k = c / run.creepMs;
  return run.to + (run.creepTo - run.to) * (1 - (1 - k) ** 3);
}

let progress: LaunchProgress = { base: 0, steps: [], done: [] };
let finishedSteps = new Set<string>();
const progressListeners = new Set<() => void>();
const progressChanged = () => progressListeners.forEach((l) => l());

export function getLaunchProgress(): LaunchProgress {
  return progress;
}

/**
 * Adds steps the start will wait on, ahead of those not yet finished. What the bar already shows stays, and
 * the steps left share the rest; a step already planned or finished isn't added twice.
 */
export function planLaunchSteps(names: string[]) {
  const left = progress.steps.filter((s) => !progress.done.includes(s));
  const added = names.filter((n) => !progress.steps.includes(n) && !finishedSteps.has(n));
  if (!added.length) return;
  // A step found now (the update to download) runs before the ones still waiting
  progress = { base: launchFraction(progress), steps: [...added, ...left], done: [] };
  progressChanged();
}

/** A step of the start finished (or turned out not to be needed); steps never planned are left alone */
export function finishLaunchStep(...names: string[]) {
  const finished = names.filter((n) => progress.steps.includes(n) && !progress.done.includes(n));
  if (!finished.length) return;
  finished.forEach((n) => finishedSteps.add(n));
  finished.forEach((n) => stepWatchers.forEach((w) => w(`${n} done`)));
  progress = { ...progress, done: [...progress.done, ...finished] };
  progressChanged();
}

export function useLaunchProgress(): LaunchProgress {
  return useSyncExternalStore(
    (l) => {
      progressListeners.add(l);
      return () => progressListeners.delete(l);
    },
    getLaunchProgress,
    getLaunchProgress
  );
}

/**
 * The loading screen stays up after the app is ready just long enough to fill its bar and fade
 * (LYR-177), so it never vanishes half way; this says it has finished and can go.
 */
let coverGone = false;
const coverListeners = new Set<() => void>();
export function launchCoverGone(): boolean {
  return coverGone;
}
export function hideLaunchCover() {
  if (coverGone) return;
  coverGone = true;
  coverListeners.forEach((l) => l());
}
export function useLaunchCoverShown(phase: LaunchPhase): boolean {
  const gone = useSyncExternalStore(
    (l) => {
      coverListeners.add(l);
      return () => coverListeners.delete(l);
    },
    launchCoverGone,
    launchCoverGone
  );
  return phase.kind !== 'ready' || !gone;
}

/** Tests only */
export function resetLaunchProgress() {
  progress = { base: 0, steps: [], done: [] };
  finishedSteps = new Set();
  coverGone = false;
}

/**
 * How far to move the loading screen's content so it sits in the middle of the whole screen (LYR-177): the
 * screen it covers starts below the status bar (and, once the tab bar shows, ends above it), so its own middle
 * is lower than the screen's. Never moves the content out of its box.
 */
export function launchCenterShift(box: { top: number; height: number }, screen: { top: number; height: number }, contentHeight: number): number {
  const shift = screen.top + screen.height / 2 - (box.top + box.height / 2);
  const room = Math.max(0, (box.height - contentHeight) / 2);
  return Math.max(-room, Math.min(room, shift));
}

const plural = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

/** "French, Spanish", the languages with the most words first; at most three, then "+2" */
export function languagesLine(counts: Record<string, number>): string {
  const names = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([l]) => languageLabel(getLanguageNameFromCode(l) ?? l));
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ');
}

/** What the loading screen says for the start the app picked */
export function launchText(
  start:
    | { kind: 'review'; totals: Record<string, number> }
    | { kind: 'resume'; left: number; total: number; languages: string[] }
    | { kind: 'song'; title: string; artist?: string }
    | { kind: 'plain'; saved: number }
): { title: string; detail?: string } {
  switch (start.kind) {
    case 'review': {
      const due = Object.values(start.totals).reduce((a, b) => a + b, 0);
      const languages = languagesLine(start.totals);
      return { title: 'Preparing your review', detail: [plural(due, 'word') + ' due', languages].filter(Boolean).join(' · ') };
    }
    case 'resume': {
      const counts = Object.fromEntries(start.languages.map((l) => [l, 1]));
      const left = start.total > start.left ? `${start.left} of ${plural(start.total, 'word')} left` : `${plural(start.left, 'word')} left`;
      return { title: 'Picking up your review', detail: [left, languagesLine(counts)].filter(Boolean).join(' · ') };
    }
    case 'song':
      return { title: 'Opening your song', detail: [start.title, start.artist].filter(Boolean).join(' · ') };
    case 'plain':
      return { title: 'Getting things ready', detail: start.saved ? `Nothing due right now · ${plural(start.saved, 'word')} saved` : undefined };
  }
}

const wait = (ms: number) => new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), ms));

export const UPDATE_CHECK_TIMEOUT_MS = 4000;
export const UPDATE_DOWNLOAD_TIMEOUT_MS = 30000;

/**
 * Checks for an update before the app opens, and restarts into it, so the review isn't built and then thrown
 * away by a restart. Slow or no internet: it stops waiting and the app opens; a found update still downloads
 * quietly and is used at the next launch, never restarting the app under the person.
 */
export async function updateBeforeLaunch(deps: {
  check: () => Promise<{ isAvailable: boolean }>;
  fetch: () => Promise<unknown>;
  reload: () => Promise<void>;
  checkTimeoutMs?: number;
  downloadTimeoutMs?: number;
}): Promise<'restarting' | 'none' | 'slow' | 'failed'> {
  setLaunchPhase({ kind: 'checking' });
  const checked = deps.check().then(
    (u) => (u.isAvailable ? ('available' as const) : ('none' as const)),
    () => 'failed' as const
  );
  const first = await Promise.race([checked, wait(deps.checkTimeoutMs ?? UPDATE_CHECK_TIMEOUT_MS)]);
  // The bar moves on whatever the check found (or stopped waiting for it)
  finishLaunchStep('update check');
  if (first === 'available') planLaunchSteps(['update download']);
  if (first === 'timeout') {
    // Found after the app opened: downloaded for next time only
    void checked.then((late) => (late === 'available' ? deps.fetch().catch(() => {}) : undefined));
    return 'slow';
  }
  if (first !== 'available') return first;
  setLaunchPhase({ kind: 'downloading' });
  const fetched = deps.fetch().then(() => 'done' as const, () => 'failed' as const);
  const got = await Promise.race([fetched, wait(deps.downloadTimeoutMs ?? UPDATE_DOWNLOAD_TIMEOUT_MS)]);
  // Still downloading: it finishes quietly and is used at the next launch
  if (got === 'timeout') {
    finishLaunchStep('update download');
    return 'slow';
  }
  finishLaunchStep('update download');
  if (got === 'failed') return 'failed';
  setLaunchPhase({ kind: 'restarting' });
  await deps.reload();
  return 'restarting';
}
