import { describe, expect, it } from 'vitest';
import { countReading, formatClock, goalPercent, goalReached, NEW_SESSION_AFTER_MS, readTimer, currentTimer, sessionMs, sessionWords, setSessionPaused, spokenTime } from '../src/utils/books/readingSession';
import { readBookSettings } from '../src/utils/books/readSettings';
import { readerBackStep } from '../src/utils/books/readerHeader';

const T = 1_800_000_000_000;
const MIN = 60_000;

const readSession = (json: string, now: number) => currentTimer(readTimer(json), now).session;

describe('reading session (LYR-357)', () => {
  it('starts by itself and counts the time the reader is in use', () => {
    let s = countReading(null, 5000, T);
    expect(s).toEqual({ startedAt: T, ms: 0, lastAt: T, paused: false });
    s = countReading(s, 5000, T + 5000);
    s = countReading(s, 5000, T + 10_000);
    expect(s.ms).toBe(10_000);
    // Two minutes in another app: only the last tick counts
    expect(countReading(s, 5000, T + 10_000 + 2 * MIN).ms).toBe(15_000);
  });

  it('is a new session after 10 minutes away, also when it was paused', () => {
    const s = { startedAt: T, ms: 9 * MIN, lastAt: T, paused: true };
    expect(countReading(s, 5000, T + NEW_SESSION_AFTER_MS).startedAt).toBe(T);
    expect(countReading(s, 5000, T + NEW_SESSION_AFTER_MS + 1)).toEqual({ startedAt: T + NEW_SESSION_AFTER_MS + 1, ms: 0, lastAt: T + NEW_SESSION_AFTER_MS + 1, paused: false });
    expect(sessionMs(s, T + NEW_SESSION_AFTER_MS + 1)).toBe(0);
  });

  it('stays paused while the reader is in use, and goes on from the same time', () => {
    let s = countReading(countReading(null, 0, T), 5000, T + 5000);
    s = setSessionPaused(s, true, T + 5700);
    expect(s.ms).toBe(5700);
    for (let t = 1; t <= 30; t++) s = countReading(s, 5000, T + 5700 + t * MIN);
    expect(s).toMatchObject({ startedAt: T, ms: 5700, paused: true });
    s = setSessionPaused(s, false, s.lastAt + 1000);
    expect(countReading(s, 5000, s.lastAt + 3000).ms).toBe(8700);
  });

  it('runs the clock between counts and never jumps back', () => {
    const s = { startedAt: T, ms: MIN, lastAt: T, paused: false };
    expect(sessionMs(s, T + 600)).toBe(MIN + 600);
    expect(sessionMs(s, T + 2 * MIN)).toBe(MIN + 1000);
    expect(countReading(s, 5000, T + 2 * MIN).ms).toBe(MIN + 5000);
  });

  it('announces a goal once, when it is passed', () => {
    expect(goalReached(20 * MIN - 1, 20 * MIN, 20)).toBe(true);
    expect(goalReached(20 * MIN, 21 * MIN, 20)).toBe(false);
    expect(goalReached(0, 99 * MIN, 0)).toBe(false);
    expect(goalPercent(5 * MIN, 20)).toBe(25);
    expect(goalPercent(50 * MIN, 20)).toBe(100);
  });

  it('writes the time', () => {
    expect(formatClock(12 * MIN + 40_000)).toBe('12:40');
    expect(formatClock(62 * MIN + 5000)).toBe('1:02:05');
    expect(spokenTime(30_000)).toBe('less than a minute');
    expect(spokenTime(MIN)).toBe('1 minute');
    expect(spokenTime(65 * MIN)).toBe('1 hour 5 minutes');
  });

  it("lists the words saved from books since it began", () => {
    const word = (id: string, savedAt: number | undefined, bookId?: string) => ({ id, savedAt, contexts: [{ context: '', bookId }] }) as any;
    const words = [word('late', T + 2, 'b'), word('first', T, 'b'), word('song', T + 1), word('before', T - 1, 'b'), word('old', undefined, 'b')];
    expect(sessionWords(words, T).map((w) => w.id)).toEqual(['first', 'late']);
    expect(sessionWords(words, undefined)).toEqual([]);
  });

  it('is kept over a restart, unless it is over or broken', () => {
    const s = { startedAt: T, ms: MIN, lastAt: T, paused: false };
    expect(readSession(JSON.stringify(s), T + MIN)).toEqual(s);
    expect(readSession(JSON.stringify(s), T + 11 * MIN)).toBeNull();
    expect(readSession('{', T)).toBeNull();
    expect(readSession(null, T)).toBeNull();
  });

  it('starts with no goal, in the corner while the menus are hidden; Back closes its panel first', () => {
    const learn: any = { fontSize: 18, annotationGap: 0 };
    expect(readBookSettings(null, learn)).toMatchObject({ timerGoal: 0, timerWhenHidden: true });
    expect(readBookSettings('{"timerGoal":30,"timerWhenHidden":false}', learn)).toMatchObject({ timerGoal: 30, timerWhenHidden: false });
    expect(readBookSettings('{"timerGoal":7}', learn).timerGoal).toBe(0);
  });

  it('shows the timer as mm:ss unless Minutes was picked (LYR-478)', () => {
    const learn: any = { fontSize: 18, annotationGap: 0 };
    expect(readBookSettings(null, learn).timerFace).toBe('clock');
    expect(readBookSettings('{"timerFace":"minutes"}', learn).timerFace).toBe('minutes');
    expect(readBookSettings('{"timerFace":"words"}', learn).timerFace).toBe('clock');
    expect(formatClock(42_000)).toBe('0:42');
    expect(readerBackStep({ timerOpen: true, settingsOpen: false, settingsClosing: false, selected: false, markMode: true, searchOpen: false })).toBe('timer');
  });

});
