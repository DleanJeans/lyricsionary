import { isSameLanguage, NO_LANGUAGE } from '../constants/languages';
import { localDay } from './wordQuiz';

/** Milliseconds in the app by local day, e.g. "2026-11-18" */
export type UsageLog = Record<string, number>;

const KEEP_DAYS = 30;

const nextMidnight = (time: number) => {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
};

/** The log with the time from `start` to `end` added, split at each local midnight, keeping the last 30 days */
export function addUsage(log: UsageLog, start: number, end: number): UsageLog {
  const next: UsageLog = { ...log };
  let from = start;
  while (from < end) {
    const to = Math.min(end, nextMidnight(from));
    const day = localDay(from);
    next[day] = (next[day] ?? 0) + (to - from);
    from = to;
  }
  const oldest = new Date(end);
  oldest.setDate(oldest.getDate() - KEEP_DAYS);
  const cutoff = localDay(oldest.getTime());
  for (const day of Object.keys(next)) if (day <= cutoff) delete next[day];
  return next;
}

/** Time in the app today and over the last 7 days including today */
export function usageTotals(log: UsageLog, now: number): { today: number; week: number } {
  const date = new Date(now);
  let week = 0;
  for (let i = 0; i < 7; i++) {
    week += log[localDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() - i, 12).getTime())] ?? 0;
  }
  return { today: log[localDay(now)] ?? 0, week };
}

/** "1h 23m", "45m", or "<1m" */
export function formatUsage(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return ms > 0 ? '<1m' : '0m';
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

/** Milliseconds actively spent per language by local day */
export type LanguageUsageLog = Record<string, Record<string, number>>;

/** The log with `ms` added to a language on a day, keeping the last 30 days */
export function addLanguageUsage(log: LanguageUsageLog, language: string, ms: number, now: number): LanguageUsageLog {
  const day = localDay(now);
  const next: LanguageUsageLog = { ...log, [day]: { ...log[day], [language]: (log[day]?.[language] ?? 0) + ms } };
  const oldest = new Date(now);
  oldest.setDate(oldest.getDate() - KEEP_DAYS);
  const cutoff = localDay(oldest.getTime());
  for (const d of Object.keys(next)) if (d <= cutoff) delete next[d];
  return next;
}

export type LanguageTotals = { language: string; today: number; week: number };

/** Each language's time today and over the last 7 days, the most time first. Time with no language (LYR-170) gets no row; the Total still counts it */
export function languageTotals(log: LanguageUsageLog, now: number): LanguageTotals[] {
  const date = new Date(now);
  const totals = new Map<string, LanguageTotals>();
  const today = localDay(now);
  for (let i = 0; i < 7; i++) {
    const day = localDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() - i, 12).getTime());
    for (const [language, ms] of Object.entries(log[day] ?? {})) {
      if (language.toLowerCase() === NO_LANGUAGE) continue;
      const entry = totals.get(language) ?? { language, today: 0, week: 0 };
      entry.week += ms;
      if (day === today) entry.today += ms;
      totals.set(language, entry);
    }
  }
  return [...totals.values()].sort((a, b) => b.week - a.week);
}

/** What a language's time was spent on, shown under its row (LYR-221) */
/** The rows of the Time table: the five languages with the most time, and every one being learned, without time too (LYR-610) */
export function usageRows<T extends LanguageTotals>(totals: T[], learning: readonly string[], none: (language: string) => T): T[] {
  const picked = (l: T) => learning.some((name) => isSameLanguage(name, l.language));
  const missing = learning.filter((name) => !totals.some((l) => isSameLanguage(name, l.language)));
  return [...totals.filter((l, i) => i < 5 || picked(l)), ...missing.map(none)];
}

export type StudyKind = 'books' | 'lyrics';

/**
 * How long after the last tap, scroll, typing or speaking time still counts (LYR-428). A page of a book
 * is read for longer than a song's line is, and everywhere else, quizzes too, the next tap comes soon
 */
export const idleAfter = (kind: StudyKind | null) => (kind === 'books' ? 30_000 : kind === 'lyrics' ? 15_000 : 10_000);

/** The most one count takes, so a phone that slept with the app open doesn't count its sleep */
const MOST_COUNTED_MS = 10_000;

/** How much of the time from `from` to `to` counts: up to idleAfter past the last touch, or all of it while a book is read aloud */
export function countedTime(from: number, to: number, lastTouch: number, kind: StudyKind | null, readingAloud: boolean): number {
  const end = readingAloud ? to : Math.min(to, lastTouch + idleAfter(kind));
  return Math.max(0, Math.min(end - from, MOST_COUNTED_MS));
}

/** Whether nothing was touched for so long that time stopped counting */
export const isIdle = (now: number, lastTouch: number, kind: StudyKind | null, readingAloud: boolean) => !readingAloud && now - lastTouch > idleAfter(kind);

/** A language's time by what it was spent on. Time saved before LYR-221, or spent elsewhere, is in neither */
export type KindUsageLog = Partial<Record<StudyKind, LanguageUsageLog>>;

/** What the screen shown counts as: the reader is books, Learn with a song's lyrics up is lyrics, and Word Details keeps what it was opened from */
export function studyKindOf(route: string | undefined, lyricsShown: boolean, last: StudyKind | null): StudyKind | null {
  if (route === 'Read') return 'books';
  if (route === 'Learn') return lyricsShown ? 'lyrics' : null;
  return route === 'WordLookup' ? last : null;
}

/** What one device counted: in all, by language, and by what it was spent on */
export type DeviceUsage = { all?: UsageLog; languages?: LanguageUsageLog; kinds?: KindUsageLog };

/** Usage by the device that counted it, and `before`: what was counted before devices were told apart (LYR-556) */
export type UsageSources = Record<string, DeviceUsage>;

function addInto(into: Record<string, any>, from: Record<string, any>) {
  for (const [key, value] of Object.entries(from)) {
    if (typeof value === 'number') into[key] = (typeof into[key] === 'number' ? into[key] : 0) + value;
    else if (value && typeof value === 'object') addInto((into[key] ??= {}), value);
  }
}

/** Every device's time added up */
export function sumUsage(sources: UsageSources): Required<DeviceUsage> {
  const total: Required<DeviceUsage> = { all: {}, languages: {}, kinds: {} };
  for (const source of Object.values(sources)) addInto(total, source);
  return total;
}

/** The sources as text, without days older than the logs keep, in one key order so devices don't sync it back and forth */
export function usageSourcesText(sources: UsageSources, now: number): string {
  const oldest = new Date(now);
  oldest.setDate(oldest.getDate() - KEEP_DAYS);
  const cutoff = localDay(oldest.getTime());
  return JSON.stringify(sources, (key, value) => {
    if (/^\d{4}-\d\d-\d\d$/.test(key) && key <= cutoff) return undefined;
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, value[k]]));
  });
}
