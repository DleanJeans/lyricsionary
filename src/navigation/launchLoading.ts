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
  phase = next;
  listeners.forEach((l) => l());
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
  if (got === 'timeout') return 'slow';
  if (got === 'failed') return 'failed';
  setLaunchPhase({ kind: 'restarting' });
  await deps.reload();
  return 'restarting';
}
