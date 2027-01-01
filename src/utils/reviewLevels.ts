import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { cefrProgress, cefrSkills, CEFR_LEVELS, type CefrProgress } from './cefr';
import type { KnownLists } from './knownList';
import { isSpeakingOn, skillPoints, SKILLS, skillType, type Skill } from './skills';

/** One skill's level before and after a review, and the points the review gave it in that language */
export interface SkillLevelGain {
  skill: Skill | 'average';
  before: CefrProgress;
  after: CefrProgress;
  /** The points the language's words gained in this skill, less any lost; 0 for the average */
  points: number;
  /** The same in words: a word is 100 points in one skill */
  words: number;
}

/** A language of the review: a row for each skill it quizzed, then the average of all its skills */
export interface LanguageLevelGain {
  language: string;
  /** Every quizzed skill's points added up */
  points: number;
  /** The same in words: a word is 100 points in each of the language's skills (400 with all four) */
  words: number;
  skills: SkillLevelGain[];
  average: SkillLevelGain;
}

/** Points in one skill that make a word: a word counts whole in a skill's level at 100 */
export const WORD_POINTS = 100;

/** Words gained, rounded to hundredths, e.g. +2.5 or +0.06 */
export const signedWords = (words: number) => {
  const n = Math.round(words * 100) / 100;
  return `${n < 0 ? '\u2212' : '+'}${Math.abs(n)}`;
};

/** Where a level bar stands: the level reached and how far toward the next one (0 to 1) */
export type LevelPoint = Pick<CefrProgress, 'level' | 'fraction'> & {
  /** Whole and part words, right after a review */
  parts?: CefrProgress['parts'];
  /** Those added up, as a past review keeps them (LYR-432); older ones don't have it */
  known?: number;
  /** Quizzes to the next step, right after a review */
  quizzesLeft?: number | null;
};

/** The words a level bar or graph stands at, unrounded */
export const knownIn = (p: LevelPoint): number => p.known ?? (p.parts ? p.parts.whole + p.parts.partial : 0);
/** The words the review moved a skill's level by: each point is a hundredth of a word */
export const knownGained = (r: Pick<LevelGainRow, 'before' | 'after'>): number => knownIn(r.after) - knownIn(r.before);
/** Whether every row kept its words, so it can be drawn as graphs */
export const hasKnown = (gains: LanguageLevelRows[]): boolean =>
  gains.every((g) => [...g.skills, g.average].every((r) => [r.before, r.after].every((p) => p.known !== undefined || !!p.parts)));

/** A Level progress row as Review done draws it, and as a past review keeps it (LYR-122) */
export interface LevelGainRow {
  skill: Skill | 'average';
  before: LevelPoint;
  after: LevelPoint;
  points: number;
  words: number;
}

/** A language's Level progress rows, as Review done draws them and a past review keeps them */
export interface LanguageLevelRows {
  language: string;
  points: number;
  words: number;
  skills: LevelGainRow[];
  average: LevelGainRow;
}

/** How many levels up (or down, below 0) the review moved a row; A0 counts as -1 */
export const levelsMoved = (g: Pick<LevelGainRow, 'before' | 'after'>) =>
  CEFR_LEVELS.indexOf(g.after.level as never) - CEFR_LEVELS.indexOf(g.before.level as never);

/**
 * The CEFR level rows for the Review done screen: for each language of the review, the skills its
 * quizzes counted toward (and any other skill whose points moved), from the words as they were when the
 * review started to the words now, plus the average of the language's skills.
 */
