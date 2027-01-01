import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { knownListCount, type KnownLists } from './knownList';
import { countsSkill, isSpeakingOn, meaningKeys, SKILLS, skillPoints, type Skill, TYPE_POINTS } from './skills';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];
/** Below A1 */
export const PRE_A1 = 'A0';

/** Level colors, borrowed from the Recupero ranks (F, E, D, C, A, S, SSS+) darkened, with A1 orange and C2 red */
export const CEFR_COLORS: Record<string, string> = {
  A0: '#8a8a94',
  A1: '#d9ab26',
  A2: '#3f7fd9',
  B1: '#2fb866',
  B2: '#9061e0',
  C1: '#e07a1f',
  C2: '#e5484d',
};
/** A level's color; a step has its level's, e.g. A0.2 (LYR-583) */
export const cefrColor = (level: string) => CEFR_COLORS[level.split('.')[0]] ?? CEFR_COLORS.A0;
/** Behind a level's white text: A1's yellow is deeper there, as white on the bright one can't be read. Any deeper looks brown (LYR-652) */
export const cefrFill = (level: string) => (level.split('.')[0] === 'A1' ? '#c08a00' : cefrColor(level));

/** How many known words reach each level, A1 to C2, and where the numbers come from */
export interface CefrScale {
  words: [number, number, number, number, number, number];
  source: string;
}

// Mastered words to reach each level. Studies count words differently (lemmas, word lists, receptive
// tests) and none covers every language, so these are rough; each says where it comes from.
const MILTON_ENGLISH: CefrScale = {
  // A2 to C2: the lowest X_Lex score (of the 5,000 most frequent words) of learners at each level,
  // Milton & Alexiou 2009; A1: the A1 band of the English KELLY list
  words: [790, 1500, 2750, 3250, 3750, 4500],
  source: 'From learners tested at each level (Milton & Alexiou 2009) and the KELLY word list',
};
// English takes the same chart (DJ, LYR-605); languages with no scale of their own keep Milton's English numbers
const WORDS_ON_REPEAT_ENGLISH: CefrScale = {
  words: [500, 1200, 2500, 4000, 8000, 16000],
  source: 'From the English word counts of Words on Repeat; the older study (Milton & Alexiou 2009) stops counting at 5,000 words',
};
const MILTON_FRENCH: CefrScale = {
  // Words on Repeat's French chart (DJ picked it 2026-12-03). Milton & Alexiou's X_Lex stops at the 5,000
  // most common words, so its French C2 (3,525) was a ceiling, not a vocabulary; Kilo Lingo counts active
  // lemmas, which run low for the vocabulary test's recognized word forms
  words: [500, 1200, 2500, 4000, 8000, 16000],
  source: 'From the French word counts of Words on Repeat; the older study (Milton & Alexiou 2009) stops counting at 5,000 words',
};

const SCALES: Record<string, CefrScale> = {
  english: WORDS_ON_REPEAT_ENGLISH,
  french: MILTON_FRENCH,
  // No study of their own was found; close to French, and an Italian B2 learner knows about 2,000 words
  // (Marello)
  spanish: { ...MILTON_FRENCH, source: 'The French numbers; no Spanish study was found' },
  italian: { ...MILTON_FRENCH, source: 'The French numbers; no Italian study was found' },
  portuguese: { ...MILTON_FRENCH, source: 'The French numbers; no Portuguese study was found' },
  greek: {
    // Halfway between the mean scores of Greek learners at each level and the one below (1,486, 2,237,
    // 3,288, 3,956; Milton & Alexiou); C1 and C2 go on in the same steps
    words: [740, 1860, 2760, 3620, 4350, 5130],
    source: 'From Greek learners tested at A1 to B2 (Milton & Alexiou); C1 and C2 continue the steps',
  },
  german: {
    // Goethe-Institut word lists: about 650 (A1), 1,300 (A2) and 2,400 (B1) words; none past B1
    words: [650, 1300, 2400, 3500, 4500, 5500],
    source: 'From the Goethe-Institut word lists for A1 to B1; B2 to C2 continue the steps',
  },
  russian: {
    // The TORFL (ТРКИ) lexical minimum for each level
    words: [780, 1300, 2300, 10000, 12000, 20000],
    source: 'From the lexical minimum of each TORFL (ТРКИ) level',
  },
  japanese: {
    // JLPT N5 to N1 map to A1 to C1 (jlpt.jp); words from the old JLPT test specification (N5 ~800,
    // N4 ~1,500, N2 ~6,000, N1 ~10,000) with N3 between; no level is C2
    words: [800, 1500, 3750, 6000, 10000, 15000],
    source: 'From the JLPT: N5 to N1 as A1 to C1, with their word counts; C2 continues the steps',
  },
  chinese: {
    // HSK 3.0 (2025 syllabus) words: HSK 2 500, 3 1,000, 4 2,000, 5 3,600, 6 5,400, 7-9 11,000, as A1 to
    // C2 by the common HSK to CEFR charts
    words: [500, 1000, 2000, 3600, 5400, 11000],
    source: 'From the HSK 3.0 word lists, HSK 2 to 7\u20139 as A1 to C2',
  },
  korean: {
    // The National Institute of Korean Language's graded list: 982 beginner, 3,093 intermediate and
    // 5,950 advanced words in all, as A2, B2 and C2, with the levels between in the middle
    words: [500, 980, 2000, 3100, 4500, 5950],
    source: 'From the National Institute of Korean Language\u2019s beginner, intermediate and advanced word lists',
  },
};
// Words saved under these names are Chinese too
SCALES['chinese (simplified)'] = SCALES['chinese (traditional)'] = SCALES.mandarin = SCALES.chinese;

