import type { MasteryLevel } from '../types';
import { LEVEL_SCORE } from './skills';

/** What a level pill says: NEW for an unsaved word, the score as a percent, else what the level stands for */
export function masteryBadgeLabel(isNew: boolean, score: number | undefined, level: MasteryLevel): string {
  if (isNew) return 'NEW';
  return score !== undefined ? `${score}%` : LEVEL_SCORE[level];
}
