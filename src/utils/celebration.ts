import { skillScores, SKILLS, wordScore, type Skill, type SkillWord } from './skills';

/**
 * The celebrations when an answer takes a skill, or the whole word, to 100% (LYR-430): which ones play,
 * their timing, and their moves as keyframes. Every moving piece is only a transform and an opacity on one
 * shared clock, so the UI thread (the compositor on web) plays them with nothing to do in JavaScript.
 */

/** Where the points came from: the answer itself, saying the word after it, or saying its whole line */
export type CelebrationOrigin = 'answer' | 'said' | 'line';

export interface Celebration {
  /** The skills that got to 100%, in the app's order */
  skills: Skill[];
  /** The word got there too */
  word: boolean;
  /** The word's score before, which its chip keeps until the skills have flown into the word */
  from: number;
}

/** What to celebrate between two states of a word, or null. Points set by hand are the caller's to leave out. */
export function celebrationFor(before: SkillWord, after: SkillWord): Celebration | null {
  const was = skillScores(before);
  const now = skillScores(after);
  const skills = SKILLS.filter((s) => (now[s] ?? 0) >= 100 && (was[s] ?? 0) < 100);
  const from = wordScore(before);
  // A word only getting back what a missed refresh took isn't at a new 100%
  const word = wordScore(after) >= 100 && from < 100 && !before.refresh?.missed;
  return skills.length || word ? { skills, word, from } : null;
}

/** Whether the celebrated points are still there: Don't count takes them away, and the celebration with them */
export const stillEarned = (c: Celebration, word: SkillWord): boolean => {
  const now = skillScores(word);
  return c.skills.every((s) => (now[s] ?? 0) >= 100) && (!c.word || wordScore(word) >= 100);
};

/** What the skills' art writes out on the stage */
export interface StageWords {
  /** The word itself, written by the pencil and said by the mic */
  text?: string;
  /** The meaning that rises out of the book */
  meaning?: string;
}

/** The meaning the book tells, unless the answer was about another one */
export const stageMeaning = (entry: { contexts?: { definition?: string }[]; definitions?: { text: string }[] }): string | undefined =>
  entry.contexts?.find((c) => c.definition?.trim())?.definition ?? entry.definitions?.[0]?.text;

/** The least a skill has on the stage, and how much later each next one starts (ms) */
export const STAGE_MS = 1230;
export const STAGE_STAGGER_MS = 170;
/** The icon going back to its place once its skill is done */
export const STAGE_BACK_MS = 240;
/** The skills flying into the word, up to its letters lighting up */
export const FLY_MS = 850;
/** The word's own celebration after that */
export const WORD_MS = 1750;

/** A skill's art starts this long after the skill does */
export const ART_MS = 230;
/** The art's writing, from its start: when the first letter sets off, how far apart they are and how long each takes */
export const BOOK_LETTERS = { at: 140, each: 55, takes: 430 };
export const BUBBLE_LETTERS = { at: 420, each: 45, takes: 240 };
/** When a text too long to take apart has arrived in one piece, and when the pencil's line is done */
const BOOK_BLOCK_MS = 560;
const BUBBLE_BLOCK_MS = 480;
export const PENCIL_MS = 950;
/** Longer meanings aren't written out at all */
export const MAX_MEANING = 48;
/** Time to read what was written before it goes: a little, and more for each letter */
export const HOLD_MS = 100;
export const READ_MS = 35;

/** The longest text each of these widths and font sizes can take apart into letters, or null */
export const bookLetters = (text: string) => (fitSize(text, 98, 24) ? lettersOf(text) : null);
export const bubbleLetters = (word: string) => (fitSize(word, 92, 18) ? lettersOf(word) : null);

/** A skill's time on the stage: long enough to write its text out and read it (LYR-430) */
export function skillStageMs(skill: Skill, { text = '', meaning }: StageWords): number {
  const written = skill === 'meaning' ? shortMeaning(meaning) : skill === 'listening' ? '' : text;
  if (!written || (skill === 'meaning' && written.length > MAX_MEANING)) return STAGE_MS;
  const spell = (letters: string[] | null, { at, each, takes }: typeof BOOK_LETTERS, block: number) => (letters ? at + (letters.length - 1) * each + takes : block);
  const done = skill === 'meaning' ? spell(bookLetters(written), BOOK_LETTERS, BOOK_BLOCK_MS) : skill === 'speaking' ? spell(bubbleLetters(written), BUBBLE_LETTERS, BUBBLE_BLOCK_MS) : PENCIL_MS;
  return Math.max(STAGE_MS, ART_MS + done + HOLD_MS + [...written].length * READ_MS);
}

/** When each part ends, from the start of the stage */
export function celebrationTimes(c: Pick<Celebration, 'skills' | 'word'> & StageWords, stage = true) {
  // Three or four skills at once show their icons only, with nothing to write
  const time = (skill: Skill) => (c.skills.length > 2 ? STAGE_MS : skillStageMs(skill, c));
  const stageEnd = stage && c.skills.length ? Math.max(...c.skills.map((skill, i) => i * STAGE_STAGGER_MS + time(skill))) : 0;
  const hit = stageEnd + FLY_MS;
  return { stageEnd, hit, end: c.word ? hit + WORD_MS : stageEnd + STAGE_BACK_MS };
}

/** Where a piece is at a moment. What's left out is at rest: no offset, full size, not turned, opaque */
export interface Pose {
  x?: number;
  y?: number;
  /** Degrees */
  r?: number;
  s?: number;
  sx?: number;
  sy?: number;
  o?: number;
  /** A page's turn, in degrees */
  turn?: number;
}

/**
 * A piece's whole life as CSS keyframes over the celebration's `total` ms: [when, pose, the curve to the next one].
 * All pieces of a celebration run for the same time from the same start, so none needs a timer of its own.
 */
