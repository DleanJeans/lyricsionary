import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { cefrOfSkills, cefrScale, cefrStep, levelSkills, skillWeight, type CefrProgress } from './cefr';
import type { KnownLists } from './knownList';
import { startOfDay } from './days';
import { asksWord, canReview, dueWords } from './reviewQuiz';
import { afterTypeAnswer, askableTypes, easyChanges, SKILL_NAMES, SKILLS, TYPE_POINTS, type Skill } from './skills';
import { dueTypes, skillDueAt } from './wordQuiz';

/** At this many right answers or fewer the step is close and its button is filled (LYR-591) */
export const CLOSE_ANSWERS = 20;
/** What a right answer adds to a skill's words: its 25 points are a quarter of a word */
const ANSWER_WORDS = TYPE_POINTS / 100;
const EPSILON = 1e-9;
/** The points that make a whole word in one skill */
const TYPE_POINTS_PER_WORD = 100;

type LevelSkill = Skill | 'average';

/** The next tenth of a level a review goes on until (LYR-591) */
export interface LevelTarget {
  language: string;
  skill: LevelSkill;
  /** The skills an average is of, when it isn't of all the language's */
  skills?: readonly Skill[];
  /** The step it reaches, e.g. "A0.1" */
  goal: string;
  /** The words known the step starts at */
  goalWords: number;
  /** The words known when the review started, unrounded, to say how much closer it got */
  from?: number;
}

/** A language's next tenth of a level, however far, and what a review could do for it now */
export interface NextLevel extends LevelTarget {
  /** The words still to know, as the level card counts them, and the right answers they take */
  wordsLeft: number;
  answers: number;
  /** The due words that can count, in the order they're asked: those any right answer makes count, then those a quick one does */
  wordIds: string[];
  /** How many words closer they get, each answered right once, and whether that's enough */
  closer: number;
  reaches: boolean;
  /** Without any: when the next one has rested enough to be asked, if one will */
  readyAt?: number;
}

/** Reaches the step with the words due now, only gets closer to it, or has none due */
export type NextLevelKind = 'reach' | 'closer' | 'rest';

/** The skills a target's quizzes are asked in; every one for the average of all */
export const targetSkills = (target: Pick<LevelTarget, 'skill' | 'skills'>): Skill[] | undefined =>
  target.skill !== 'average' ? [target.skill] : target.skills && [...target.skills];

/** Words still to count for the step, summed over the skills it's for. Words are rounded, so it comes half a word before its goal */
const wordsNeeded = (p: CefrProgress, goal = p.step.goal) => (goal - 0.5 - (p.parts.whole + p.parts.partial)) * p.skills.length;

/** The right answers the next step takes, at a quarter of a word each, or null at the top level */
export const answersToStep = (p: CefrProgress): number | null => (p.step.goalLabel ? Math.max(1, Math.ceil(wordsNeeded(p) / ANSWER_WORDS - EPSILON)) : null);

