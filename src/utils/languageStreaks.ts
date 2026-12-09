import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { dayStreak, isActive, type ActivityLog } from './activity';
import { localDay } from './wordQuiz';

export interface LanguageStreak {
  /** The language's key (lowercase name, e.g. "german") */
  language: string;
  /** Days in a row with a quiz answer or a saved word in this language */
  days: number;
  /** Something was done in it today, so the streak is safe until tomorrow */
  today: boolean;
}

/**
 * Each language's day streak, from its words' history: a day counts when a word in that language was
 * answered in a quiz or saved. Like the overall streak, one that reached yesterday is still alive today.
 * Longest first; languages with no streak are left out unless `keepEmpty`.
 */
export function languageStreaks(words: WordEntry[], now: number, keepEmpty = false): LanguageStreak[] {
  const logs = new Map<string, ActivityLog>();
  for (const word of words) {
    if (!word.history?.length || !word.language) continue;
    const key = languageKey(word.language);
    let log = logs.get(key);
    if (!log) logs.set(key, (log = {}));
    for (const event of word.history) {
      if (!event.kind && !event.saved) continue;
      const day = localDay(event.at);
      const activity = log[day] ?? (log[day] = {});
      if (event.kind) activity.answers = (activity.answers ?? 0) + 1;
      else activity.saved = (activity.saved ?? 0) + 1;
    }
  }
  const today = localDay(now);
  const streaks: LanguageStreak[] = [];
  for (const [language, log] of logs) {
    const days = dayStreak(log, now);
    if (days || keepEmpty) streaks.push({ language, days, today: isActive(log[today]) });
  }
  return streaks.sort((a, b) => b.days - a.days || a.language.localeCompare(b.language));
}

/** Saved list of languages whose streak is hidden */
export const isHiddenStreaks = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');
