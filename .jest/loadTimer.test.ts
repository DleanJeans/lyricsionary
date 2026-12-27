import { readFileSync } from 'fs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => {
  const kept = new Map<string, string>();
  return { default: { getItem: vi.fn(async (k: string) => kept.get(k) ?? null), setItem: vi.fn(async (k: string, v: string) => void kept.set(k, v)) } };
});

import { clearLoadLog, LOAD_LOG_MAX, loadLog, loadReport, loadSeconds, loadWhen, onLoadFinished, setLoadTimerOn, startLoad, timeLoadPart } from '../src/utils/loadTimer';

describe('loading timer (LYR-491)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 16));
    setLoadTimerOn(true);
    clearLoadLog();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const wait = (ms: number) => vi.advanceTimersByTime(ms);

  it('records how long a wait took and tells the pop-up', () => {
    const seen: string[] = [];
    const off = onLoadFinished((e) => seen.push(`${e.label} ${loadSeconds(e.ms)}`));
    const end = startLoad('Opening a book');
    wait(2000);
    end();
    wait(100);
    off();
    expect(seen).toEqual(['Opening a book 2.0 s']);
    expect(loadLog().map((e) => e.label)).toEqual(['Opening a book']);
    expect(loadReport('Loading times')).toContain('Opening a book · 2.0 s');
  });

  it('times one part of a longer wait, leaving out a flicker', async () => {
    await timeLoadPart('quick', Promise.resolve(1));
    const read = timeLoadPart('Opening a book, reading its text', new Promise((r) => setTimeout(() => r('text'), 700)));
    wait(700);
    expect(await read).toBe('text');
    expect(loadLog().map((e) => `${e.label} ${loadSeconds(e.ms)}`)).toEqual(['Opening a book, reading its text 0.7 s']);
  });

  it('counts two spinners for one thing as one wait', () => {
    const a = startLoad('Words · Top');
    wait(500);
    const b = startLoad('Words · Top');
    a();
    wait(500);
    b();
    wait(100);
    expect(loadLog()).toHaveLength(1);
    expect(loadLog()[0].ms).toBeGreaterThanOrEqual(1000);
  });

  it('keeps nothing when off, for a flicker, or for a wait left for another', () => {
    startLoad('flicker')();
    wait(100);
    const left = startLoad('left');
    wait(500);
    left(true);
    wait(100);
    setLoadTimerOn(false);
    const off = startLoad('off');
    wait(500);
    off();
    wait(100);
    expect(loadLog()).toEqual([]);
  });

  it('keeps the latest ones only', () => {
    for (let i = 0; i <= LOAD_LOG_MAX; i++) {
      const end = startLoad(`wait ${i}`);
      wait(200);
      end();
      wait(100);
    }
    expect(loadLog()).toHaveLength(LOAD_LOG_MAX);
    expect(loadLog()[0].label).toBe(`wait ${LOAD_LOG_MAX}`);
  });

  it('writes the time of day, with the date for an older one', () => {
    const at = new Date(2026, 11, 27, 13, 5).getTime();
    expect(loadWhen(at, at)).toBe('Today 1:05 PM');
    expect(loadWhen(at, new Date(2026, 11, 28).getTime())).toBe('27 Dec 1:05 PM');
  });
});

it('times a switch of Settings tabs', () => {
  const screen = readFileSync('src/screens/SettingsScreen.tsx', 'utf8');
  expect(screen).toContain('startLoad(`Settings, ${SETTINGS_TABS.find');
  expect(screen).toContain('<SettingsTabs selected={tab} onSelect={selectTab} />');
});
