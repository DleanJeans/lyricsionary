import type { WordEntry } from '../types';
import { reviewTimeLabel } from './reviewLog';
import type { Skill } from './skills';
import { dueLabel, nextDue, otherSkillsToday } from './wordQuiz';

/** "a", "a and b", "a, b and c" */
export const joinAnd = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

export interface NextQuizNote {
  /** "Next quiz in 1 hour" and the skill it's for, when the word isn't due again right away */
  next?: { label: string; skill?: Skill };
  /** The other skills the word had a quiz of their own on earlier today, oldest first, with when */
  earlier?: { skills: Skill[]; times: string[] };
}

/**
 * What the Review result says under the answered word (LYR-209): when its next quiz counts and for which
 * skill (skillRestedAt's cooldowns), and the other skills it was already asked about today, so seeing the
 * word again the same day isn't a surprise. `entry` is the word after the answer, `skill` the one asked.
 */
export function nextQuizNote(entry: WordEntry, skill: Skill | undefined, now: number): NextQuizNote {
  const note: NextQuizNote = {};
  const next = nextDue(entry, now);
  if (next && next.at > now) note.next = { label: dueLabel(next.at, now), skill: next.skill };
  const skills = otherSkillsToday(entry.quiz, skill, now);
  if (skills.length) note.earlier = { skills, times: skills.map((s) => reviewTimeLabel(entry.quiz!.skillAt![s]!)) };
  return note;
}
