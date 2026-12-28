import { isSameLanguage } from '../constants/languages';
import type { AnswerClock } from './answerTimer';
import { findWordInLine } from './reviewQuiz';
import { afterLineAnswer, afterTypeAnswer, easyChanges, SKILL_NAMES, type Skill, type SkillWord, type Skip } from './skills';

/** A line an earlier quiz of the review showed, in that quiz's word's language */
export interface SeenLine {
  line: string;
  language: string;
}

export const seenLinesOf = (items: { line?: string; entry: { language?: string } }[]): SeenLine[] =>
  items.flatMap((i) => (i.line ? [{ line: i.line, language: i.entry.language ?? '' }] : []));

/** Whether the word, or a form merged into it, was in one of those lines: it was just read, so no Quick Bonus */
export function seenInLines(word: { word: string; forms?: string[]; language: string }, seen: SeenLine[]): boolean {
  return seen.some((s) => isSameLanguage(s.language, word.language) && [word.word, ...(word.forms ?? [])].some((form) => !!findWordInLine(s.line, form)));
}

/** What a quick right answer would skip ahead on `word` (LYR-406), before it's answered */
export function bonusSkips(word: SkillWord, typeId: string, now: number, definition?: string): Skip[] {
  const after = { ...word, ...afterTypeAnswer(word, typeId, true, false, now, definition) };
  return easyChanges(word, after, typeId, now, definition).skips;
}

/** bonusSkips for one saved word in a whole-line quiz */
export function lineBonusSkips(word: SkillWord, lineTypeId: string, now: number, definition?: string): Skip[] {
  const after = { ...word, ...afterLineAnswer(word, lineTypeId, true, now, definition) };
  return easyChanges(word, after, lineTypeId, now, definition).skips;
}

/** "Quick Bonus: Writing and Meaning → 100%", or undefined when being quick would add nothing */
export function bonusLabel(skips: { skill: Skill; to: number }[], name = 'Quick Bonus'): string | undefined {
  if (!skips.length) return undefined;
  const parts = [100, 50].flatMap((to) => {
    // In the quiz type's own order, each skill once (a line has many words)
    const names = [...new Set(skips.filter((skip) => skip.to === to).map((skip) => SKILL_NAMES[skip.skill]))];
    if (!names.length) return [];
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    return [`${list} → ${to}%`];
  });
  return `${name}: ${parts.join(', ')}`;
}

export interface BonusView {
  phase: 'running' | 'locked' | 'missed';
  /** How much of the bar is left, 0 to 1 */
  fill: number;
  /** Beside the label: the seconds left, "Last answer" or nothing */
  time: string;
  /** A held pick whose seconds ran out: changing it now loses the bonus */
  last: boolean;
}

/** `picks`: an option can be changed until Check, which times it again */
export function bonusView(clock: AnswerClock, limit: number, picks: boolean): BonusView {
  const at = clock.answered ?? clock.thought;
  if (at > limit) return { phase: 'missed', fill: 0, time: '', last: false };
  const fill = (limit - at) / limit;
  const left = Math.max(0, limit - (clock.answered === undefined ? at : clock.thought));
  const out = left < 0.05;
  if (clock.answered === undefined) return { phase: 'running', fill, time: `${left.toFixed(1)} s`, last: false };
  return { phase: 'locked', fill, time: out ? (picks ? 'Last answer' : '') : `${left.toFixed(1)} s`, last: out && picks };
}
