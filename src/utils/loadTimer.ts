import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLayoutEffect, useRef } from 'react';
import { createListeners } from './listeners';
import { perfMark } from './perfLog';

/**
 * The loading timer (Settings > Dev, LYR-491): how long each loading indicator stayed up. A screen says
 * what's loading with useLoadTimer (or draws a TimedSpinner); when that ends, and the timer is on, the time
 * pops up and is kept in a list on this device (not synced).
 */
const ON_KEY = '@lyricsionary_load_timer';
const LOG_KEY = '@lyricsionary_load_log';
export const LOAD_LOG_MAX = 100;
// Shorter than this is a flicker, not a wait
export const LOAD_MIN_MS = 100;

export type LoadEntry = { label: string; ms: number; at: number };

let on = false;
let log: LoadEntry[] = [];
const changes = createListeners();
const finished = createListeners<LoadEntry>();
// Several spinners for one thing (the wide Words columns) are one wait, from the first up to the last gone
const running = new Map<string, { since: number; count: number }>();

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

export const loadTimerOn = () => on;
export const loadLog = () => log;
export const onLoadTimerChange = changes.subscribe;
export const onLoadFinished = finished.subscribe;

const keepLog = () => void AsyncStorage.setItem(LOG_KEY, JSON.stringify(log)).catch(() => {});

export function setLoadTimerOn(value: boolean) {
  on = value;
  void AsyncStorage.setItem(ON_KEY, value ? '1' : '0').catch(() => {});
  changes.notify();
}

export function clearLoadLog() {
  log = [];
  keepLog();
  changes.notify();
}

export async function initLoadTimer() {
  try {
    const [saved, list] = await Promise.all([AsyncStorage.getItem(ON_KEY), AsyncStorage.getItem(LOG_KEY)]);
    on = saved === '1';
    const kept: unknown = list ? JSON.parse(list) : [];
    // Anything already timed while this was being read stays on top
    if (Array.isArray(kept)) log = [...log, ...(kept as LoadEntry[])].slice(0, LOAD_LOG_MAX);
    changes.notify();
  } catch {
    // Nothing kept that can be read: starts empty and off
  }
}

function record(label: string, ms: number) {
  if (!on || ms < LOAD_MIN_MS) return;
  const entry = { label, ms: Math.round(ms), at: Date.now() };
  perfMark(`recorded ${label} ${entry.ms}`);
  log = [entry, ...log].slice(0, LOAD_LOG_MAX);
  keepLog();
  changes.notify();
  finished.notify(entry);
}

/** Times one part of a longer wait, which gets its own line in the list only if it took long enough */
export async function timeLoadPart<T>(label: string, work: Promise<T>): Promise<T> {
  const since = now();
  const result = await work;
  record(label, now() - since);
  return result;
}

/**
 * Starts timing `label`; the returned call ends it. `drop` ends it without a time, for a wait left for
 * another one before it was over. Timed whether the timer is on or not, since the setting is still being
 * read when the app's own start is timed
 */
export function startLoad(label: string): (drop?: boolean) => void {
  const wait = running.get(label) ?? { since: now(), count: 0 };
  wait.count++;
  running.set(label, wait);
  let ended = false;
  return (drop) => {
    if (ended) return;
    ended = true;
    if (--wait.count > 0) return;
    // After the frame that shows what was loaded, so drawing it counts too
    requestAnimationFrame(() =>
      setTimeout(() => {
        // Up again before that frame: the same wait goes on
        if (wait.count > 0 || running.get(label) !== wait) return;
        running.delete(label);
        if (!drop) record(label, now() - wait.since);
      }, 0),
    );
  };
}

/** Times `label` for as long as it's given; null once what was loading is on screen */
export function useLoadTimer(label: string | null) {
  const latest = useRef(label);
  latest.current = label;
  useLayoutEffect(() => {
    if (!label) return;
    const end = startLoad(label);
    // Straight to another wait (the view was switched mid-load): this one never finished
    return () => end(latest.current !== null && latest.current !== label);
  }, [label]);
}

export const loadSeconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** "Today 10:58 AM", or the date and time for an older one */
export function loadWhen(at: number, today = Date.now()): string {
  const d = new Date(at);
  const time = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
  const day = d.toDateString() === new Date(today).toDateString() ? 'Today' : `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })}`;
  return `${day} ${time}`;
}

/** The list as text to paste into a chat */
export function loadReport(header: string): string {
  return [header, ...log.map((e) => `${loadWhen(e.at)} · ${e.label} · ${loadSeconds(e.ms)}`)].join('\n');
}
