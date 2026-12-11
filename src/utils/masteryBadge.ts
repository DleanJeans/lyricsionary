import type { MasteryLevel } from '../types';

/** What a level pill says: NEW for an unsaved word, the score as a percent, else the level's name */
export function masteryBadgeLabel(isNew: boolean, score: number | undefined, level: MasteryLevel): string {
  if (isNew) return 'NEW';
  return score !== undefined ? `${score}%` : level.toUpperCase();
}