const DEFAULT_SCALE: CefrScale = { ...MILTON_ENGLISH, source: 'English learners\u2019 numbers (Milton & Alexiou 2009); no study of this language was found' };

/** The words a language needs for each level, by its name or code, e.g. "fr" or "French" */
export function cefrScale(language: string): CefrScale {
  return SCALES[languageKey(language)] ?? DEFAULT_SCALE;
}

/** Each level is split into this many steps on the way to the next one: A0, A0.1 to A0.9, A1 (LYR-583) */
export const LEVEL_STEPS = 10;

export interface CefrStep {
  /** The level with its step, e.g. "A0.2"; a level just reached has no decimal */
  label: string;
  /** 0 to 9 within the level, 0 at C2 */
  step: number;
  /** The words the step starts at, and those the next one needs */
  start: number;
  goal: number;
  /** The next step, or the next level after the ninth; null at C2 */
  goalLabel: string | null;
  /** How far from the step to the next, 0 to 1 (1 at C2) */
  part: number;
}

/** The step a number of words reaches on a language's scale */
export function cefrStep(scale: CefrScale, known: number): CefrStep {
  const mastered = Math.round(known);
  const reached = scale.words.filter((n) => mastered >= n).length;
  const level = reached ? CEFR_LEVELS[reached - 1] : PRE_A1;
  const from = reached ? scale.words[reached - 1] : 0;
  if (reached === CEFR_LEVELS.length) return { label: level, step: 0, start: from, goal: from, goalLabel: null, part: 1 };
  const size = (scale.words[reached] - from) / LEVEL_STEPS;
  // Whole words: a step of 71.5 starts at the first whole word past it
  const at = (step: number) => Math.ceil(from + step * size - 1e-9);
  let step = 0;
  while (step < LEVEL_STEPS - 1 && mastered >= at(step + 1)) step++;
  const name = (s: number) => (s === LEVEL_STEPS ? CEFR_LEVELS[reached] : s ? `${level}.${s}` : level);
  const start = at(step);
  const goal = at(step + 1);
  return { label: name(step), step, start, goal, goalLabel: name(step + 1), part: (mastered - start) / (goal - start) };
}

/** Every step between two numbers of words, levels left out, e.g. A0.3 at 195 words */
export function stepsBetween(scale: CefrScale, lo: number, hi: number): { words: number; label: string }[] {
  const steps: { words: number; label: string }[] = [];
  for (let at = cefrStep(scale, Math.max(0, Math.floor(lo))); at.goalLabel && at.goal < hi; at = cefrStep(scale, at.goal)) {
    if (at.goal > lo && at.goalLabel.includes('.')) steps.push({ words: at.goal, label: at.goalLabel });
  }
  return steps;
}

/** A level bar's two shades: words at 100 points, and the points of the words still under it */
export type CefrPart = 'whole' | 'partial';

/**
 * What a word adds to a skill's level: its points as a share of 100, so 25 points are a quarter of a word
 * (LYR-593); nothing when the skill isn't one the word is scored on
 */
export function skillWeight(word: WordEntry, skill: Skill): number {
  if (!countsSkill(word, skill)) return 0;
  return Math.max(0, Math.min(FULL_POINTS, skillPoints(word, skill) ?? 0)) / FULL_POINTS;
}

