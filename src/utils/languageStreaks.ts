import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { localDay, streakDay, streakNoon } from './wordQuiz';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Words a day to aim for in a language, picked in the Streaks popup */
export const STREAK_GOALS = [5, 10, 20, 30, 50];
export const DEFAULT_STREAK_GOAL = 10;

/** Where the goals by language key, and the languages whose streak is hidden, are saved */
export const STREAK_GOALS_KEY = '@lyricsionary_streak_goals';
export const HIDDEN_STREAKS_KEY = '@lyricsionary_hidden_streaks';

/** Different words answered in a quiz each streak day (from 4 AM) ("2026-12-09"), by language key ("german") */
export type WordsByDay = Map<string, number>;

export function dailyWordCounts(words: WordEntry[]): Map<string, WordsByDay> {
  const sets = new Map<string, Map<string, Set<string>>>();
  for (const word of words) {
    if (!word.history?.length || !word.language) continue;
    const key = languageKey(word.language);
    for (const event of word.history) {
      if (!event.kind) continue;
      let days = sets.get(key);
      if (!days) sets.set(key, (days = new Map()));
      const day = streakDay(event.at);
      let ids = days.get(day);
      if (!ids) days.set(day, (ids = new Set()));
      ids.add(word.id);
    }
  }
  const counts = new Map<string, WordsByDay>();
  for (const [language, days] of sets) counts.set(language, new Map([...days].map(([d, ids]) => [d, ids.size])));
  return counts;
}

/** The languages with a streak to list: those answered in, and those being learned from their first day (LYR-610) */
export const streakLanguages = (counts: Map<string, WordsByDay>, learning: readonly string[]): string[] => [...new Set([...counts.keys(), ...learning.map(languageKey)])];

/** Noon of the day `back` days before `now`'s, so steps stay on their day across daylight saving changes */
const dayAt = (now: number, back: number) => localDay(streakNoon(now) - back * DAY_MS);

export interface GoalStreak {
  /** Days in a row with the goal met; one that reached yesterday is still alive today */
  days: number;
  /** Different words answered today */
  today: number;
  goal: number;
  met: boolean;
  /** Whether the goal was met on each of the 6 days before today, oldest first */
  past: boolean[];
  /** Some words were answered in the last 7 days, today included */
  recent: boolean;
}

export function goalStreak(counts: WordsByDay | undefined, goal: number, now: number): GoalStreak {
  const metOn = (day: string) => (counts?.get(day) ?? 0) >= goal;
  const today = counts?.get(dayAt(now, 0)) ?? 0;
  const met = today >= goal;
  let days = 0;
  for (let back = met ? 0 : 1; metOn(dayAt(now, back)); back++) days++;
  const past = [6, 5, 4, 3, 2, 1].map((back) => metOn(dayAt(now, back)));
  const recent = [0, 1, 2, 3, 4, 5, 6].some((back) => (counts?.get(dayAt(now, back)) ?? 0) > 0);
  return { days, today, goal, met, past, recent };
}

/** The longest run of days in a row with the goal met */
export function longestStreak(counts: WordsByDay | undefined, goal: number): number {
  const days = [...(counts ?? [])].filter(([, n]) => n >= goal).map(([d]) => d).sort();
  let best = 0;
  let run = 0;
  let previous = '';
  for (const day of days) {
    const [y, m, d] = day.split('-').map(Number);
    run = previous && localDay(new Date(y, m - 1, d - 1, 12).getTime()) === previous ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

export interface CalendarDay {
  day: string;
  date: number;
  words: number;
  met: boolean;
  /** The day before / after is also met, so the run's band reaches across */
  joinsBefore: boolean;
  joinsAfter: boolean;
  today: boolean;
  future: boolean;
}

/** A month as weeks of 7 (Monday first), with blank cells before the 1st and after the last day */
export function monthGrid(counts: WordsByDay | undefined, goal: number, year: number, month: number, now: number): (CalendarDay | null)[][] {
  const metOn = (y: number, m: number, d: number) => (counts?.get(localDay(new Date(y, m, d, 12).getTime())) ?? 0) >= goal;
  const todayKey = streakDay(now);
  const length = new Date(year, month + 1, 0).getDate();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells: (CalendarDay | null)[] = Array(lead).fill(null);
  for (let date = 1; date <= length; date++) {
    const day = localDay(new Date(year, month, date, 12).getTime());
    const words = counts?.get(day) ?? 0;
    const met = words >= goal;
    cells.push({
      day,
      date,
      words,
      met,
      joinsBefore: met && metOn(year, month, date - 1),
      joinsAfter: met && metOn(year, month, date + 1),
      today: day === todayKey,
      future: day > todayKey,
    });
  }
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Saved list of languages whose streak is hidden */
export const isHiddenStreaks = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');

/** Saved goals by language key */
export const isStreakGoals = (value: unknown): value is Record<string, number> =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every((v) => typeof v === 'number');

export const nextStreakGoal = (goal: number, step: 1 | -1) => {
  const i = STREAK_GOALS.indexOf(goal);
  return STREAK_GOALS[Math.max(0, Math.min(STREAK_GOALS.length - 1, (i < 0 ? 1 : i) + step))];
};
