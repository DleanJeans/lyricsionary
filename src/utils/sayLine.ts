import type { WordEntry } from '../types';
import { isCjkWord } from './cjkWords';
import { lineWordsAt } from './lineQuiz';
import { afterLineAnswer, afterSayBonus, afterTypeAnswer, countsSkill, skillPoints } from './skills';
import { checkSpokenAnswer, isSkillCoolingDown, skillRestedAt } from './wordQuiz';

/**
 * Learn's Say the line (LYR-211): the whole lyric line said into the mic. Every saved word said right
 * counts as a right Speaking answer, ticking off its next Speaking quiz type (Say the word first), the
 * way a whole-line typing quiz does for Writing. A miss takes nothing away: recognizers drop words.
 */
export const SAY_LINE_TYPE = 'line-say';

/** What saying a word of the line earns: Speaking points, nothing while Speaking rests (LYR-209) or is full, or nothing for a word that isn't saved */
export type SayLineEarn = 'points' | 'resting' | 'full' | 'none';

export interface SayLineWord {
  /** The word as the line writes it, without edge punctuation */
  text: string;
  start: number;
  end: number;
  /** The saved word, if it is one */
  entry?: WordEntry;
  earn: SayLineEarn;
  /** Speaking points a right say adds, for earn 'points' */
  points: number;
  /** When its Speaking has rested, for earn 'resting' */
  restsUntil?: number;
  /** After a review answer (LYR-374): hearing it ticks off no quiz type, since it was just said or is resting */
  noTick?: boolean;
  /** After a review answer: the points saying the whole line adds, part of `points` */
  bonus?: number;
}

/**
 * What a word earns in a line said after a review answer (LYR-374): its own points, unless it was
 * already said on its own there (`said`), plus the bonus for getting the whole line right.
 */
export function reviewLineEarn(entry: WordEntry, said: boolean, now: number): Pick<SayLineWord, 'earn' | 'points' | 'restsUntil' | 'noTick' | 'bonus'> {
  if (!countsSkill(entry, 'speaking')) return { earn: 'none', points: 0, noTick: true };
  const own = sayLineEarn(entry, now);
  const tick = said ? 0 : own.points;
  const after = tick ? { ...entry, ...afterLineAnswer(entry, SAY_LINE_TYPE, true, now) } : entry;
  const bonus = Math.round((skillPoints({ ...after, ...afterSayBonus(after, now) }, 'speaking') ?? 0) - (skillPoints(after, 'speaking') ?? 0));
  const points = tick + bonus;
  if (points <= 0) return { earn: 'full', points: 0, noTick: true };
  return { earn: 'points', points, noTick: !tick, bonus };
}

/** What saying the saved word now would earn */
export function sayLineEarn(entry: WordEntry | undefined, now: number): Pick<SayLineWord, 'earn' | 'points' | 'restsUntil'> {
  if (!entry || !countsSkill(entry, 'speaking')) return { earn: 'none', points: 0 };
  const before = skillPoints(entry, 'speaking') ?? 0;
  if (before >= 100) return { earn: 'full', points: 0 };
  if (isSkillCoolingDown(entry.quiz, 'speaking', now)) return { earn: 'resting', points: 0, restsUntil: skillRestedAt(entry.quiz, 'speaking') };
  const after = skillPoints({ ...entry, ...afterLineAnswer(entry, SAY_LINE_TYPE, true, now) }, 'speaking') ?? 0;
  const points = Math.round(after - before);
  return points > 0 ? { earn: 'points', points } : { earn: 'full', points: 0 };
}

/**
 * Whether a right review answer (of quiz type `typeId`) offers to say the word for Speaking (LYR-205):
 * whenever Speaking has points left to earn and isn't resting, however often it was said before
 * (LYR-390). Locked Speaking (Meaning under 50%) only keeps its quizzes from being asked on their own;
 * the row shows even at 0%.
 */
export const offersSayIt = (entry: WordEntry, typeId: string | undefined, now: number): boolean =>
  sayLineEarn({ ...entry, ...afterTypeAnswer(entry, typeId, true, false, now) }, now).earn === 'points';

/**
 * The line's words to say, in order, each with what saying it earns. A saved word that comes up twice
 * earns once, at its first spot; its other spots earn nothing but still need saying.
 */
export function sayLineWords(line: string, findEntry: (word: string) => WordEntry | undefined, now: number, said?: ReadonlySet<string>): SayLineWord[] {
  const seen = new Set<string>();
  return lineWordsAt(line, (candidate) => !!findEntry(candidate)).map((word) => {
    const entry = findEntry(word.text);
    if (entry && seen.has(entry.id)) return { ...word, entry, earn: 'none' as const, points: 0 };
    if (entry) seen.add(entry.id);
    if (said && entry) return { ...word, entry, ...reviewLineEarn(entry, said.has(entry.id), now) };
    return { ...word, entry, ...sayLineEarn(entry, now) };
  });
}

/** Whether the word is in what was heard: close enough, as Say the word counts it, or inside it for a word written without spaces */
export function heardWord(alternatives: string[], word: string): boolean {
  if (isCjkWord(word)) return alternatives.some((heard) => heard.replace(/\s+/g, '').includes(word));
  return checkSpokenAnswer(alternatives, word);
}

/** The indexes of the line's words said in this try that weren't said before */
export function newlySaid(words: { text: string }[], alternatives: string[], said: ReadonlySet<number>): number[] {
  return words.flatMap((word, i) => (!said.has(i) && heardWord(alternatives, word.text) ? [i] : []));
}

/** "in 3 h" or "in 40 min": how long a resting word's Speaking still rests */
export function restsIn(until: number, now: number): string {
  const minutes = Math.max(1, Math.ceil((until - now) / 60000));
  return minutes < 60 ? `in ${minutes} min` : `in ${Math.ceil(minutes / 60)} h`;
}
