import type { WordEntry } from '../types';
import { cefrScale, cefrStep, quizzesLeftLabel, skillWeight, type CefrProgress } from './cefr';
import { languageKey } from '../constants/languages';
import { levelNumber, reachedKey, type ReachedLevels } from './levelUps';
import { knownIn, type LanguageLevelRows, type LevelPoint } from './reviewLevels';
import { SKILLS, type Skill } from './skills';

/** A tenth of a CEFR level, such as A0.3, reached by a review or a single quiz (LYR-583): a small pop, once for each */
export interface StepUpRow {
  skill: Skill | 'average';
  /** The step it was at, e.g. "A0.2" */
  from: string;
  /** The steps passed, the one it's at now last */
  passed: string[];
  /** "65 to A0.4 · ≈1,040 quizzes" */
  next: string;
}

export interface StepUp {
  language: string;
  /** The skills in the app's order, then the average */
  rows: StepUpRow[];
}

/** A skill's or the average's place before and after an answer or a review */
export interface LevelMove {
  skill: Skill | 'average';
  before: LevelPoint;
  after: LevelPoint;
}

/** Kept beside the levels reached: tenths of a level from A0, so A1.2 is 12 */
export const stepKey = (language: string, skill: Skill | 'average') => `${reachedKey(language, skill)}|step`;

const at = (language: string, p: LevelPoint) => cefrStep(cefrScale(language), knownIn(p));
/** Tenths of a level from A0: 12 for A1.2 */
export const numberOf = (label: string) => levelNumber(label.split('.')[0]) * 10 + Number(label.split('.')[1] ?? 0);
export const stepNumber = (language: string, p: LevelPoint) => numberOf(at(language, p).label);
/** The level with its step, by the words it stands at; a point kept without its words has only its level */
export const stepLabel = (language: string, p: LevelPoint) => (p.known === undefined && !p.parts ? p.level : at(language, p).label);

/** The steps reached for the first time. A move to another level has the full celebration instead */
export function newSteps(language: string, moves: LevelMove[], reached: ReachedLevels): StepUp | null {
  const rows: StepUpRow[] = [];
  for (const { skill, before, after } of moves) {
    const was = stepNumber(language, before);
    const now = stepNumber(language, after);
    if (now <= was || before.level !== after.level || now <= (reached[stepKey(language, skill)] ?? 0)) continue;
    const step = at(language, after);
    const quizzes = quizzesLeftLabel(after);
    rows.push({
      skill,
      from: stepLabel(language, before),
      passed: Array.from({ length: now - was }, (_, i) => `${after.level}.${(was % 10) + i + 1}`),
      next: `${(step.goal - Math.round(knownIn(after))).toLocaleString('en-US')} to ${step.goalLabel}${quizzes ? ` · ${quizzes}` : ''}`,
    });
  }
  return rows.length ? { language, rows } : null;
}

/** The steps each move passed or fell under, added to those reached; the same object when there's nothing to add */
export function withStepsReached(reached: ReachedLevels, language: string, moves: LevelMove[]): ReachedLevels {
  let next = reached;
  for (const { skill, before, after } of moves) {
    const was = stepNumber(language, before);
    const now = stepNumber(language, after);
    const key = stepKey(language, skill);
    if (was === now || Math.max(was, now) <= (next[key] ?? 0)) continue;
    next = { ...next, [key]: Math.max(was, now) };
  }
  return next;
}

/** The steps reached without the ones an undone answer had given */
export function withoutSteps(reached: ReachedLevels, up: StepUp): ReachedLevels {
  const next = { ...reached };
  for (const r of up.rows) next[stepKey(up.language, r.skill)] = numberOf(r.from);
  return next;
}

/** A review's moves in a language, from its Level progress */
export const movesOf = (gain: LanguageLevelRows): LevelMove[] => [...gain.skills, gain.average];

/**
 * Whether an answer could take a skill or the average to its next step or level, going by where they stood. A quick
 * sum over the answered words, so that counting every saved word at once is kept for the few answers that need it.
 */
export function nearStep(stood: CefrProgress[], before: WordEntry[], after: WordEntry[]): boolean {
  const language = stood[0] && languageKey(stood[0].language);
  const gained = new Map<Skill, number>();
  before.forEach((was, i) => {
    const now = after[i];
    if (!now || languageKey(was.language) !== language) return;
    for (const s of SKILLS) gained.set(s, (gained.get(s) ?? 0) + skillWeight(now, s) - skillWeight(was, s));
  });
  const skills = stood.filter((p) => p.skill !== 'average');
  const all = skills.reduce((sum, p) => sum + (gained.get(p.skill as Skill) ?? 0), 0) / Math.max(1, skills.length);
  return stood.some((p) => {
    const more = p.skill === 'average' ? all : gained.get(p.skill) ?? 0;
    return more > 0 && !!p.step.goalLabel && Math.round(p.parts.whole + p.parts.partial + more) >= p.step.goal;
  });
}
