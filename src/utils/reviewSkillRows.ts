import { countsSkill, isUnlocked, skillPoints, skillType, SKILLS, UNLOCK_MEANING, type Skill, type SkillWord } from './skills';

export type ReviewSkillRow = {
  skill: Skill;
  /** Points out of 100, 0 when the skill is off, has no audio or is locked */
  points: number;
  /** Why there are no points to show: Off (Speaking), No audio, or the Meaning needed to unlock it */
  note: string | null;
  /** Counted for this word but waiting for enough Meaning */
  locked: boolean;
  /** The Meaning % that unlocks it, when it is locked with no points to show (LYR-206: shown as "Unlocked at [Meaning] n%" in place of the bar) */
  unlockAt: number | null;
  /** True for the skills the current quiz type trains */
  active: boolean;
};

/** The four skills of the word being reviewed, for the strip under the question */
export function reviewSkillRows(word: SkillWord, typeId?: string): ReviewSkillRow[] {
  const training = skillType(typeId)?.skills ?? [];
  return SKILLS.map((skill) => {
    const counted = countsSkill(word, skill);
    const points = counted ? skillPoints(word, skill) ?? 0 : 0;
    const locked = counted && !isUnlocked(word, skill);
    const note = !counted ? (skill === 'speaking' ? 'Off' : 'No audio') : locked && !points ? `${UNLOCK_MEANING[skill]}%` : null;
    const unlockAt = locked && !points ? UNLOCK_MEANING[skill] : null;
    return { skill, points, note, locked, unlockAt, active: training.includes(skill) };
  });
}

/** Space between the review card's items (its `gap`) */
export const REVIEW_CARD_GAP = 10;
/** Space between the skills strip and Look up / Next under it (LYR-153: was 4) */
export const SKILLS_DOCK_GAP = 12;