/** "180 quizzes": the right answers a step takes, said the same on the Reach card and Review setup's rows (LYR-652) */
export const quizzesLabel = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'quiz' : 'quizzes'}`;

/** Whether the due words reach the step, each answered right once; quick answers may get there with fewer */
export const nextLevelKind = (n: Pick<NextLevel, 'wordIds' | 'reaches'>): NextLevelKind => (!n.wordIds.length ? 'rest' : n.reaches ? 'reach' : 'closer');

const knownWords = (p: CefrProgress) => p.parts.whole + p.parts.partial;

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
 * How a language's next step can be gone for now (LYR-591), however far it is: the due words that count toward it, or
 * when the next of them will have rested. A word takes 25 points for a right answer and each point counts, so any right
 * answer that adds points does; a quick one adds more. Null at the top level only.
 * `pool` is the words a review may ask (Songs' or Books' only), every saved word unless given.
 */
export function nextLevel(p: CefrProgress, words: WordEntry[], now: number, pool: WordEntry[] = words): NextLevel | null {
  if (!p.step.goalLabel) return null;
  const skills = p.skills;
  const some = p.skill === 'average' && skills.length < levelSkills(p.language).length ? skills : undefined;
  const only = targetSkills({ skill: p.skill, skills: some });
  const key = languageKey(p.language);
  const inPool = pool.filter((w) => languageKey(w.language) === key);
  const due = dueWords(inPool, now, words, only).filter(canReview);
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
    if (most) count(w, quick, quickBest);
    if (more) wordIds.push(w.id);
    else if (most) quickIds.push(w.id);
  }
  const next: NextLevel = {
    language: p.language,
    skill: p.skill,
    ...(some ? { skills: some } : {}),
    goal: p.step.goalLabel,
    goalWords: p.step.goal,
    from: knownWords(p),
    wordsLeft: p.step.goal - p.mastered,
    answers: answersToStep(p)!,
    wordIds: [...wordIds, ...quickIds],
    closer: gained / skills.length,
    reaches: gained >= wordsNeeded(p) - EPSILON,
  };
  if (next.wordIds.length) return next;

  // None now: the first one to have rested after a quiz
  const dueIds = new Set(due.map((w) => w.id));
  const asks = asksWord(words);
  let readyAt = Infinity;
  for (const w of inPool) {
    if (dueIds.has(w.id) || !w.quiz?.lastAnsweredAt || !asks(w) || !canReview(w)) continue;
    let soonest = Infinity;
    for (const s of skills) {
      const rested = Math.max(now, skillDueAt(w.quiz, s));
      for (const at of [rested, Math.max(rested, tomorrow(now))]) {
        if (at >= Math.min(soonest, readyAt)) break;
        const type = askableTypes(w, at, [s])[0];
        if (!type || !gain(w, weightsAfter(w, type.id, at, skills))) continue;
        soonest = at;
        break;
      }
    }
    if (soonest > now) readyAt = Math.min(readyAt, soonest);
  }
  return readyAt < Infinity ? { ...next, readyAt } : next;
}

/** "1 word to A0.1", what's left as the level card says it */
export const wordsLeftLabel = (left: { goal: string; wordsLeft: number }) => `${left.wordsLeft.toLocaleString('en-US')} ${left.wordsLeft === 1 ? 'word' : 'words'} to ${left.goal}`;

export const levelSkillName = (skill: LevelSkill) => (skill === 'average' ? 'average' : SKILL_NAMES[skill]);

/** "Meaning" or "Average": whose level a review goes for, beside its bar */
export const levelSkillLabel = (skill: LevelSkill) => (skill === 'average' ? 'Average' : SKILL_NAMES[skill]);

/** "3.5", as words get closer in quarters */
export const closerLabel = (words: number) => (Math.round(words * 10) / 10 || 0.1).toLocaleString('en-US');

/** "in 2 hours" or "tomorrow" */
export function readyLabel(readyAt: number, now: number): string {
  const minutes = Math.ceil((readyAt - now) / 60_000);
  if (minutes < 60) return `in ${Math.max(1, minutes)} min`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 12) return `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return startOfDay(readyAt) <= startOfDay(now) ? `in ${hours} hours` : 'tomorrow';
}

const KIND_ORDER: Record<NextLevelKind, number> = { reach: 0, closer: 1, rest: 2 };

/**
 * The step Review setup goes for, of the levels its rows show: of the ticked languages, or of all with none ticked.
 * One the due words reach comes first, then one they get closer to; the nearest of those
 */
export function offeredLevel(levels: NextLevel[], picked: string[]): NextLevel | undefined {
  return levels
    .filter((n) => !picked.length || picked.includes(n.language))
    .sort((a, b) => KIND_ORDER[nextLevelKind(a)] - KIND_ORDER[nextLevelKind(b)] || a.answers - b.answers)[0];
}

/** The Reach card as drawn: whose step it shows, and whether it has its place */
export interface ShownStep {
  next?: NextLevel;
  open: boolean;
}

/**
 * Review setup's Reach card opens only once there's a step to show (LYR-651). One already shown stays while the steps are
 * worked out again (another skill, an answer), and keeps what it showed while it closes.
 */
export function shownStep(last: ShownStep, found: NextLevel | undefined, working: boolean, wanted: boolean): ShownStep {
  if (wanted && working) return last;
  if (wanted && found) return { next: found, open: true };
  return { next: last.next, open: false };
}

