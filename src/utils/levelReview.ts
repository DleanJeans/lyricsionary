import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { cefrProgress, cefrSkills, levelSkills, skillWeight, type CefrProgress } from './cefr';
import type { KnownLists } from './knownList';
import { startOfDay } from './days';
import { asksWord, canReview, dueWords } from './reviewQuiz';
import { afterTypeAnswer, askableTypes, easyChanges, SKILL_NAMES, SKILLS, TYPE_POINTS, type Skill } from './skills';
import { dueTypes, skillDueAt } from './wordQuiz';

/** A step is close when this many right answers reach it (LYR-591): named in Review setup, and said when its words are ready */
export const CLOSE_ANSWERS = 20;
/** At this many or fewer the button is solid */
export const VERY_CLOSE_ANSWERS = 5;
/** What a right answer adds to a skill's words: its 25 points are a quarter of a word */
const ANSWER_WORDS = TYPE_POINTS / 100;
const EPSILON = 1e-9;

type LevelSkill = Skill | 'average';

/** The next tenth of a level a review goes on until (LYR-591) */
export interface LevelTarget {
  language: string;
  skill: LevelSkill;
  /** The step it reaches, e.g. "A0.1" */
  goal: string;
  /** The words known the step starts at */
  goalWords: number;
}

/** A review that asks due words until a language's next tenth of a level is reached */
export interface LevelReview extends LevelTarget {
  /** The words still to know, as the level card counts them, and the fewest right answers they take */
  wordsLeft: number;
  answers: number;
  /** The due words that can count, in the order they're asked: those any right answer makes count, then those a quick one does */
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
const wordsNeeded = (p: CefrProgress, goal = p.step.goal) => (goal - 0.5 - (p.parts.whole + p.parts.partial)) * skillsOf(p).length;

/** The right answers the next step takes, at a quarter of a word each, or null at the top level */
export const answersToStep = (p: CefrProgress): number | null => (p.step.goalLabel ? Math.max(1, Math.ceil(wordsNeeded(p) / ANSWER_WORDS - EPSILON)) : null);

/** Whether the next step is close enough to look for the words that reach it */
export const isStepClose = (p: CefrProgress): boolean => (answersToStep(p) ?? Infinity) <= CLOSE_ANSWERS;

// What a right answer makes of a word is kept while the word is the same object: going through 2,000 words again each
// time the button is looked for would hold an older phone up (LYR-515). Speaking being switched changes `skills`
const weightsKept = new WeakMap<WordEntry, Map<string, number[]>>();

/** What the word adds to each skill's level once it's answered right, or right and quickly (easyChanges) */
function weightsAfter(w: WordEntry, typeId: string, at: number, skills: readonly Skill[], quick = false): number[] {
  let kept = weightsKept.get(w);
  if (!kept) weightsKept.set(w, (kept = new Map()));
  const key = `${typeId}|${skills.join()}|${quick}`;
  let weights = kept.get(key);
  if (!weights) {
    let answered = { ...w, ...afterTypeAnswer(w, typeId, true, false, at) };
    if (quick) answered = { ...answered, ...easyChanges(w, answered, typeId, at).changes };
    kept.set(key, (weights = skills.map((s) => skillWeight(answered, s))));
  }
  return weights;
}

/** The next midnight, when a skill that had its hard answer of the day can take another */
const tomorrow = (now: number) => startOfDay(startOfDay(now) + 36 * 60 * 60 * 1000);

/**
 * How a language's next step can be reached in one review (LYR-591): with the words due now, or, for a close step, when
 * enough of them will have rested. A word takes 25 points for a right answer and each point counts, so any right answer
 * that adds points does; a quick one adds more. Null when the due words can't reach it.
 * `pool` is the words a review may ask (Songs' or Books' only), every saved word unless given.
 */
export function nextLevel(p: CefrProgress, words: WordEntry[], now: number, pool: WordEntry[] = words): NextLevel | null {
  if (!p.step.goalLabel) return null;
  const need = wordsNeeded(p);
  const skills = skillsOf(p);
  const only = p.skill === 'average' ? undefined : [p.skill];
  const key = languageKey(p.language);
  const inPool = pool.filter((w) => languageKey(w.language) === key);
  const due = dueWords(inPool, now, words, only).filter(canReview);
  const close = isStepClose(p);
  if (!due.length && !close) return null;
  // A word and the forms linked to it count once, at the best among them, so an answer counts only past that
  const ids = new Set(words.map((w) => w.id));
  const rootOf = (w: WordEntry) => (w.baseId && ids.has(w.baseId) ? w.baseId : w.id);
  const best = new Map<string, number[]>();
  for (const w of words) {
    if (languageKey(w.language) !== key) continue;
    const root = rootOf(w);
    const had = best.get(root);
    best.set(root, skills.map((s, i) => Math.max(had?.[i] ?? 0, skillWeight(w, s))));
  }
  const gain = (w: WordEntry, weights: number[], from = best) => {
    const had = from.get(rootOf(w))!;
    return weights.reduce((sum, weight, i) => sum + Math.max(0, weight - had[i]), 0);
  };
  const count = (w: WordEntry, weights: number[], to = best) => to.set(rootOf(w), to.get(rootOf(w))!.map((had, i) => Math.max(had, weights[i])));

  // With each due word answered right, and with each answered quickly too
  const quickBest = new Map(best);
  const wordIds: string[] = [];
  const quickIds: string[] = [];
  let gained = 0;
  let quickGained = 0;
  for (const w of due) {
    const type = dueTypes(w, now, only)[0];
    if (!type) continue;
    const plain = weightsAfter(w, type.id, now, skills);
    const quick = weightsAfter(w, type.id, now, skills, true);
    const more = gain(w, plain);
    const most = gain(w, quick, quickBest);
    if (more) {
      count(w, plain);
      gained += more;
    }
    if (most) {
      count(w, quick, quickBest);
      quickGained += most;
    }
    if (more) wordIds.push(w.id);
    else if (most) quickIds.push(w.id);
  }
  if (quickGained >= need - EPSILON) {
    const target = { language: p.language, skill: p.skill, goal: p.step.goalLabel, goalWords: p.step.goal };
    return { review: { ...target, wordsLeft: p.step.goal - p.mastered, answers: answersToStep(p)!, wordIds: [...wordIds, ...quickIds] } };
  }
  if (!close) return null;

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

/** "1 word to A0.1", what's left as the level card says it */
export const wordsLeftLabel = (left: { goal: string; wordsLeft: number }) => `${left.wordsLeft.toLocaleString('en-US')} ${left.wordsLeft === 1 ? 'word' : 'words'} to ${left.goal}`;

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
    .sort((a, b) => a.answers - b.answers)
    .filter((r) => !seen.has(r.language) && !!seen.add(r.language));
}

/** Where a review stands on the way to its step */
export function targetProgress(target: LevelTarget, words: WordEntry[], lists?: KnownLists): { reached: boolean; wordsLeft: number; answers: number } {
  const p = target.skill === 'average' ? cefrSkills(words, target.language, lists).average : cefrProgress(words, target.language, target.skill, lists);
  const wordsLeft = Math.max(0, target.goalWords - p.mastered);
  if (!wordsLeft) return { reached: true, wordsLeft, answers: 0 };
  // Counted to its own step, which isn't the next one any more if words were lost on the way
  return { reached: false, wordsLeft, answers: Math.max(1, Math.ceil(wordsNeeded(p, target.goalWords) / ANSWER_WORDS - EPSILON)) };
}

/** A target as it was kept with a review left half way, or undefined when it can't be read */
export function savedTarget(v: any): LevelTarget | undefined {
  if (!v || typeof v !== 'object' || typeof v.language !== 'string' || typeof v.goal !== 'string' || !(v.goalWords > 0)) return undefined;
  if (v.skill !== 'average' && !SKILLS.includes(v.skill)) return undefined;
  return { language: v.language, skill: v.skill, goal: v.goal, goalWords: v.goalWords };
}