export function track(total: number, poses: [at: number, pose: Pose, easing?: unknown][]) {
  const uses = (key: keyof Pose) => poses.some(([, p]) => p[key] !== undefined);
  const scales = uses('s') || uses('sx') || uses('sy');
  const block = (pose: Pose) => {
    // The same list of transforms in each keyframe, so they're blended one by one, never as matrices
    const transform: object[] = [];
    if (uses('turn')) transform.push({ perspective: 120 });
    if (uses('x')) transform.push({ translateX: pose.x ?? 0 });
    if (uses('y')) transform.push({ translateY: pose.y ?? 0 });
    if (uses('r')) transform.push({ rotate: `${pose.r ?? 0}deg` });
    if (uses('turn')) transform.push({ rotateY: `${pose.turn ?? 0}deg` });
    if (scales) transform.push({ scaleX: (pose.s ?? 1) * (pose.sx ?? 1) }, { scaleY: (pose.s ?? 1) * (pose.sy ?? 1) });
    return { ...(uses('o') ? { opacity: pose.o ?? 1 } : {}), ...(transform.length ? { transform } : {}) };
  };
  const frames: Record<string, object> = {};
  const put = (at: number, pose: Pose, easing: unknown = 'ease-out') => {
    const percent = Math.round(Math.max(0, Math.min(1, at / total)) * 100000) / 1000;
    frames[`${percent}%`] = { ...block(pose), animationTimingFunction: easing };
  };
  put(0, poses[0][1]);
  for (const [at, pose, easing] of poses) put(at, pose, easing);
  put(total, poses[poses.length - 1][1]);
  return { animationName: frames, animationDuration: total, animationTimingFunction: 'linear' as const, animationFillMode: 'both' as const };
}

/**
 * How a piece is drawn until its keyframes take over: a slow phone puts all the pieces on screen first and starts them
 * one after another, so the ones that come in later flashed where they stand (LYR-580)
 */
export const restingStyle = (poses: [at: number, pose: Pose, easing?: unknown][]) => (poses[0][1].o === 0 ? { opacity: 0 } : undefined);

// Letters that stand on their own, so a word can be taken apart: Latin, Greek, Cyrillic, kana, CJK and Hangul
const STANDALONE = /^[\u0020-\u024F\u0370-\u052F\u1E00-\u1FFF\u2010-\u2027\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]$/;
const MARK = /^[\u0300-\u036F]$/;
/** More letters than this move as one piece, so a long phrase doesn't add dozens of moving parts */
export const MAX_LETTERS = 12;

/** The word's letters, each with its accents, or null when it should move as one piece (long, or a joined-up script) */
export function lettersOf(text: string): string[] | null {
  const letters: string[] = [];
  for (const char of text) {
    if (MARK.test(char) && letters.length) letters[letters.length - 1] += char;
    else if (STANDALONE.test(char)) letters.push(char);
    else return null;
  }
  return letters.length && letters.length <= MAX_LETTERS ? letters : null;
}

/** About how wide a letter is, as a share of the font size: near enough to place the pencil and the letters' paths */
const letterWidth = (c: string) =>
  /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(c) ? 1 : /[iljtfrI.,'’ ]/.test(c) ? 0.33 : /[mwMW]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.68 : 0.57;
export const textWidth = (text: string, size: number) => [...text].reduce((sum, c) => sum + letterWidth(c), 0) * size;

/** The font size, from `size` down to `least`, at which the text fits `max` on one line; 0 when it doesn't even then */
export function fitSize(text: string, max: number, size: number, least = 13): number {
  const fitted = Math.floor(Math.min(size, (max / Math.max(1, textWidth(text, 1)))));
  return fitted >= least ? fitted : 0;
}

/** The short form of a meaning for the stage: its first sense, without what's in brackets */
export const shortMeaning = (meaning: string | undefined) =>
  (meaning ?? '').replace(/\([^)]*\)/g, ' ').split(/[,;/]/).map((s) => s.trim().replace(/\s+/g, ' ')).find(Boolean) ?? '';

export interface ConfettiPiece {
  /** 0 to 1 across the width it falls over */
  to: number;
  /** How far up it's thrown */
  up: number;
  spin: number;
  size: number;
  dot: boolean;
  delay: number;
  life: number;
  color: number;
}

/** Few enough to stay smooth on a phone */
export const CONFETTI = 24;

/** The confetti, spread evenly over the width with a little chance in it */
export const confetti = (random: () => number = Math.random, count = CONFETTI): ConfettiPiece[] =>
  Array.from({ length: count }, (_, i) => ({
    to: (i + random()) / count,
    up: 135 + random() * 225,
    spin: (random() * 2 - 1) * 540,
    size: 5 + random() * 3,
    dot: i % 4 === 0,
    delay: random() * 90,
    life: 1300 + random() * 250,
    color: (i * 5) % 6,
  }));

/** A piece's fall from where it was thrown, `dx` to the side, as six straight steps along a curve */
export function fallPoses(piece: ConfettiPiece, dx: number, start: number): [number, Pose, unknown?][] {
  const steps = 6;
  const poses: [number, Pose, unknown?][] = [[Math.max(0, start + piece.delay - 1), { x: 0, y: 0, r: 0, o: 0 }, 'linear']];
  for (let k = 0; k <= steps; k++) {
    const p = k / steps;
    poses.push([start + piece.delay + piece.life * p, { x: dx * p * (1.35 - 0.35 * p), y: -piece.up * 1.25 * p + 430 * p * p, r: piece.spin * p, o: p < 0.72 ? 1 : (1 - p) / 0.28 }, 'linear']);
  }
  return poses;
}
