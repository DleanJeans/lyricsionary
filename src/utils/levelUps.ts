import { getFlagForLanguage, getLanguageNameFromCode, languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { cefrScale, cefrSkills, cefrStep, CEFR_LEVELS, skillWeight, type CefrLevel, type CefrProgress } from './cefr';
import type { KnownLists } from './knownList';
import { knownIn, type LanguageLevelRows, type LevelPoint } from './reviewLevels';
import { SKILL_NAMES, SKILLS, type Skill } from './skills';

/** A new CEFR level, reached by a review or a single quiz (LYR-580): what to celebrate, once for each level */
export interface LevelUpRow {
  skill: Skill | 'average';
  /** The level it was at, or A0 */
  from: string;
  level: CefrLevel;
  /** Words before and now, as the level counts them */
  had: number;
  words: number;
}

export interface LevelUp {
  language: string;
  /** What got there, the skills in the app's order and then the average */
  rows: LevelUpRow[];
}

/** The highest level reached by each language and skill, as a number from 1 (A1) to 6: a level that slips and comes back isn't new */
export type ReachedLevels = Record<string, number>;
export const isReachedLevels = (v: unknown): v is ReachedLevels =>
  !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((n) => typeof n === 'number');

/** 0 for A0, 1 for A1, up to 6 for C2 */
export const levelNumber = (level: string) => CEFR_LEVELS.indexOf(level as CefrLevel) + 1;
export const reachedKey = (language: string, skill: Skill | 'average') => `${languageKey(language)}|${skill}`;

interface Step {
  skill: Skill | 'average';
  before: LevelPoint;
  after: LevelPoint;
}

function newLevels(language: string, steps: Step[], reached: ReachedLevels): LevelUp | null {
  const rows: LevelUpRow[] = [];
  for (const { skill, before, after } of steps) {
    const to = levelNumber(after.level);
    if (to <= levelNumber(before.level) || to <= (reached[reachedKey(language, skill)] ?? 0)) continue;
    rows.push({ skill, from: before.level, level: after.level as CefrLevel, had: Math.round(knownIn(before)), words: Math.round(knownIn(after)) });
  }
  return rows.length ? { language, rows } : null;
}

/** The levels each step passed or fell under, added to those reached; the same object when there's nothing to add */
function withSteps(reached: ReachedLevels, language: string, steps: Step[]): ReachedLevels {
  let next = reached;
  for (const { skill, before, after } of steps) {
    const key = reachedKey(language, skill);
    // A level that's left was reached before it was ever written down
    const highest = Math.max(levelNumber(before.level), levelNumber(after.level));
    if (levelNumber(before.level) === levelNumber(after.level) || highest <= (next[key] ?? 0)) continue;
    next = { ...next, [key]: highest };
  }
  return next;
}

/** Words that count more or less toward a level in some skill than they did */
const movedLevels = (was: WordEntry, now: WordEntry) => was !== now && SKILLS.some((s) => skillWeight(was, s) !== skillWeight(now, s));

/** What single answers reached: `before` and `after` are all the saved words, and `skip` leaves a language out */
export function findLevelUps(
  before: WordEntry[],
  after: WordEntry[],
  reached: ReachedLevels,
  { lists, skip }: { lists?: KnownLists; skip?: (language: string) => boolean } = {}
): { ups: LevelUp[]; reached: ReachedLevels; /** Where each language that moved stood and stands, every skill and the average */ moves: { language: string; steps: { skill: Skill | 'average'; before: CefrProgress; after: CefrProgress }[] }[] } {
  const languages = new Map<string, string>();
  after.forEach((w, i) => {
    if (movedLevels(before[i], w) && !languages.has(languageKey(w.language)) && !skip?.(w.language)) languages.set(languageKey(w.language), w.language);
  });
  const ups: LevelUp[] = [];
  const moves: ReturnType<typeof findLevelUps>['moves'] = [];
  let next = reached;
  for (const language of languages.values()) {
    const was = cefrSkills(before, language, lists);
    const now = cefrSkills(after, language, lists);
    const steps = [...now.skills, now.average].map((p, i) => ({ skill: p.skill, before: [...was.skills, was.average][i], after: p }));
    moves.push({ language, steps });
    const up = newLevels(language, steps, next);
    if (up) ups.push(up);
    next = withSteps(next, language, steps);
  }
  return { ups, reached: next, moves };
}

const stepsOf = (gain: LanguageLevelRows): Step[] => [...gain.skills, gain.average];

/** What a review reached, from its Level progress */
export function reviewLevelUps(gains: LanguageLevelRows[], reached: ReachedLevels, skip?: (language: string) => boolean): LevelUp[] {
  return gains.flatMap((g) => (skip?.(g.language) ? [] : (newLevels(g.language, stepsOf(g), reached) ?? [])));
}

/** The levels reached with a review's added, those it fell under too */
export const withReview = (reached: ReachedLevels, gains: LanguageLevelRows[]): ReachedLevels =>
  gains.reduce((all, g) => withSteps(all, g.language, stepsOf(g)), reached);

/** The levels reached without the ones an undone answer had given */
export function withoutUp(reached: ReachedLevels, up: LevelUp): ReachedLevels {
  const next = { ...reached };
  for (const r of up.rows) {
    const from = levelNumber(r.from);
    if (from) next[reachedKey(up.language, r.skill)] = from;
    else delete next[reachedKey(up.language, r.skill)];
  }
  return next;
}

/** The average's level is the language's own, so it gets the whole screen; a skill's is celebrated in place */
export const averageRow = (up: LevelUp) => up.rows.find((r) => r.skill === 'average');

const count = (n: number) => n.toLocaleString('en-US');
const and = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);

export interface LevelUpText {
  /** "🇫🇷 French" */
  language: string;
  /** "Listening reached A1", or "French is now A1" for the average */
  title: string;
  /** What's under it, e.g. "🇫🇷 French · 500 words · 700 to A2" */
  detail: string;
  /** The skills, before the level is there: "🇫🇷 French · Listening" */
  opening: string;
}

export function levelUpText(up: LevelUp): LevelUpText {
  const name = getLanguageNameFromCode(up.language) ?? up.language;
  const language = `${getFlagForLanguage(up.language)} ${name}`;
  const average = averageRow(up);
  const skills = up.rows.filter((r) => r.skill !== 'average');
  const lead = leadRow(up);
  const label = (rows: LevelUpRow[]) => and(rows.map((r) => SKILL_NAMES[r.skill as Skill]));
  const alike = skills.filter((r) => r.level === lead.level);
  // Skills that got to another level on the same answer
  const others = skills.filter((r) => r.level !== lead.level).map((r) => `${label([r])} reached ${r.level}`);
  const { goal, goalLabel } = cefrStep(cefrScale(up.language), lead.words);
  const next = goalLabel ? `${count(goal - lead.words)} to ${goalLabel}` : 'Top level';
  return {
    language,
    title: average ? `${name} is now ${lead.level}` : `${label(alike)} reached ${lead.level}`,
    detail: average
      ? `${count(lead.words)} words, the average of your skills`
      : [language, ...others, ...(others.length || alike.length > 1 ? [] : [`${count(lead.words)} words`, next])].join(' · '),
    opening: `${language} · ${average ? 'Average' : label(alike)}`,
  };
}

/** The row the badge shows: the average, or the skill that got highest */
export const leadRow = (up: LevelUp): LevelUpRow =>
  averageRow(up) ?? up.rows.reduce((best, r) => (levelNumber(r.level) > levelNumber(best.level) ? r : best));
