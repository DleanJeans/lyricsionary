import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { countedTime, idleAfter } from '../src/utils/usageTime';
import { countWhileReadingAloud, isReadingAloud, lastTouchedAt, typing } from '../src/utils/inUse';

const app = vi.hoisted(() => ({ route: 'Words', stored: new Map<string, string>(), onState: (_: string) => {}, cleanup: undefined as void | (() => void) }));

vi.mock('react', () => ({
  useEffect: (effect: () => void | (() => void)) => (app.cleanup = effect()),
  useState: (first: unknown) => [typeof first === 'function' ? (first as () => unknown)() : first, () => {}],
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: { currentState: 'active', addEventListener: (_: string, on: (state: string) => void) => ((app.onState = on), { remove: () => {} }) },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => app.stored.get(key) ?? null,
    setItem: async (key: string, value: string) => void app.stored.set(key, value),
    removeItem: async (key: string) => void app.stored.delete(key),
  },
}));
vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => true, getCurrentRoute: () => ({ name: app.route }) } }));
vi.mock('../src/store/useStore', () => ({ useStore: { getState: () => ({ songs: [], currentSongId: null }), subscribe: () => () => {} } }));
const reading = vi.hoisted(() => ({ counted: 0, calls: 0, idle: false }));
vi.mock('../src/store/useReadingSession', () => ({
  READING_TIMER_KEY: '@lyricsionary_reading_timer',
  useReadingSession: { getState: () => ({ load: async () => {}, save: async () => {}, setIdle: (on: boolean) => (reading.idle = on), count: (ms: number) => (reading.calls++, (reading.counted += ms), true) }) },
}));

describe('how long after a touch time counts (LYR-428)', () => {
  it('is 30 seconds in a book, 15 with lyrics and 10 anywhere else', () => {
    expect(idleAfter('books')).toBe(30_000);
    expect(idleAfter('lyrics')).toBe(15_000);
    expect(idleAfter(null)).toBe(10_000);
  });

  it('counts only up to the limit, except while a book is read aloud', () => {
    expect(countedTime(9000, 10_000, 0, null, false)).toBe(1000);
    expect(countedTime(9500, 10_500, 0, null, false)).toBe(500);
    expect(countedTime(20_000, 21_000, 0, null, false)).toBe(0);
    expect(countedTime(20_000, 21_000, 0, 'books', false)).toBe(1000);
    expect(countedTime(50_000, 51_000, 0, 'books', true)).toBe(1000);
    // A phone that slept doesn't count its sleep
    expect(countedTime(0, 3_600_000, 3_599_999, null, false)).toBe(10_000);
  });

  it('counts typing as a touch, and reading aloud until it stops', () => {
    vi.useFakeTimers({ now: 5_000_000 });
    let text = '';
    typing((t) => (text = t))('bonjour');
    expect([text, lastTouchedAt()]).toEqual(['bonjour', 5_000_000]);
    const stop = countWhileReadingAloud();
    expect(isReadingAloud()).toBe(true);
    stop();
    expect(isReadingAloud()).toBe(false);
    vi.useRealTimers();
  });
});

describe('the time counted while the app runs (LYR-428)', () => {
  let service: typeof import('../src/services/usageTime');
  const total = () => service.useUsageTime().today;
  const wait = (s: number) => vi.advanceTimersByTimeAsync(s * 1000);

  beforeAll(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 26, 12).getTime() });
    service = await import('../src/services/usageTime');
    service.useUsageTracker();
  });
  afterAll(() => {
    app.cleanup?.();
    vi.useRealTimers();
  });
  beforeEach(async () => {
    app.route = 'Words';
    await wait(60);
  });

  it('leaves the idle time out of the Total', async () => {
    const before = total();
    service.markTouched();
    await wait(120);
    expect(total() - before).toBe(10_000);
  });

  it('counts a book for 30 seconds after the last scroll, in the session too', async () => {
    app.route = 'Read';
    const before = total();
    const session = reading.counted;
    service.markTouched();
    await wait(120);
    expect(total() - before).toBe(30_000);
    expect(reading.counted - session).toBe(30_000);
  });

  it('starts the reading session as the reader opens', async () => {
    app.route = 'Read';
    const calls = reading.calls;
    service.markReading();
    expect(reading.calls).toBeGreaterThan(calls);
  });

  it('adds nothing for coming back to the app without a touch', async () => {
    const before = total();
    app.onState('background');
    await wait(30);
    app.onState('active');
    await wait(30);
    expect(total()).toBe(before);
  });

  it('tells the reader it is idle after 30 seconds, until the next touch (LYR-443)', async () => {
    app.route = 'Read';
    service.markReading();
    await wait(29);
    expect(reading.idle).toBe(false);
    await wait(3);
    expect(reading.idle).toBe(true);
    service.markTouched();
    await wait(1);
    expect(reading.idle).toBe(false);
  });
});
