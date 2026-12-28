import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { levelSkills, skillWeight, type CefrProgress } from './cefr';
import { startOfDay } from './days';
import { asksWord, canReview, dueWords } from './reviewQuiz';
import { afterTypeAnswer, askableTypes, SKILL_NAMES, type Skill } from './skills';
import { dueTypes, skillDueAt } from './wordQuiz';

/** A step is close when this many right answers reach it: the longest of a review's usual sizes (LYR-591) */
export const CLOSE_ANSWERS = 20;
/** At this many or fewer the button is solid */
export const VERY_CLOSE_ANSWERS = 5;
/** The least a right answer adds to a skill's words: half a word, at 50 points or at 100 (SKILL_WEIGHTS) */
const HALF_WORD = 0.5;
const EPSILON = 1e-9;

type LevelSkill = Skill | 'average';

/** A review of just enough words to reach a language's next tenth of a level (LYR-591) */
export interface LevelReview {
  language: string;
  skill: LevelSkill;
  /** The step it reaches, e.g. "A0.1" */
  goal: string;
  /** The words to ask, each one right answer from counting more; as many right answers as there are words */
  wordIds: string[];
}

/** When the words a step needs have rested enough to be asked, when that's all that's missing */
export interface LevelRest {
  language: string;
  skill: LevelSkill;
  readyAt: number;
}

export type NextLevel = { review: LevelReview; rest?: undefined } | { rest: LevelRest; review?: undefined };

const skillsOf = (p: Pick<CefrProgress, 'language' | 'skill'>): readonly Skill[] => (p.skill === 'average' ? levelSkills(p.language) : [p.skill]);

/** Words still to count for the step, summed over the skills it's for. Words are rounded, so it comes half a word before its goal */
const wordsNeeded = (p: CefrProgress) => (p.step.goal - 0.5 - (p.parts.whole + p.parts.half)) * skillsOf(p).length;

/** The fewest right answers the next step takes, or null at the top level */
export const answersToStep = (p: CefrProgress): number | null => (p.step.goalLabel ? Math.max(1, Math.ceil(wordsNeeded(p) / HALF_WORD - EPSILON)) : null);

/** Whether the next step is close enough to look for the words that reach it */
export const isStepClose = (p: CefrProgress): boolean => (answersToStep(p) ?? Infinity) <= CLOSE_ANSWERS;

// What a right answer makes of a word is kept while the word is the same object: going through 2,000 words again each
// time the button is looked for would hold an older phone up (LYR-515). Speaking being switched changes `skills`
const weightsKept = new WeakMap<WordEntry, Map<string, number[]>>();

/** What the word adds to each skill's level once it's answered right */
function weightsAfter(w: WordEntry, typeId: string, at: number, skills: readonly Skill[]): number[] {
  let kept = weightsKept.get(w);
  if (!kept) weightsKept.set(w, (kept = new Map()));
  const key = `${typeId}|${skills.join()}`;
  let weights = kept.get(key);
  if (!weights) {
    const answered = { ...w, ...afterTypeAnswer(w, typeId, true, false, at) };
    kept.set(key, (weights = skills.map((s) => skillWeight(answered, s))));
  }
  return weights;
}

/** The next midnight, when a skill that had its hard answer of the day can take another */
const tomorrow = (now: number) => startOfDay(startOfDay(now) + 36 * 60 * 60 * 1000);

/**
 * How a language's next step can be reached in one review: with the words due now that are one right answer from
 * counting more, or when enough of them will have rested. Null when it isn't close, or too few words are that near.
 * `pool` is the words a review may ask (Songs' or Books' only), every saved word unless given.
 */
