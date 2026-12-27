import { readFileSync } from 'node:fs';
import { backoffDelay, parseRetryAfter, resetWiktionaryFetchForTests, wiktionaryFetch, wiktionaryRequestsWaiting } from '../src/utils/wiktionaryFetch';

const ok = () => ({ ok: true, status: 200, headers: { get: () => null } }) as unknown as Response;
const tooMany = (retryAfter: string | null = null) =>
  ({ ok: false, status: 429, headers: { get: (h: string) => (h === 'Retry-After' ? retryAfter : null) } }) as unknown as Response;

describe('wiktionaryFetch (LYR-129)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetWiktionaryFetchForTests();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs at most two requests at a time, spaced apart, instead of a burst', async () => {
    let running = 0;
    let most = 0;
    const startedAt: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => {
      running++;
      most = Math.max(most, running);
      startedAt.push(Date.now());
      await new Promise((r) => setTimeout(r, 300));
      running--;
      return ok();
    }));
    const all = Promise.all(Array.from({ length: 8 }, (_, i) => wiktionaryFetch(`https://en.wiktionary.org/a${i}`)));
    expect(wiktionaryRequestsWaiting()).toBe(7);
    await vi.advanceTimersByTimeAsync(5_000);
    await all;
    expect(most).toBe(2);
    expect(startedAt).toHaveLength(8);
    for (let i = 1; i < startedAt.length; i++) expect(startedAt[i] - startedAt[i - 1]).toBeGreaterThanOrEqual(100);
  });

  it('puts a request marked next ahead of those waiting (LYR-500)', async () => {
    const fetchMock = vi.fn(async (_url: string) => ok());
    vi.stubGlobal('fetch', fetchMock);
    const all = Promise.all(['a', 'b', 'c'].map((word) => wiktionaryFetch(word)));
    const next = wiktionaryFetch('base', { next: true });
    await vi.advanceTimersByTimeAsync(2_000);
    await Promise.all([all, next]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['a', 'base', 'b', 'c']);
  });

  it('stays under the per-minute budget', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
    const all = Promise.all(Array.from({ length: 160 }, (_, i) => wiktionaryFetch(`https://en.wiktionary.org/b${i}`)));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock.mock.calls.length).toBe(150);
    await vi.advanceTimersByTimeAsync(60_000);
    await all;
    expect(fetchMock).toHaveBeenCalledTimes(160);
  });

  it('pauses everything on a 429 for Retry-After, then tries the request again', async () => {
    const responses = [tooMany('5'), ok(), ok()];
    const fetchMock = vi.fn(async () => responses.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    const first = wiktionaryFetch('https://en.wiktionary.org/c1');
    const second = wiktionaryFetch('https://en.wiktionary.org/c2');
    await vi.advanceTimersByTimeAsync(1_000);
    // The first was refused, so the second waits too
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect((await first).status).toBe(200);
    expect((await second).status).toBe(200);
  });

  it('hands the 429 back after a few tries', async () => {
    const fetchMock = vi.fn(async () => tooMany());
    vi.stubGlobal('fetch', fetchMock);
    const result = wiktionaryFetch('https://en.wiktionary.org/d');
    await vi.advanceTimersByTimeAsync(120_000);
    expect((await result).status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('reads Retry-After in seconds or as a date, and backs off when it is missing', () => {
    expect(parseRetryAfter('3', 0)).toBe(3_000);
    expect(parseRetryAfter(new Date(10_000).toUTCString(), 0)).toBe(10_000);
    expect(parseRetryAfter('9999', 0)).toBe(60_000);
    expect(parseRetryAfter(null, 0)).toBeUndefined();
    expect(parseRetryAfter('soon', 0)).toBeUndefined();
    expect(backoffDelay(undefined, 1)).toBe(2_000);
    expect(backoffDelay(undefined, 3)).toBe(8_000);
    expect(backoffDelay(undefined, 20)).toBe(60_000);
    expect(backoffDelay(5_000, 7)).toBe(5_000);
  });
});

describe('Wiktionary requests (LYR-129)', () => {
  it('all go through the shared queue', () => {
    const source = readFileSync('src/utils/wiktionary.ts', 'utf8');
    expect(source).not.toMatch(/[^A-Za-z]fetch\(/);
  });

  it("Learn preloads unsaved words only while the song's lyrics are shown", () => {
    const source = readFileSync('src/screens/LearnScreen.tsx', 'utf8');
    expect(source).toMatch(/const songShown = learnFocused && !inQuiz && !writing && appActive;/);
    expect(source).toMatch(/if \(!songShown \|\| !preloadCacheLoaded/);
    expect(source).toMatch(/if \(!preloadAliveRef\.current \|\| !preloadAllowedRef\.current/);
  });
});
