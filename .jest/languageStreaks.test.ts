import { dailyWordCounts, goalStreak, isHiddenStreaks, isStreakGoals, longestStreak, monthGrid, nextStreakGoal, streakLanguages } from '../src/utils/languageStreaks';
import type { WordEntry } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 11, 9, 20).getTime(); // Wednesday
let n = 0;
const word = (language: string, ...daysAgo: number[]) =>
  ({ id: `w${n++}`, word: 'x', language, history: daysAgo.map((d) => ({ at: now - d * DAY, kind: 'meaning', correct: true })) }) as unknown as WordEntry;
/** `count` words in the language, each answered on all those days */
const many = (count: number, language: string, ...daysAgo: number[]) => Array.from({ length: count }, () => word(language, ...daysAgo));

describe('languageStreaks', () => {
  it('counts different words a day per language, a word answered twice once', () => {
    const counts = dailyWordCounts([word('fr', 0, 0, 1), word('French', 0), word('de', 0)]);
    expect(counts.get('french')?.get('2026-12-09')).toBe(2);
    expect(counts.get('french')?.get('2026-12-08')).toBe(1);
    expect(counts.get('german')?.get('2026-12-09')).toBe(1);
  });

  it('lists the languages being learned before their first answer, once each (LYR-610)', () => {
    expect(streakLanguages(dailyWordCounts([word('fr', 0)]), ['French', 'Russian'])).toEqual(['french', 'russian']);
  });

  it('starts a new day at 4 AM', () => {
    const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
    const answered = (time: number) => ({ id: `t${time}`, word: 'x', language: 'de', history: [{ at: time, kind: 'meaning', correct: true }] }) as unknown as WordEntry;
    const counts = dailyWordCounts([answered(at(9, 3, 59)), answered(at(9, 4))]).get('german');
    expect([...(counts ?? [])]).toEqual([['2026-12-08', 1], ['2026-12-09', 1]]);
    expect(goalStreak(counts, 1, at(10, 3))).toMatchObject({ days: 2, today: 1, met: true });
    expect(goalStreak(counts, 1, at(10, 4))).toMatchObject({ days: 2, today: 0, met: false });
    expect(monthGrid(counts, 1, 2026, 11, at(10, 3))[1][2]).toMatchObject({ date: 9, today: true });
  });

  it('ignores saves and levels picked by hand', () => {
    const w = { id: 's', word: 'y', language: 'es', history: [{ at: now, saved: true }, { at: now, level: 'Known' }] } as unknown as WordEntry;
    expect(dailyWordCounts([w]).size).toBe(0);
  });

  it('counts only days with the goal met, still alive before today is done', () => {
    const counts = dailyWordCounts([...many(3, 'de', 1, 2, 3, 5), ...many(1, 'de', 0, 4)]).get('german');
    expect(goalStreak(counts, 3, now)).toEqual({ days: 3, today: 1, goal: 3, met: false, past: [false, true, false, true, true, true], recent: true });
    expect(goalStreak(counts, 1, now)).toMatchObject({ days: 6, met: true });
    expect(goalStreak(counts, 3, now + 2 * DAY).days).toBe(0);
    expect(goalStreak(undefined, 10, now)).toMatchObject({ days: 0, today: 0, met: false, recent: false });
    expect(goalStreak(counts, 3, now + 8 * DAY).recent).toBe(false);
  });

  it('finds the longest run, across months', () => {
    const counts = dailyWordCounts([word('de', 0, 1, 9, 10, 11, 12)]).get('german');
    expect(longestStreak(counts, 1)).toBe(4);
    expect(longestStreak(counts, 2)).toBe(0);
  });

  it('lays a month out Monday first with runs joined', () => {
    const counts = dailyWordCounts([word('de', 0, 1, 8)]).get('german');
    const weeks = monthGrid(counts, 1, 2026, 11, now);
    expect(weeks[0][0]).toBeNull(); // December 2026 starts on a Tuesday
    expect(weeks[0][1]).toMatchObject({ date: 1, met: true, joinsBefore: false, joinsAfter: false });
    const eighth = weeks[1][1]!;
    const ninth = weeks[1][2]!;
    expect(eighth).toMatchObject({ date: 8, met: true, joinsAfter: true });
    expect(ninth).toMatchObject({ date: 9, today: true, joinsBefore: true });
    expect(weeks[1][3]).toMatchObject({ date: 10, future: true, met: false });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('steps goals and checks saved settings', () => {
    expect(nextStreakGoal(10, 1)).toBe(20);
    expect(nextStreakGoal(5, -1)).toBe(5);
    expect(nextStreakGoal(50, 1)).toBe(50);
    expect(isHiddenStreaks(['german'])).toBe(true);
    expect(isHiddenStreaks('german')).toBe(false);
    expect(isStreakGoals({ german: 10 })).toBe(true);
    expect(isStreakGoals([10])).toBe(false);
  });
});
