import type { WordEntry } from '../../types';

/** One sitting with a book (LYR-357): starts by itself when the reader is opened, and counts up */
export interface ReadingSession {
  startedAt: number;
  /** Time read, without the time away, idle or paused */
  ms: number;
  /** When the reader was last in use, paused or not */
  lastAt: number;
  paused: boolean;
  /** `ms` by the device that counted it, so two devices' time adds up when synced (LYR-556) */
  parts?: Record<string, number>;
  /** When it was last paused or resumed: the newer of two devices' wins */
  toggledAt?: number;
}

/** The session as it's saved and synced: `endedAt` is the last End session, on any device */
export interface ReadingTimer {
  session: ReadingSession | null;
  endedAt: number;
}

/** After this long away from the reader, opening it again is a new session */
export const NEW_SESSION_AFTER_MS = 10 * 60_000;
/** How often the time is counted (usageTime's tick); the clock runs on by itself for up to this long in between */
export const SESSION_TICK_MS = 1_000;

export const SESSION_GOALS = [0, 10, 20, 30, 45];
export const validGoal = (minutes: number) => (SESSION_GOALS.includes(minutes) ? minutes : 0);

export const isSessionOver = (session: ReadingSession, now: number) => now - session.lastAt > NEW_SESSION_AFTER_MS;

/** The time since the session was last counted, as far as it can count by itself */
const sinceCounted = (session: ReadingSession, now: number, most: number) => (session.paused ? 0 : Math.max(0, Math.min(now - session.lastAt, most)));

const sum = (parts: Record<string, number>) => Object.values(parts).reduce((a, b) => a + b, 0);

/** The session with its time set to `ms`, the difference counted as `device`'s */
function withTime(session: ReadingSession, ms: number, device: string | undefined): ReadingSession {
  if (!device) return { ...session, ms };
  const parts = session.parts ?? (session.ms > 0 ? { [device]: session.ms } : {});
  const added = ms - session.ms;
  return { ...session, ms, parts: added > 0 ? { ...parts, [device]: (parts[device] ?? 0) + added } : parts };
}

/** The session after the reader was in use for another `elapsed` ms; a new one when there's none or the last is over */
export function countReading(session: ReadingSession | null, elapsed: number, now: number, device?: string): ReadingSession {
  if (!session || isSessionOver(session, now)) return { startedAt: now, ms: 0, lastAt: now, paused: false };
  return { ...withTime(session, session.ms + sinceCounted(session, now, elapsed), device), lastAt: now };
}

/** The time read so far, moving on between counts so a clock can show seconds */
export const sessionMs = (session: ReadingSession | null, now: number) =>
  !session || isSessionOver(session, now) ? 0 : session.ms + sinceCounted(session, now, SESSION_TICK_MS);

export function setSessionPaused(session: ReadingSession, paused: boolean, now: number, device?: string): ReadingSession {
  return { ...withTime(session, sessionMs(session, now), device), lastAt: now, paused, toggledAt: now };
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

/** One key order, so the same timer is the same text on every device and doesn't sync back and forth */
export function timerText({ session: s, endedAt }: ReadingTimer): string {
  const parts = s?.parts && Object.fromEntries(Object.entries(s.parts).sort(([a], [b]) => (a < b ? -1 : 1)));
  const session = s && { startedAt: s.startedAt, ms: s.ms, lastAt: s.lastAt, paused: s.paused, parts: parts || undefined, toggledAt: s.toggledAt };
  return JSON.stringify({ session, endedAt });
}

function readOne(s: any): ReadingSession | null {
  if (!s || ![s.startedAt, s.ms, s.lastAt].every((n) => typeof n === 'number')) return null;
  const session: ReadingSession = { startedAt: s.startedAt, ms: s.ms, lastAt: s.lastAt, paused: s.paused === true };
  if (s.parts && typeof s.parts === 'object') session.parts = s.parts;
  if (typeof s.toggledAt === 'number') session.toggledAt = s.toggledAt;
  return session;
}

/** A saved timer, or a session saved before it synced; empty for a broken save */
export function readTimer(json: string | null): ReadingTimer {
  try {
    const t = json ? JSON.parse(json) : null;
    if (t && 'endedAt' in t) return { session: readOne(t.session), endedAt: Number(t.endedAt) || 0 };
    return { session: readOne(t), endedAt: 0 };
  } catch {
    return { session: null, endedAt: 0 };
  }
}

/**
 * Two devices' timers as one. The same sitting (less than the new-session wait apart) adds up what each
 * device counted, never the same device's twice; otherwise the one read last goes on. One ended on either
 * device is gone, unless it was read on after that
 */
export function mergeTimers(a: ReadingTimer, b: ReadingTimer): ReadingTimer {
  const endedAt = Math.max(a.endedAt, b.endedAt);
  const [x, y] = [a.session, b.session].map((s) => (s && s.lastAt > endedAt ? s : null));
  if (!x || !y) return { session: x ?? y, endedAt };
  const newer = y.lastAt > x.lastAt ? y : x;
  const sameSitting = x.startedAt <= y.lastAt + NEW_SESSION_AFTER_MS && y.startedAt <= x.lastAt + NEW_SESSION_AFTER_MS;
  if (!sameSitting) return { session: newer, endedAt };
  const parts: Record<string, number> = { ...x.parts };
  for (const [device, ms] of Object.entries(y.parts ?? {})) parts[device] = Math.max(parts[device] ?? 0, ms);
  const toggled = (y.toggledAt ?? 0) > (x.toggledAt ?? 0) ? y : x;
  return {
    session: {
      startedAt: Math.min(x.startedAt, y.startedAt),
      // A session with nothing counted yet has no parts
      ms: Math.max(sum(parts), x.ms, y.ms),
      lastAt: newer.lastAt,
      paused: toggled.toggledAt ? toggled.paused : newer.paused,
      parts,
      toggledAt: toggled.toggledAt,
    },
    endedAt,
  };
}

/** A timer read from storage, without a session that's over */
export function currentTimer({ session, endedAt }: ReadingTimer, now: number): ReadingTimer {
  return { session: session && !isSessionOver(session, now) ? session : null, endedAt };
}
