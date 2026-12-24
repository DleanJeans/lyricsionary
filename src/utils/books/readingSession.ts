import type { WordEntry } from '../../types';

/** One sitting with a book (LYR-357): starts by itself when the reader is opened, and counts up */
export interface ReadingSession {
  startedAt: number;
  /** Time read, without the time away, idle or paused */
  ms: number;
  /** When the reader was last in use, paused or not */
  lastAt: number;
  paused: boolean;
}

/** After this long away from the reader, opening it again is a new session */
export const NEW_SESSION_AFTER_MS = 10 * 60_000;
/** How often the time is counted (usageTime's tick); the clock runs on by itself for up to this long in between */
export const SESSION_TICK_MS = 5_000;

export const SESSION_GOALS = [0, 10, 20, 30, 45];
export const validGoal = (minutes: number) => (SESSION_GOALS.includes(minutes) ? minutes : 0);

export const isSessionOver = (session: ReadingSession, now: number) => now - session.lastAt > NEW_SESSION_AFTER_MS;

/** The time since the session was last counted, as far as it can count by itself */
const sinceCounted = (session: ReadingSession, now: number, most: number) => (session.paused ? 0 : Math.max(0, Math.min(now - session.lastAt, most)));

/** The session after the reader was in use for another `elapsed` ms; a new one when there's none or the last is over */
export function countReading(session: ReadingSession | null, elapsed: number, now: number): ReadingSession {
  if (!session || isSessionOver(session, now)) return { startedAt: now, ms: 0, lastAt: now, paused: false };
  return { ...session, ms: session.ms + sinceCounted(session, now, elapsed), lastAt: now };
}

/** The time read so far, moving on between counts so a clock can show seconds */
export const sessionMs = (session: ReadingSession | null, now: number) =>
  !session || isSessionOver(session, now) ? 0 : session.ms + sinceCounted(session, now, SESSION_TICK_MS);

export function setSessionPaused(session: ReadingSession, paused: boolean, now: number): ReadingSession {
  return { ...session, ms: sessionMs(session, now), lastAt: now, paused };
}

/** Whether the goal was reached between two counts; a goal set below the time already read isn't announced */
export const goalReached = (before: number, after: number, goalMinutes: number) => goalMinutes > 0 && before < goalMinutes * 60_000 && after >= goalMinutes * 60_000;

/** How far along the goal is, 0 to 100 */
export const goalPercent = (ms: number, goalMinutes: number) => (goalMinutes > 0 ? Math.min(100, (ms / (goalMinutes * 60_000)) * 100) : 0);

/** "12:40", or "1:02:40" from an hour */
export function formatClock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`;
}

/** "24 minutes", "1 hour 5 minutes" or "less than a minute" */
export function spokenTime(ms: number): string {
  const total = Math.floor(ms / 60_000);
  if (total < 1) return 'less than a minute';
  const of = (n: number, unit: string) => (n > 0 ? [`${n} ${unit}${n === 1 ? '' : 's'}`] : []);
  return [...of(Math.floor(total / 60), 'hour'), ...of(total % 60, 'minute')].join(' ');
}

/** The words saved from a book since the session began, in the order they were saved */
export const sessionWords = (words: WordEntry[], startedAt: number | undefined) =>
  startedAt === undefined
    ? []
    : words.filter((w) => (w.savedAt ?? 0) >= startedAt && w.contexts.some((c) => c.bookId)).sort((a, b) => (a.savedAt ?? 0) - (b.savedAt ?? 0));

/** A session kept from before the app closed; null for a broken save or one that's over */
export function readSession(json: string | null, now: number): ReadingSession | null {
  try {
    const s = json ? JSON.parse(json) : null;
    if (!s || ![s.startedAt, s.ms, s.lastAt].every((n) => typeof n === 'number')) return null;
    const session = { startedAt: s.startedAt, ms: s.ms, lastAt: s.lastAt, paused: s.paused === true };
    return isSessionOver(session, now) ? null : session;
  } catch {
    return null;
  }
}
