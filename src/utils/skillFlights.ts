import { hasSenses, meaningFor, meaningKeys, sensePoints, skillScores, SKILLS, type Skill, type SkillWord } from './skills';
import { wordMeanings } from './wordMeanings';

/** What a change adds to one skill. On a word with several meanings, Meaning's is what one meaning earns (`sense`) */
export interface Gain {
  skill: Skill;
  points: number;
  sense?: string;
}

/** The points `after` has over `before`, skill by skill, each meaning of several on its own (LYR-635) */
export function skillGains(before: SkillWord, after: SkillWord): Gain[] {
  const was = skillScores(before);
  const now = skillScores(after);
  return SKILLS.flatMap((skill): Gain[] => {
    if (skill === 'meaning' && hasSenses(after)) {
      return meaningKeys(after).flatMap((key) => {
        const points = sensePoints(after, key) - sensePoints(before, key);
        return points > 0 ? [{ skill, points, sense: key }] : [];
      });
    }
    const points = (now[skill] ?? 0) - (was[skill] ?? 0);
    return points > 0 ? [{ skill, points }] : [];
  });
}

/** Whether a skill or a meaning went down, e.g. Don't count */
export function lostPoints(before: SkillWord, after: SkillWord): boolean {
  return skillGains(after, before).length > 0;
}

/** What the quiz type's pill says: the most a single skill or meaning earns, as that's what each flying pill carries */
export const pillWorth = (gains: Gain[]) => gains.reduce((most, g) => Math.max(most, g.points), 0);

/** Where a pill starts: beside the quiz type, the quick answer's line or the Bonus Speaking bar */
export type FlightSource = 'worth' | 'note' | 'say';

/** One wave of pills and the word as the skills show it once they've landed */
export interface Leg<W> {
  source: FlightSource;
  gains: Gain[];
  entry: W;
}

/**
 * The waves a right answer sends: what the answer itself earns (`mid`), then what being quick adds on top. A Reach
 * review's own pill flies to its points left, so there the answer's part just shows
 */
export function answerLegs<W extends SkillWord>(before: W, mid: W, after: W, reach: boolean): Leg<W>[] {
  const legs: Leg<W>[] = [
    { source: 'worth', gains: reach ? [] : skillGains(before, mid), entry: mid },
    { source: 'note', gains: skillGains(mid, after), entry: after },
  ];
  return legs.filter((leg, i) => (i === 0 ? leg.gains.length > 0 || reach : leg.gains.length > 0));
}

/** Saying the word after the answer adds Speaking, sent from its bar */
export function sayLegs<W extends SkillWord>(before: W, after: W): Leg<W>[] {
  const gains = skillGains(before, after).filter((g) => g.skill === 'speaking');
  return gains.length ? [{ source: 'say', gains, entry: after }] : [];
}

export const SHOWN_MEANINGS = 3;

/** The meanings listed under the skills: the one asked first, then others as saved, 3 at most. Null for a word with one */
export function shownMeanings(word: SkillWord, asked?: string) {
  if (!hasSenses(word)) return null;
  const keys = meaningKeys(word);
  if (keys.length < 2) return null;
  const first = meaningFor(word, asked)!;
  const texts = wordMeanings(word.contexts ?? []).saved;
  const rows = [first, ...keys.filter((k) => k !== first)].slice(0, SHOWN_MEANINGS).map((key) => ({
    key,
    text: texts.find((m) => m.key === key)?.text ?? key,
    points: sensePoints(word, key),
    asked: key === first,
  }));
  return { rows, count: keys.length, more: keys.length - rows.length };
}
