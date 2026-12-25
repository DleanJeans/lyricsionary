import { getLanguageNameFromCode, languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { dailyWordCounts, DEFAULT_STREAK_GOAL, goalStreak, type GoalStreak } from './languageStreaks';
import { isDue, localDay } from './wordQuiz';

/** A language's streak and today's goal in Review setup (LYR-370) */
export interface LanguageGoal extends GoalStreak {
  /** Due words already answered today: asked again, they don't bring the goal closer */
  answeredDue: number;
}

export const nameOfLanguage = (language: string) => {
  const name = getLanguageNameFromCode(language) ?? language;
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Whether the word already counts for today's goal: answered in a quiz today, as the streaks count it */
export const countsToday = (word: Pick<WordEntry, 'history'>, now: number) => {
  const today = localDay(now);
  return (word.history ?? []).some((e) => !!e.kind && localDay(e.at) === today);
};

/** Each language's streak and today's words, by the language as given; ones whose streak is hidden are left out */
export function languageGoals(words: WordEntry[], languages: string[], goals: Record<string, number>, hidden: string[], now: number): Record<string, LanguageGoal> {
  const wanted = new Map(languages.filter((l) => !hidden.includes(languageKey(l))).map((l) => [languageKey(l), l]));
  const own = words.filter((w) => w.language && wanted.has(languageKey(w.language)));
  const counts = dailyWordCounts(own);
  const answeredDue = new Map<string, number>();
  for (const w of own) {
    if (!w.history?.length || !isDue(w, now) || !countsToday(w, now)) continue;
    const key = languageKey(w.language);
    answeredDue.set(key, (answeredDue.get(key) ?? 0) + 1);
  }
  const out: Record<string, LanguageGoal> = {};
  for (const [key, language] of wanted) {
    out[language] = { ...goalStreak(counts.get(key), goals[key] ?? DEFAULT_STREAK_GOAL, now), answeredDue: answeredDue.get(key) ?? 0 };
  }
  return out;
}

export interface GoalRound {
  /** How many words to ask in each language */
  words: Record<string, number>;
  total: number;
  /** Enough words are due to meet every goal it covers */
  reaches: boolean;
}

/**
 * The round that finishes today's goals: the words left in the ticked languages, or with none ticked in
 * every language with a streak running. Null when nothing is left to do or no word is due for it.
 */
export function goalRound(languages: string[], picked: string[], goals: Record<string, LanguageGoal>, due: Record<string, number>): GoalRound | null {
  const words: Record<string, number> = {};
  let total = 0;
  let reaches = true;
  for (const language of picked.length ? picked : languages) {
    const goal = goals[language];
    if (!goal || goal.met || (!picked.length && goal.days === 0)) continue;
    const left = goal.goal - goal.today;
    const count = Math.min(left, Math.max(0, (due[language] ?? 0) - goal.answeredDue));
    if (count < left) reaches = false;
    if (!count) continue;
    words[language] = count;
    total += count;
  }
  return total ? { words, total, reaches } : null;
}

/** The goal button's two lines, e.g. "Finish today's goals" over "8 Italian + 6 French"; `short` beside Start review */
export function goalRoundText(round: GoalRound, short = false): { title: string; detail: string } {
  const parts = Object.entries(round.words);
  const goal = `${short ? '' : "today's "}goal${parts.length > 1 ? 's' : ''}`;
  const title = `${round.reaches ? 'Finish' : 'Toward'} ${goal}`;
  if (parts.length === 1) return { title, detail: `${parts[0][1]} more in ${nameOfLanguage(parts[0][0])}` };
  if (parts.length === 2) return { title, detail: parts.map(([l, n]) => `${n} ${nameOfLanguage(l)}`).join(' + ') };
  return { title, detail: `${round.total} words in ${parts.length} languages` };
}

/** A streak goal met during a review, kept with its log */
export interface GoalMet {
  language: string;
  days: number;
  today: number;
  goal: number;
}

/** The languages whose goal the review met: not yet met in the words as they were when it started */
export function goalsMetBy(before: WordEntry[], after: WordEntry[], languages: string[], goals: Record<string, number>, hidden: string[], now: number): GoalMet[] {
  const was = languageGoals(before, languages, goals, hidden, now);
  const is = languageGoals(after, languages, goals, hidden, now);
  return Object.entries(is)
    .filter(([l, g]) => g.met && !was[l]?.met)
    .map(([language, { days, today, goal }]) => ({ language, days, today, goal }));
}