/** What a review that ran out of due words says of its step: "3.5 words closer to A0.5", and what's left */
export function reachEndText(target: LevelTarget, left: { wordsLeft: number; known: number }, asked: number, next: NextLevel | null, now: number): { title: string; detail: string } {
  const closer = target.from === undefined ? 0 : left.known - target.from;
  const words = `${left.wordsLeft.toLocaleString('en-US')} ${left.wordsLeft === 1 ? 'word' : 'words'}`;
  const done = asked === 1 ? 'The due word is done' : `All ${asked.toLocaleString('en-US')} due words are done`;
  const more = next?.readyAt ? `, and more are ready ${readyLabel(next.readyAt, now)}` : '';
  return closer > EPSILON
    ? { title: `${closerLabel(closer)} ${closerLabel(closer) === '1' ? 'word' : 'words'} closer to ${target.goal}`, detail: `${words} to go. ${done}${more}.` }
    : { title: `${words} to ${target.goal}`, detail: `${done}${more}.` };
}

/** The level a step is of, as it is now */
export const levelNow = (target: Pick<LevelTarget, 'language' | 'skill' | 'skills'>, words: WordEntry[], lists?: KnownLists): CefrProgress =>
  cefrOfSkills(words, target.language, targetSkills(target) ?? SKILLS, lists);

/**
 * The words with the review's answers that aren't saved to them yet: an answer is saved once its quiz is left, after
 * the next one has drawn, so the step would read as before the answer for that moment (LYR-620). A word saved since
 * has a later answer, and is taken as it is
 */
export const withUnsaved = (words: WordEntry[], answered: ReadonlyMap<string, WordEntry>): WordEntry[] =>
  !answered.size
    ? words
    : words.map((w) => {
        const after = answered.get(w.id);
        return after && (after.quiz?.lastAnsweredAt ?? 0) > (w.quiz?.lastAnsweredAt ?? 0) ? after : w;
      });

/** Where a review stands on the way to its step */
export function targetProgress(
  target: LevelTarget,
  words: WordEntry[],
  lists?: KnownLists
): { reached: boolean; wordsLeft: number; answers: number; /** Unrounded */ known: number; /** Quiz points still to get, 0 once reached */ points: number; /** How far from where the review started to the step, 0 to 1 */ fraction: number } {
  const p = levelNow(target, words, lists);
  const wordsLeft = Math.max(0, target.goalWords - p.mastered);
  const known = knownWords(p);
  if (!wordsLeft) return { reached: true, wordsLeft, answers: 0, known, points: 0, fraction: 1 };
  // Counted to its own step, which isn't the next one any more if words were lost on the way
  const needed = wordsNeeded(p, target.goalWords);
  // The bar is empty as the review starts, however far along the step is, so each quiz moves it more. A review saved
  // without its start measures the whole step. Words are rounded, so a step is reached half a word before its number
  const start = target.from ?? Math.max(0, cefrStep(cefrScale(target.language), target.goalWords - 1).start - 0.5);
  const fraction = Math.max(0, Math.min(1, (known - start) / (target.goalWords - 0.5 - start)));
  const points = Math.max(1, Math.ceil(needed * TYPE_POINTS_PER_WORD - EPSILON));
  return { reached: false, wordsLeft, answers: Math.max(1, Math.ceil(needed / ANSWER_WORDS - EPSILON)), known, points, fraction };
}

/** A target as it was kept with a review left half way, or undefined when it can't be read */
export function savedTarget(v: any): LevelTarget | undefined {
  if (!v || typeof v !== 'object' || typeof v.language !== 'string' || typeof v.goal !== 'string' || !(v.goalWords > 0)) return undefined;
  if (v.skill !== 'average' && !SKILLS.includes(v.skill)) return undefined;
  const skills = Array.isArray(v.skills) ? SKILLS.filter((s) => v.skills.includes(s)) : [];
  return { language: v.language, skill: v.skill, ...(v.skill === 'average' && skills.length ? { skills } : {}), goal: v.goal, goalWords: v.goalWords, ...(typeof v.from === 'number' ? { from: v.from } : {}) };
}
