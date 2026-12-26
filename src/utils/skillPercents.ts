import type { ReviewSkillRow } from './reviewSkillRows';
import { SKILL_NAMES } from './skills';

/** What hovering a skill's % in the Words list says (LYR-437) */
export function skillPercentTip(row: ReviewSkillRow): string {
  const name = SKILL_NAMES[row.skill];
  if (row.unlockAt !== null) return `${name}: unlocks at Meaning ${row.unlockAt}%`;
  if (row.note === 'Off') return `${name}: off`;
  if (row.note === 'No audio') return `${name}: no recording`;
  return `${name}: ${row.points}%`;
}
