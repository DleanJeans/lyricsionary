import type { WordEntry } from '../types';
import { isCjkWord } from './cjkWords';
import { lineWordsAt } from './lineQuiz';
import { afterLineAnswer, countsSkill, skillPoints } from './skills';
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
 * The line's words to say, in order, each with what saying it earns. A saved word that comes up twice
 * earns once, at its first spot; its other spots earn nothing but still need saying.
 */
export function sayLineWords(line: string, findEntry: (word: string) => WordEntry | undefined, now: number): SayLineWord[] {
  const seen = new Set<string>();
  return lineWordsAt(line, (candidate) => !!findEntry(candidate)).map((word) => {
    const entry = findEntry(word.text);
    if (entry && seen.has(entry.id)) return { ...word, entry, earn: 'none' as const, points: 0 };
    if (entry) seen.add(entry.id);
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