export function nextLevel(p: CefrProgress, words: WordEntry[], now: number, pool: WordEntry[] = words): NextLevel | null {
  if (!p.step.goalLabel || !isStepClose(p)) return null;
  const need = wordsNeeded(p);
  const skills = skillsOf(p);
  const only = p.skill === 'average' ? undefined : [p.skill];
  const key = languageKey(p.language);
  const own = words.filter((w) => languageKey(w.language) === key);
  // A word and the forms linked to it count once, at the best among them, so an answer counts only past that
  const ids = new Set(words.map((w) => w.id));
  const rootOf = (w: WordEntry) => (w.baseId && ids.has(w.baseId) ? w.baseId : w.id);
  const best = new Map<string, number[]>();
  for (const w of own) {
    const root = rootOf(w);
    const had = best.get(root);
    best.set(root, skills.map((s, i) => Math.max(had?.[i] ?? 0, skillWeight(w, s))));
  }
  const gain = (w: WordEntry, weights: number[]) => {
    const had = best.get(rootOf(w))!;
    return weights.reduce((sum, weight, i) => sum + Math.max(0, weight - had[i]), 0);
  };
  const count = (w: WordEntry, weights: number[]) => best.set(rootOf(w), best.get(rootOf(w))!.map((had, i) => Math.max(had, weights[i])));

  const inPool = pool.filter((w) => languageKey(w.language) === key);
  const due = dueWords(inPool, now, words, only).filter(canReview);
  const wordIds: string[] = [];
  let gained = 0;
  for (const w of due) {
    const type = dueTypes(w, now, only)[0];
    const weights = type && weightsAfter(w, type.id, now, skills);
    const more = weights ? gain(w, weights) : 0;
    if (!more) continue;
    count(w, weights!);
    wordIds.push(w.id);
    gained += more;
    if (gained >= need - EPSILON) return { review: { language: p.language, skill: p.skill, goal: p.step.goalLabel, wordIds } };
  }

  // Too few now: the ones resting after a quiz, soonest first
  const dueIds = new Set(due.map((w) => w.id));
  const resting: { w: WordEntry; at: number; weights: number[] }[] = [];
  const asks = asksWord(words);
  for (const w of inPool) {
    if (dueIds.has(w.id) || !w.quiz?.lastAnsweredAt || !asks(w) || !canReview(w)) continue;
    let soonest: { at: number; weights: number[] } | null = null;
    for (const s of skills) {
      const rested = Math.max(now, skillDueAt(w.quiz, s));
      for (const at of [rested, Math.max(rested, tomorrow(now))]) {
        if (soonest && at >= soonest.at) break;
        const type = askableTypes(w, at, [s])[0];
        const weights = type && weightsAfter(w, type.id, at, skills);
        if (!weights || !gain(w, weights)) continue;
        soonest = { at, weights };
        break;
      }
    }
    if (soonest && soonest.at > now) resting.push({ w, ...soonest });
  }
  for (const { w, at, weights } of resting.sort((a, b) => a.at - b.at)) {
    gained += gain(w, weights);
    count(w, weights);
    if (gained >= need - EPSILON) return { rest: { language: p.language, skill: p.skill, readyAt: at } };
  }
  return null;
}

/** "1 right answer", what the button says is left */
export const answersLabel = (review: LevelReview) => `${review.wordIds.length} right ${review.wordIds.length === 1 ? 'answer' : 'answers'}`;

export const levelSkillName = (skill: LevelSkill) => (skill === 'average' ? 'average' : SKILL_NAMES[skill]);

/** "Ready in 2 hours" or "Ready tomorrow" */
export function restLabel(rest: LevelRest, now: number): string {
  const minutes = Math.ceil((rest.readyAt - now) / 60_000);
  if (minutes < 60) return `Ready in ${Math.max(1, minutes)} min`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 12) return `Ready in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return startOfDay(rest.readyAt) <= startOfDay(now) ? `Ready in ${hours} hours` : 'Ready tomorrow';
}

/**
 * The reviews Review setup offers, the nearest first and one for each language: of the ticked languages, or of all
 * with none ticked, and only in the ticked skills
 */
export function offeredLevelReviews(reviews: LevelReview[], picked: string[], skillsPicked: readonly Skill[]): LevelReview[] {
  const seen = new Set<string>();
  return reviews
    .filter((r) => (!picked.length || picked.includes(r.language)) && r.skill !== 'average' && skillsPicked.includes(r.skill))
    .sort((a, b) => a.wordIds.length - b.wordIds.length)
    .filter((r) => !seen.has(r.language) && !!seen.add(r.language));
}