export interface CefrProgress {
  language: string;
  /** The skill it's for, or 'average' for the mean of the skills */
  skill: Skill | 'average';
  /** The skills it counts: that one, or the ones the average is of */
  skills: readonly Skill[];
  /** The words known, weighted (skillWeight) and rounded; merged forms count once with their word */
  mastered: number;
  /** What whole words and part words add to `mastered`, before rounding */
  parts: Record<CefrPart, number>;
  /** The level reached, or A0 */
  level: CefrLevel | typeof PRE_A1;
  /** The next level, or null at C2 */
  next: CefrLevel | null;
  /** Words the level reached needs (0 for A0) and the next one needs */
  from: number;
  to: number;
  /** How far from the level reached to the next one, 0 to 1 (1 at C2) */
  fraction: number;
  scale: CefrScale;
  /** The step reached within the level, and the next one */
  step: CefrStep;
  /** Meanings a saved word has past its first, on average: each is 100 Meaning points more */
  extraMeanings: number;
  /** Roughly the quizzes the next step takes, each answered right (LYR-660); null at C2 */
  quizzesLeft: number | null;
}

/** Points that make a whole word in one skill, or one meaning of it */
const FULL_POINTS = 100;

/**
 * Roughly the right answers from `known` words to the step at `goal`, at a quiz's 25 points each (LYR-660). A word
 * takes 100 points in each skill the level counts, so 16 quizzes for the average of four, and 4 for each meaning past
 * its first. Counted from the unrounded words, so it goes down with every point a word gains.
 */
export function quizzesTo(known: number, goal: number, skills: number, extraMeanings = 0): number {
  // Words are rounded, so the step comes half a word before its goal
  const words = goal - 0.5 - known;
  return Math.max(1, Math.ceil((words * FULL_POINTS * (skills + extraMeanings)) / TYPE_POINTS - 1e-9));
}

// Kept for each word, since the store makes a new object of one that changes
const extraMeaningsKept = new WeakMap<WordEntry, number>();
function extraMeaningsOf(word: WordEntry): number {
  let extra = extraMeaningsKept.get(word);
  if (extra === undefined) extraMeaningsKept.set(word, (extra = Math.max(0, meaningKeys(word).length - 1)));
  return extra;
}

/** `skills` is what the level is the average of */
function levelFor(language: string, skill: Skill | 'average', parts: Record<CefrPart, number>, extraMeanings: number, skills: readonly Skill[]): CefrProgress {
  const mastered = Math.round(parts.whole + parts.partial);
  const scale = cefrScale(language);
  const reached = scale.words.filter((n) => mastered >= n).length;
  const level = reached ? CEFR_LEVELS[reached - 1] : PRE_A1;
  const next = reached < CEFR_LEVELS.length ? CEFR_LEVELS[reached] : null;
  const from = reached ? scale.words[reached - 1] : 0;
  const to = next ? scale.words[reached] : from;
  const fraction = next ? (mastered - from) / (to - from) : 1;
  const step = cefrStep(scale, mastered);
  const quizzesLeft = step.goalLabel ? quizzesTo(parts.whole + parts.partial, step.goal, skills.length, extraMeanings) : null;
  return { language, skill, skills, mastered, parts, level, next, from, to, fraction, scale, step, extraMeanings, quizzesLeft };
}

/**
 * The CEFR level one skill of a language's words reaches (Meaning unless said), and how far it is to
 * the next one. A saved phrase counts as one word, and each word on the known list (knownList.ts) as a
 * whole word in Meaning (the list's words are known by meaning only).
 */
export function cefrProgress(words: WordEntry[], language: string, skill: Skill = 'meaning', lists?: KnownLists): CefrProgress {
  const key = languageKey(language);
  const parts: Record<CefrPart, number> = { whole: lists && skill === 'meaning' ? knownListCount(lists, language) : 0, partial: 0 };
  // A base word and the forms linked to it count once, at the best among them
  const ids = new Set(words.map((w) => w.id));
  const best = new Map<string, number>();
  let extra = 0;
  for (const w of words) {
    if (languageKey(w.language) !== key) continue;
    const root = w.baseId && ids.has(w.baseId) ? w.baseId : w.id;
    best.set(root, Math.max(best.get(root) ?? 0, skillWeight(w, skill)));
    if (skill === 'meaning' && root === w.id) extra += extraMeaningsOf(w);
  }
  // Added up in points, so fractions of a word don't drift
  let points = 0;
  for (const weight of best.values()) {
    if (weight >= 1) parts.whole += 1;
    else points += Math.round(weight * FULL_POINTS);
  }
  parts.partial = points / FULL_POINTS;
  return levelFor(language, skill, parts, extra / Math.max(1, best.size), [skill]);
}