export function reviewLevelGains(
  before: WordEntry[],
  after: WordEntry[],
  /** Each quiz asked: the word's language and the quiz type's id */
  quizzed: { language: string; typeId?: string }[],
  lists?: KnownLists
): LanguageLevelGain[] {
  const languages = new Map<string, { name: string; skills: Set<Skill> }>();
  const add = (language: string, skill?: Skill) => {
    const key = languageKey(language);
    if (!languages.has(key)) languages.set(key, { name: language, skills: new Set() });
    if (skill) languages.get(key)!.skills.add(skill);
  };
  for (const q of quizzed) {
    add(q.language);
    for (const s of skillType(q.typeId)?.skills ?? []) add(q.language, s);
  }
  // Points per language and skill: each word's change, as a line quiz moves every saved word in its line
  const was = new Map(before.map((w) => [w.id, w]));
  const points = new Map<string, number>();
  for (const w of after) {
    const old = was.get(w.id);
    if (!old || old === w || !languages.has(languageKey(w.language))) continue;
    for (const skill of SKILLS) {
      const change = (skillPoints(w, skill) ?? 0) - (skillPoints(old, skill) ?? 0);
      if (!change) continue;
      const k = `${languageKey(w.language)}|${skill}`;
      points.set(k, (points.get(k) ?? 0) + change);
      add(w.language, skill);
    }
  }
  return [...languages.entries()].map(([key, { name, skills }]) => {
    const rows = SKILLS.filter((s) => skills.has(s) && (s !== 'speaking' || isSpeakingOn(name))).map((skill) => ({
      skill,
      before: cefrProgress(before, name, skill, lists),
      after: cefrProgress(after, name, skill, lists),
      points: points.get(`${key}|${skill}`) ?? 0,
      words: (points.get(`${key}|${skill}`) ?? 0) / WORD_POINTS,
    }));
    const total = rows.reduce((sum, r) => sum + r.points, 0);
    // A word is known in the language when it is known in every skill, as the Average bar counts it
    const skillCount = SKILLS.filter((s) => s !== 'speaking' || isSpeakingOn(name)).length;
    return {
      language: name,
      points: total,
      words: total / (WORD_POINTS * skillCount),
      skills: rows,
      average: { skill: 'average' as const, before: cefrSkills(before, name, lists).average, after: cefrSkills(after, name, lists).average, points: 0, words: 0 },
    };
  });
}

const point = (p: LevelPoint): LevelPoint => ({
  level: p.level,
  fraction: Math.round(p.fraction * 1000) / 1000,
  ...(p.known !== undefined || p.parts ? { known: Math.round(knownIn(p) * 1000) / 1000 } : {}),
});
const row = (r: LevelGainRow): LevelGainRow => ({ skill: r.skill, before: point(r.before), after: point(r.after), points: r.points, words: r.words });

/** Level progress rows with only what the bars need, small enough to keep with each past review */
export function compactLevelGains(gains: LanguageLevelRows[]): LanguageLevelRows[] {
  return gains.map((g) => ({ language: g.language, points: g.points, words: g.words, skills: g.skills.map(row), average: row(g.average) }));
}

/**
 * Words gained per language and skill from a past review's answers alone, for reviews saved before
 * their levels were kept: each answer's points go to its quiz type's skills, shared evenly. The rows
 * have no levels (A0, empty bar), so they're drawn as words gained only.
 */
export function levelGainsFromPoints(items: { language: string; type?: string; points?: number }[]): LanguageLevelRows[] {
  const none: LevelPoint = { level: 'A0' as LevelPoint['level'], fraction: 0 };
  const languages = new Map<string, { name: string; points: Map<Skill, number> }>();
  for (const i of items) {
    const skills = skillType(i.type)?.skills ?? [];
    if (i.points === undefined || !skills.length) continue;
    const key = languageKey(i.language);
    if (!languages.has(key)) languages.set(key, { name: i.language, points: new Map() });
    const lang = languages.get(key)!;
    for (const s of skills) lang.points.set(s, (lang.points.get(s) ?? 0) + i.points / skills.length);
  }
  return [...languages.values()].map(({ name, points }) => {
    const rows = SKILLS.filter((s) => points.has(s)).map((skill) => {
      const p = Math.round(points.get(skill)!);
      return { skill, before: none, after: none, points: p, words: p / WORD_POINTS };
    });
    const total = rows.reduce((sum, r) => sum + r.points, 0);
    const skillCount = SKILLS.filter((s) => s !== 'speaking' || isSpeakingOn(name)).length;
    return { language: name, points: total, words: total / (WORD_POINTS * skillCount), skills: rows, average: { skill: 'average' as const, before: none, after: none, points: 0, words: 0 } };
  });
}

/**
 * A row's bar at time t (0 to 1) of its animation, as fractions of the bar: the level's own fill
 * (`base`) and the moving part after it (`seg`, green when gained, red when lost). Going up a level,
 * the first half fills to the end and the second starts the new level from empty.
 */
export function gainBarAt(before: number, after: number, moved: number, t: number): { base: number; seg: number; newLevel: boolean } {
  'worklet';
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  if (moved > 0) {
    if (t < 0.5) return { base: clamp(before), seg: clamp((1 - before) * (t / 0.5)), newLevel: false };
    return { base: 0, seg: clamp(after * ((t - 0.5) / 0.5)), newLevel: true };
  }
  if (moved < 0) return { base: clamp(after), seg: 0, newLevel: true };
  if (after >= before) return { base: clamp(before), seg: clamp((after - before) * t), newLevel: false };
  // Lost ground within the level: the lost part shrinks away
  return { base: clamp(after), seg: clamp((before - after) * (1 - t)), newLevel: false };
}
