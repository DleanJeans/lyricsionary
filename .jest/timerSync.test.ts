import { describe, expect, it } from 'vitest';
import { countReading, mergeTimers, readTimer, setSessionPaused, timerText, type ReadingTimer } from '../src/utils/books/readingSession';
import { sumUsage, usageSourcesText } from '../src/utils/usageTime';
import { docId, hashText, mergeUsage, planSync, type SyncRecord } from '../src/services/sync/records';

const MIN = 60_000;
const T = new Date(2026, 11, 27, 12).getTime();
const timer = (device: string, from: number, to: number, endedAt = 0): ReadingTimer => {
  let session = countReading(null, 0, from, device);
  for (let at = from + 1000; at <= to; at += 1000) session = countReading(session, 1000, at, device);
  return { session, endedAt };
};

describe('reading timer between devices (LYR-556)', () => {
  it('adds up the same sitting read on two devices, once however often it merges', () => {
    const phone = timer('phone', T, T + 3 * MIN);
    const web = timer('web', T + 5 * MIN, T + 7 * MIN);
    const merged = mergeTimers(phone, web);
    expect(merged.session).toMatchObject({ startedAt: T, ms: 5 * MIN, lastAt: T + 7 * MIN });
    expect(timerText(mergeTimers(merged, web))).toBe(timerText(merged));
    expect(timerText(mergeTimers(phone, merged))).toBe(timerText(merged));
    // Reading on counts on top
    expect(countReading(merged.session, 1000, T + 7 * MIN + 1000, 'phone').ms).toBe(5 * MIN + 1000);
  });

  it('goes on with the later of two sittings', () => {
    const old = timer('phone', T, T + MIN);
    const later = timer('web', T + 30 * MIN, T + 32 * MIN);
    expect(mergeTimers(old, later).session?.ms).toBe(2 * MIN);
  });

  it('takes an End session from the other device, unless it was read on after', () => {
    const here = timer('phone', T, T + 3 * MIN);
    expect(mergeTimers(here, { session: null, endedAt: T + 4 * MIN }).session).toBeNull();
    expect(mergeTimers(here, { session: null, endedAt: T + 2 * MIN }).session?.ms).toBe(3 * MIN);
  });

  it('takes the pause or resume pressed last', () => {
    const read = timer('phone', T, T + MIN).session!;
    const paused = { session: setSessionPaused(read, true, T + MIN, 'phone'), endedAt: 0 };
    expect(mergeTimers({ session: read, endedAt: 0 }, paused).session?.paused).toBe(true);
  });

  it('reads a session saved before it synced', () => {
    expect(readTimer(JSON.stringify({ startedAt: 1, ms: 2, lastAt: 3, paused: false }))).toEqual({ session: { startedAt: 1, ms: 2, lastAt: 3, paused: false }, endedAt: 0 });
  });

  it('adds each device’s time in the totals, without counting one twice', () => {
    const day = '2026-12-27';
    const merged = mergeUsage({ before: { all: { [day]: 5 } }, phone: { all: { [day]: 10 } } }, { before: { all: { [day]: 5 } }, web: { all: { [day]: 20 } } });
    expect(sumUsage(mergeUsage(merged, merged)).all).toEqual({ [day]: 35 });
    expect(usageSourcesText({ b: { all: { '2026-01-01': 1, [day]: 2 } }, a: {} }, T)).toBe(`{"a":{},"b":{"all":{"${day}":2}}}`);
  });

  it('puts back a device’s time that another’s send left out', () => {
    const rec = (t: ReadingTimer): SyncRecord => ({ kind: 'key', id: 'reading_timer', data: timerText(t) });
    const mine = rec(timer('phone', T, T + MIN));
    const theirs = rec(timer('web', T, T + 2 * MIN));
    const plan = planSync([mine], [{ ...theirs, serverAt: 1 }], { [docId('key', 'reading_timer')]: hashText(mine.data) });
    expect(readTimer(plan.apply[0].data).session?.ms).toBe(3 * MIN);
    expect(plan.push).toEqual(plan.apply);
  });
});
