import { DAILY_GOALS } from '../utils/activity';
import { usePersistedState } from './usePersistedState';

const isDailyGoal = (value: unknown): value is number => typeof value === 'number' && DAILY_GOALS.includes(value);

/** Quiz answers a day to aim for (0 is none), shared so the sidebar's goal and the Review button agree */
export function useDailyGoal(): [number, (goal: number) => void] {
  return usePersistedState('@lyricsionary_daily_goal', 0, isDailyGoal);
}
