import type { WordEntry } from '../types';
import { isCjkWord } from './cjkWords';
import { splitLyricTokens } from './cleanLyrics';
import { lineWordsAt } from './lineQuiz';
import { afterLineAnswer, afterSayBonus, afterTypeAnswer, BONUS_SAY_POINTS, countsSkill, skillPoints, toppedUpSay } from './skills';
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

/** Say the whole line partway through, kept with an answered review question so a reload brings it back as it was (LYR-417) */
export interface SavedSayLine {
  /** When the panel opened, which the words' resting times count from */
  opened: number;
  /** The words with what each earned or could earn as the panel opened: the ones said since rest, so working it out again would lose their points */
  words: Omit<SayLineWord, 'entry'>[];
  /** Which words were said, and which of them earned their points already, by position */
  said: number[];
  earned: number[];
  /** Which words were said right on their own, which show their IPA (LYR-597) */
  alone?: number[];
  tries: number;
  /** Saying it again after the whole line was said: nothing more to earn */
  practice?: boolean;
}

/** A hint of the say-it row, each 5 off its 35: the word's IPA, or its recording played */
export type SayItHint = 'ipa' | 'audio';

/** The say-it row's state, kept with the answered question so a reload or Back from Look up brings it back */
export interface SayItState {
  hints: SayItHint[];
  said: boolean;
  /** Skipped to open the word, its line or its songs, which show the IPA (LYR-576) */
  skipped?: boolean;
  /** The Speaking points saying it added */
  earned?: number;
  /** The line's other saved words said on their own after it (LYR-374) */
  others?: string[];
  /** Say the whole line is open in place of the row, and how far it got */
  lineOpen?: boolean;
  line?: SavedSayLine;
  /** What saying the whole line earned, once every word was right */
  lineEarned?: number;
}

/** The kept panel's words with their saved words found again, or null when the line now splits into other words */
export function resumedLineWords(fresh: SayLineWord[], kept: SavedSayLine | undefined): SayLineWord[] | null {
  if (!kept || kept.words.length !== fresh.length || !fresh.every((w, i) => w.start === kept.words[i].start && w.text === kept.words[i].text)) return null;
  return fresh.map((w, i) => ({ ...kept.words[i], entry: w.entry }));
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
 * The line's words as Say another word offers them after a review answer: each one still to earn is worth
 * the bonus say's points (LYR-627), or what's left to 100, rather than a quiz's.
 */
export function sayAloneWords(line: string, findEntry: (word: string) => WordEntry | undefined, now: number): SayLineWord[] {
  return sayLineWords(line, findEntry, now).map((word) => {
    if (word.earn !== 'points' || !word.entry) return word;
    const entry = word.entry;
    const said = { ...entry, ...afterLineAnswer(entry, SAY_LINE_TYPE, true, now) };
    const after = { ...said, ...toppedUpSay(entry, said, BONUS_SAY_POINTS, now) };
    return { ...word, points: Math.round((skillPoints(after, 'speaking') ?? 0) - (skillPoints(entry, 'speaking') ?? 0)) };
  });
}

/** All the points a line can earn, said right to its last word (LYR-586) */
export const linePoints = (words: readonly SayLineWord[]): number => words.reduce((sum, w) => sum + w.points, 0);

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

/** The most heard pieces one word of the line can be split over: a saved phrase, or "j ai" for "j'ai" */
const MAX_HEARD_PIECES = 8;
/** What was already compared for a line's words: each guess repeats most of the one before it, several times a second */
const compared = new WeakMap<object, Map<string, boolean>>();

/**
 * The indexes of the line's words heard so far while the line is still being said (LYR-411), to turn
 * them green right away. Unlike the check once it's over, the words have to come in the line's order,
 * each piece heard counting for one word only, so a word that comes up twice turns green one at a time.
 * Words may be skipped, since a next try can say just the missed ones: where a heard word fits more
 * than one spot, one not said yet (`said`) goes first, then the earliest.
 */
export function liveSaid(words: { text: string }[], heardSoFar: string, said: ReadonlySet<number>): number[] {
  const pieces = heardSoFar.split(/\s+/).flatMap((t) => splitLyricTokens(t)).filter((t) => /[\p{L}\p{N}]/u.test(t));
  const known = compared.get(words) ?? new Map<string, boolean>();
  compared.set(words, known);
  const fits = (word: string, heard: string) => {
    const key = `${word}\n${heard}`;
    let fit = known.get(key);
    if (fit === undefined) known.set(key, (fit = isCjkWord(word) ? heard === word : checkSpokenAnswer([heard], word)));
    return fit;
  };
  // How many pieces from piece j on make up word i: 0 when they aren't it
  const span = (i: number, j: number) => {
    const word = words[i].text;
    for (let n = 1, heard = ''; n <= MAX_HEARD_PIECES && j + n <= pieces.length; n++) {
      heard += pieces[j + n - 1];
      // Already longer than the word could be misheard as
      if (heard.length > word.length + 4) return 0;
      if (fits(word, heard)) return n;
    }
    return 0;
  };
  // Most words matched, then most not said before: the best from word i and piece j on
  const best = Array.from({ length: words.length + 1 }, () => new Array<number>(pieces.length + 1).fill(0));
  const take = words.map(() => new Array<number>(pieces.length).fill(0));
  const worth = (i: number) => words.length + 1 + (said.has(i) ? 0 : 1);
  for (let i = words.length - 1; i >= 0; i--) {
    for (let j = pieces.length - 1; j >= 0; j--) {
      const n = span(i, j);
      const skip = Math.max(best[i][j + 1], best[i + 1][j]);
      const match = n ? worth(i) + best[i + 1][j + n] : 0;
      if (n && match >= skip) take[i][j] = n;
      best[i][j] = Math.max(skip, match);
    }
  }
  const found: number[] = [];
  for (let i = 0, j = 0; i < words.length && j < pieces.length; ) {
    if (take[i][j]) {
      found.push(i);
      j += take[i][j];
      i++;
    } else if (best[i][j + 1] >= best[i + 1][j]) j++;
    else i++;
  }
  return found;
}

/** Whether a word of the line can be tapped to be said on its own: one a try missed that still has points to earn (LYR-596) */
export const saysAlone = (word: SayLineWord, said: boolean, tries: number, practice: boolean): boolean =>
  !practice && tries > 0 && !said && word.earn === 'points';

/** "in 3 h" or "in 40 min": how long a resting word's Speaking still rests */
export function restsIn(until: number, now: number): string {
  const minutes = Math.max(1, Math.ceil((until - now) / 60000));
  return minutes < 60 ? `in ${minutes} min` : `in ${Math.ceil(minutes / 60)} h`;
}
