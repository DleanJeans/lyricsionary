import AsyncStorage from '@react-native-async-storage/async-storage';
import { createListeners } from './listeners';
import { useLayoutEffect } from 'react';

/**
 * Quiz timing: a recorder the user turns on in the sidebar to find what makes the app slow on their
 * phone. It keeps a timeline of marks (Next pressed, quiz shown), timed work (a screen's render, a save)
 * and freezes of the JS thread, and copies it as text to send. Off, every call returns at once.
 */
const KEY = '@lyricsionary_perf_log';
const MAX = 600;
// A freeze is a check that ran this much later than asked
const TICK_MS = 50;
const FREEZE_MS = 100;

type Event = { t: number; kind: 'mark' | 'time' | 'freeze'; label: string; ms?: number };

let on = false;
let started = 0;
let events: Event[] = [];
let ticker: ReturnType<typeof setInterval> | null = null;
let lastTick = 0;
const { subscribe, notify } = createListeners();

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

function push(e: Event) {
  events.push(e);
  console.log('[perf]', Math.round(e.t), e.kind, e.label, e.ms ?? '');
  if (events.length > MAX) events = events.slice(events.length - MAX);
}

export const perfOn = () => on;

export function setPerfOn(value: boolean) {
  on = value;
  void AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => {});
  if (ticker) clearInterval(ticker);
  ticker = null;
  if (value) {
    started = now();
    events = [];
    lastTick = now();
    ticker = setInterval(() => {
      const t = now();
      const late = t - lastTick - TICK_MS;
      if (late > FREEZE_MS) push({ t: lastTick + TICK_MS - started, kind: 'freeze', label: 'JS busy', ms: Math.round(late) });
      lastTick = t;
    }, TICK_MS);
  }
  notify();
}

export function loadPerfOn() {
  void AsyncStorage.getItem(KEY)
    .then((v) => {
      if (v === '1') setPerfOn(true);
    })
    .catch(() => {});
}

export const onPerfChange = subscribe;

export function perfMark(label: string) {
  if (on) push({ t: now() - started, kind: 'mark', label });
}

/** Times a piece of synchronous work; only spans over 2 ms are kept */
export function perfTime<T>(label: string, fn: () => T): T {
  if (!on) return fn();
  const t0 = now();
  try {
    return fn();
  } finally {
    const ms = now() - t0;
    if (ms > 2) push({ t: t0 - started, kind: 'time', label, ms: Math.round(ms) });
  }
}

/**
 * How long a component took from the start of its render until it and everything inside it were on
 * screen (its layout effect runs after its children's), kept when over 5 ms
 */
export function usePerfRender(name: string) {
  const t0 = on ? now() : 0;
  useLayoutEffect(() => {
    if (!on || !t0) return;
    const ms = now() - t0;
    if (ms > 5) push({ t: t0 - started, kind: 'time', label: `render ${name}`, ms: Math.round(ms) });
  });
}

/** Marks when the screen has drawn: after the next frame, once the JS thread is free */
export function perfMarkPainted(label: string) {
  if (!on) return;
  requestAnimationFrame(() => setTimeout(() => perfMark(label), 0));
}

export function clearPerf() {
  started = now();
  events = [];
}

export const perfCount = () => events.length;

/** The timeline as text: one line per event, ms since the recorder started, plus each Next's total */
export function perfReport(header: string): string {
  const lines = [header];
  let nextDown: number | null = null;
  for (const e of events) {
    const at = String(Math.round(e.t)).padStart(7);
    if (e.kind === 'mark' && e.label === 'next down') nextDown = e.t;
    let extra = '';
    if (e.kind === 'mark' && e.label === 'quiz painted' && nextDown !== null) {
      extra = `   <== Next took ${Math.round(e.t - nextDown)} ms`;
      nextDown = null;
    }
    lines.push(`${at} ${e.kind === 'mark' ? '*' : e.kind === 'freeze' ? '!' : ' '} ${e.label}${e.ms !== undefined ? ` ${e.ms} ms` : ''}${extra}`);
  }
  return lines.join('\n');
}