/**
 * The languages (languageKey) with saved words whose Meaning is still below A1, as cefrProgress has it for each, in
 * one go through the words: it's asked after every answer (LYR-592)
 */
export function languagesBelowA1(words: WordEntry[], lists?: KnownLists): Set<string> {
  const ids = new Set(words.map((w) => w.id));
  const byLanguage = new Map<string, Map<string, number>>();
  for (const w of words) {
    const key = languageKey(w.language);
    let best = byLanguage.get(key);
    if (!best) byLanguage.set(key, (best = new Map()));
    const root = w.baseId && ids.has(w.baseId) ? w.baseId : w.id;
    best.set(root, Math.max(best.get(root) ?? 0, skillWeight(w, 'meaning')));
  }
  const below = new Set<string>();
  for (const [key, best] of byLanguage) {
    let points = (lists ? knownListCount(lists, key) : 0) * FULL_POINTS;
    for (const weight of best.values()) points += Math.round(weight * FULL_POINTS);
    if (Math.round(points / FULL_POINTS) < cefrScale(key).words[0]) below.add(key);
  }
  return below;
}

/** The skills a language's average is of: Speaking only when it's practiced there */
export const levelSkills = (language: string): Skill[] => SKILLS.filter((s) => s !== 'speaking' || isSpeakingOn(language));

/** Each skill's level for a language, Speaking only when it's practiced there, and their average */
export function cefrSkills(words: WordEntry[], language: string, lists?: KnownLists): { skills: CefrProgress[]; average: CefrProgress } {
  const skills = levelSkills(language).map((s) => cefrProgress(words, language, s, lists));
  return { skills, average: averageOf(language, skills) };
}

function averageOf(language: string, levels: CefrProgress[]): CefrProgress {
  const mean = (part: CefrPart) => levels.reduce((sum, p) => sum + p.parts[part], 0) / Math.max(1, levels.length);
  // Extra meanings take points in Meaning only
  const extra = levels.find((p) => p.skill === 'meaning')?.extraMeanings ?? 0;
  return levelFor(language, 'average', { whole: mean('whole'), partial: mean('partial') }, extra, levels.map((p) => p.skill as Skill));
}

/**
 * The level of the skills picked for a review (LYR-591): the one's own, or the average of several, without Speaking
 * where it isn't practiced. Meaning's when none is picked.
 */
export function cefrOfSkills(words: WordEntry[], language: string, picked: readonly Skill[], lists?: KnownLists): CefrProgress {
  const counted = picked.length > 1 ? levelSkills(language).filter((s) => picked.includes(s)) : picked;
  if (counted.length < 2) return cefrProgress(words, language, counted[0] ?? 'meaning', lists);
  return averageOf(language, counted.map((s) => cefrProgress(words, language, s, lists)));
}

/** Every language with saved words (or a known list), the one with the most mastered words first */
export function cefrByLanguage(words: WordEntry[], lists?: KnownLists, skipLanguage?: (language: string) => boolean, skill: Skill | 'average' = 'meaning'): CefrProgress[] {
  const names = new Map<string, string>();
  for (const w of words) if (!names.has(languageKey(w.language))) names.set(languageKey(w.language), w.language);
  for (const key of Object.keys(lists ?? {})) if (!names.has(key) && lists![key].length) names.set(key, key.charAt(0).toUpperCase() + key.slice(1));
  return [...names.values()].filter((l) => !skipLanguage?.(l)).map((l) => cefrProgress(words, l, 'meaning', lists)).sort((a, b) => b.mastered - a.mastered)
    // Another skill or the average keeps the Meaning order, so the rows don't jump while it rotates
    .map((m) => (skill === 'meaning' ? m : skill === 'average' ? cefrSkills(words, m.language, lists).average : cefrProgress(words, m.language, skill, lists)));
}

/** "180 quizzes": the right answers a step takes, said the same everywhere they're counted */
export const quizzesLabel = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'quiz' : 'quizzes'}`;

/** "\u2248632 quizzes", or nothing at the top level or for a past review, which didn't keep it */
export const quizzesLeftLabel = (p: { quizzesLeft?: number | null }): string | null => (p.quizzesLeft ? `\u2248${quizzesLabel(p.quizzesLeft)}` : null);

/** A language's row among cefrByLanguage's, matched by name or code; none when it's left out of the level */
export function cefrFor(levels: CefrProgress[], language: string): CefrProgress | undefined {
  const key = languageKey(language);
  return levels.find((p) => languageKey(p.language) === key);
}
