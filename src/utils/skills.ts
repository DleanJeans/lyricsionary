import { languageKey } from '../constants/languages';
import type { MasteryLevel } from '../types';

/**
 * What a saved word is known for, each tested by its own quiz types: understanding it (Meaning),
 * knowing it by ear (Listening), spelling it (Writing) and saying it (Speaking). A word works
 * through them in this order: Meaning from the start, Listening once Meaning is 25%, Writing and Speaking once
 * Meaning is 50%.
 */
export type Skill = 'meaning' | 'listening' | 'writing' | 'speaking';
export const SKILLS: Skill[] = ['meaning', 'listening', 'writing', 'speaking'];
export const SKILL_NAMES: Record<Skill, string> = { meaning: 'Meaning', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
export const SKILL_ICONS: Record<Skill, string> = { meaning: 'book-outline', listening: 'ear-outline', writing: 'pencil-outline', speaking: 'mic-outline' };

/** The easy version of a quiz gives some help (options, the translation, the recording); the hard one none */
export type Version = 'easy' | 'hard';

/** What a word must have for a quiz type to be asked: a lyric line with it, its IPA, a recording, or Speaking on */
type Need = 'line' | 'ipa' | 'audio' | 'speak';

export interface SkillType {
  /** The quiz type's id, as quizTypeId in reviewQuiz.ts gives it */
  id: string;
  /** The name shown, the same for both versions of a pair, e.g. "Type in the blank" */
  name: string;
  version: Version;
  /** The skills a right answer counts toward; the first is the one it belongs to, which must be unlocked to ask it */
  skills: Skill[];
  needs: Need[];
  /** Counts when answered but isn't asked by Review or listed as one the word can take, e.g. Dictate in Learn */
  bonus?: boolean;
}

/** Every quiz type, in pairs where both versions exist, the easy one first */
export const SKILL_TYPES: SkillType[] = [
  { id: 'meaning', name: 'Pick the meaning', version: 'easy', skills: ['meaning'], needs: [] },
  { id: 'lyric', name: 'Fill in the blank', version: 'easy', skills: ['meaning'], needs: ['line'] },
  { id: 'lyric-blind', name: 'Fill in the blank', version: 'hard', skills: ['meaning'], needs: ['line'] },
  { id: 'meaning-listen', name: 'Meaning from audio', version: 'easy', skills: ['listening', 'meaning'], needs: ['audio'] },
  { id: 'lyric-listen', name: 'Hear the word', version: 'easy', skills: ['listening'], needs: ['audio'] },
  { id: 'lyric-listen-typed', name: 'Hear the word', version: 'hard', skills: ['listening', 'writing'], needs: ['audio'] },
  { id: 'meaning-ipa', name: 'Meaning from IPA', version: 'hard', skills: ['meaning'], needs: ['ipa'] },
  { id: 'say-word', name: 'Say the word', version: 'easy', skills: ['speaking'], needs: ['speak'] },
  { id: 'say-word-blind', name: 'Say the word', version: 'hard', skills: ['speaking'], needs: ['speak'] },
  { id: 'lyric-typed', name: 'Type in the blank', version: 'easy', skills: ['writing', 'meaning'], needs: ['line'] },
  { id: 'lyric-typed-blind', name: 'Type in the blank', version: 'hard', skills: ['writing', 'meaning'], needs: ['line'] },
  { id: 'say-gap', name: 'Say the missing word', version: 'easy', skills: ['speaking', 'meaning'], needs: ['line', 'speak'] },
  { id: 'say-gap-blind', name: 'Say the missing word', version: 'hard', skills: ['speaking', 'meaning'], needs: ['line', 'speak'] },
  { id: 'lyric-ipa', name: 'Spell from IPA', version: 'easy', skills: ['writing'], needs: ['ipa'] },
  // Learn's Rebuild the line: each saved word put in place without a slip
  { id: 'rebuild', name: 'Rebuild the line', version: 'easy', skills: ['meaning'], needs: ['line'], bonus: true },
  { id: 'dictate', name: 'Dictate', version: 'hard', skills: ['listening', 'writing'], needs: ['line'], bonus: true },
  // Whole-line typing (lineTyping.ts): each saved word in the line counts toward these skills on its own (afterLineAnswer)
  { id: 'line-listen', name: 'Listen and type the line', version: 'hard', skills: ['writing', 'listening'], needs: ['line'], bonus: true },
  { id: 'line-translate', name: 'Translate and type the line', version: 'hard', skills: ['writing', 'meaning'], needs: ['line'], bonus: true },
  // Learn's Write mode: a saved word written right in your own sentence counts toward Writing, even before Meaning is full
  { id: 'write-sentence', name: 'Write a sentence', version: 'easy', skills: ['writing'], needs: [], bonus: true },
];

export const skillType = (id: string | undefined) => (id ? SKILL_TYPES.find((t) => t.id === id) : undefined);

/** The rows of the word page's quiz types table: one per name, with its easy and hard type ids */
export const SKILL_TYPE_ROWS: { name: string; easy?: string; hard?: string; skills: Skill[] }[] = (() => {
  const rows: { name: string; easy?: string; hard?: string; skills: Skill[] }[] = [];
  for (const t of SKILL_TYPES) {
    if (t.bonus) continue;
    let row = rows.find((r) => r.name === t.name);
    if (!row) rows.push((row = { name: t.name, skills: [] }));
    row[t.version] = t.id;
    for (const s of t.skills) if (!row.skills.includes(s)) row.skills.push(s);
  }
  return rows;
})();

/** A quiz type's last result for a word: right ticks it off, so it isn't asked again until a refresh */
export interface TypeResult {
  correct: boolean;
  at: number;
}

/** Credit carried over from the old levels, in 25-point units per skill: easy ones fill only the first half */
export type SkillCarry = Partial<Record<Skill, { easy?: number; hard?: number }>>;

/** When a word at 100% is asked one of its hard types again, and how many refreshes it has passed */
export interface Refresh {
  next: number;
  step: number;
}

/** What scoring reads from a word */
export interface SkillWord {
  language: string;
  pronunciation?: string;
  contexts?: { context?: string }[];
  audio?: unknown[];
  quizTypes?: Record<string, TypeResult>;
  skillCarry?: SkillCarry;
  refresh?: Refresh;
}

export const TYPE_POINTS = 25;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Days to a word's first refresh after it reaches 100%; each one passed doubles it */
export const REFRESH_DAYS = 30;

// Languages Speaking is switched off for (languageKey), set by the store from its saved setting
let speakingOff = new Set<string>();
export const setSpeakingOff = (languages: string[]) => {
  speakingOff = new Set(languages.map(languageKey));
};
export const isSpeakingOn = (language: string) => !speakingOff.has(languageKey(language));

/** What the word has for quizzes to be made from */
function hasNeed(word: SkillWord, need: Need): boolean {
  switch (need) {
    case 'line':
      return !!word.contexts?.some((c) => c.context?.trim());
    case 'ipa':
      return !!word.pronunciation?.trim();
    case 'audio':
      return !!word.audio?.length;
    case 'speak':
      return isSpeakingOn(word.language);
  }
}

/** The quiz types the word can be asked (not bonus ones) */
export const availableTypes = (word: SkillWord): SkillType[] => SKILL_TYPES.filter((t) => !t.bonus && t.needs.every((n) => hasNeed(word, n)));

/** Whether the skill goes into the word's score: Listening only with a recording, Speaking only when it's on */
export function countsSkill(word: SkillWord, skill: Skill): boolean {
  if (skill === 'listening') return hasNeed(word, 'audio');
  if (skill === 'speaking') return isSpeakingOn(word.language);
  return true;
}

/** Points from units: easy ones fill up to 50, hard ones either half, 100 at most */
const unitPoints = (easy: number, hard: number) => Math.min(100, Math.min(50, easy * TYPE_POINTS) + hard * TYPE_POINTS);

/**
 * The skill's points out of 100: 25 for each of its quiz types answered right, easy ones only up to
 * 50, scaled up when the word can take fewer types than that (no line, no IPA), so the types it can
 * take are enough. Null when the word can't be scored on it at all.
 */
export function skillPoints(word: SkillWord, skill: Skill): number | null {
  const carryEasy = word.skillCarry?.[skill]?.easy ?? 0;
  const carryHard = word.skillCarry?.[skill]?.hard ?? 0;
  let easy = 0;
  let hard = 0;
  for (const [id, result] of Object.entries(word.quizTypes ?? {})) {
    const type = skillType(id);
    if (!result.correct || !type?.skills.includes(skill)) continue;
    if (type.version === 'easy') easy++;
    else hard++;
  }
  const carried = unitPoints(carryEasy, carryHard);
  const earned = unitPoints(carryEasy + easy, carryHard + hard);
  // Full marks come from the skill's own types; shared types it also gets count toward it as a faster route
  const types = availableTypes(word).filter((t) => t.skills[0] === skill);
  const possible = unitPoints(types.filter((t) => t.version === 'easy').length, types.filter((t) => t.version === 'hard').length);
  if (possible === 0) return earned > 0 ? earned : null;
  // Every type the word can take is right: full, however few there are
  if (unitPoints(easy, hard) >= possible) return 100;
  if (possible <= carried) return carried;
  // The carried part counts as it is; what's earned on top is scaled to what's left to earn
  return Math.min(100, Math.round(carried + ((earned - carried) * (100 - carried)) / (possible - carried)));
}

/** Each skill's points, for the skills that go into the word's score */
export function skillScores(word: SkillWord): Partial<Record<Skill, number>> {
  const result: Partial<Record<Skill, number>> = {};
  for (const skill of SKILLS) {
    if (!countsSkill(word, skill)) continue;
    const points = skillPoints(word, skill);
    if (points !== null) result[skill] = points;
  }
  return result;
}

/** The word's score, 0 to 100: the average of its skills */
export function wordScore(word: SkillWord): number {
  const scores = Object.values(skillScores(word));
  if (!scores.length) return 0;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/** The old level a score stands for, so its colors and filters keep working: under 25, under 50, under 100, 100 */
/** The score range each band covers: the words that used to be Seen, Recognized, Recalled and Known */
export const LEVEL_RANGES: Record<MasteryLevel, string> = { Seen: '0–24%', Recognized: '25–49%', Recalled: '50–99%', Known: '100%' };
/** The score a hand-set level stands for, in history lines */
export const LEVEL_SCORE: Record<MasteryLevel, string> = { Seen: '0%', Recognized: '25%', Recalled: '50%', Known: '100%' };

export const scoreLevel = (score: number): MasteryLevel =>
  score >= 100 ? 'Known' : score >= 50 ? 'Recalled' : score >= 25 ? 'Recognized' : 'Seen';

/** Meaning points a skill's quiz types wait for before they are asked */
export const UNLOCK_MEANING: Record<Skill, number> = { meaning: 0, listening: 25, writing: 50, speaking: 50 };

/** Whether the skill's quiz types are asked yet: Listening waits for Meaning 25%, Writing and Speaking for 50% */
export function isUnlocked(word: SkillWord, skill: Skill): boolean {
  if (skill === 'meaning') return true;
  return (skillPoints(word, 'meaning') ?? 100) >= UNLOCK_MEANING[skill];
}

export const localDayOf = (time: number) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** The skills that already had a hard type ticked off today, since each counts one hard answer a day */
function hardSkillsToday(word: SkillWord, now: number): Set<Skill> {
  const today = localDayOf(now);
  const skills = new Set<Skill>();
  for (const [id, result] of Object.entries(word.quizTypes ?? {})) {
    const type = skillType(id);
    if (type?.version === 'hard' && result.correct && localDayOf(result.at) === today) type.skills.forEach((s) => skills.add(s));
  }
  return skills;
}

/** Whether the word is at 100% and its refresh has come */
export const isRefreshDue = (word: SkillWord, now: number) => !!word.refresh && now >= word.refresh.next && wordScore(word) >= 100;

/**
 * The quiz types Review can ask the word now, best first: the earliest skill in the order that
 * isn't full, easy types first while it's under 50, ones answered wrong before ones not asked yet.
 * A refresh asks one of the word's hard types instead. Empty when nothing can count now.
 */
export function askableTypes(word: SkillWord, now: number, only?: readonly Skill[]): SkillType[] {
  const all = availableTypes(word);
  // The review picker's skill filter: only the types that belong to a ticked skill
  const types = only ? all.filter((t) => only.includes(t.skills[0])) : all;
  if (isRefreshDue(word, now)) {
    const hard = types.filter((t) => t.version === 'hard');
    const ticked = hard.filter((t) => word.quizTypes?.[t.id]?.correct);
    return ticked.length ? ticked : hard;
  }
  const scores = skillScores(word);
  const open = types.filter(isOpenType(word, now, scores));
  const rank = (t: SkillType) => {
    const skill = t.skills[0];
    const easyFirst = (scores[skill] ?? 0) < 50 ? (t.version === 'easy' ? 0 : 1) : t.version === 'hard' ? 0 : 1;
    const wrongFirst = word.quizTypes?.[t.id] ? 0 : 1;
    return SKILLS.indexOf(skill) * 4 + easyFirst * 2 + wrongFirst;
  };
  return open.sort((a, b) => rank(a) - rank(b));
}

/** Whether a type can count now (askableTypes' test for a word that isn't due a refresh) */
function isOpenType(word: SkillWord, now: number, scores: Partial<Record<Skill, number>>): (t: SkillType) => boolean {
  const doneToday = hardSkillsToday(word, now);
  return (t) => {
    const skill = t.skills[0];
    if (!isUnlocked(word, skill) || (scores[skill] ?? 0) >= 100 || word.quizTypes?.[t.id]?.correct) return false;
    if (t.version === 'hard' && t.skills.some((s) => doneToday.has(s))) return false;
    // An easy quiz adds nothing once every skill it counts toward is at 50, so the hard version is asked instead
    if (t.version === 'easy' && t.skills.every((s) => (scores[s] ?? 0) >= 50)) return false;
    return true;
  };
}

/** One bit per skill, in SKILLS order, so a set of skills is a number from 0 to 15 */
export const skillMask = (skills: readonly Skill[]): number => skills.reduce((m, s) => m | (1 << SKILLS.indexOf(s)), 0);

/**
 * The skills Review could ask the word about now, as a skillMask: askableTypes(word, now, only) has a type
 * exactly when only shares a skill with this. Worked out once per word, so ticking skills in the review
 * picker only compares numbers instead of going through every saved word's quiz types again.
 */
export function askableSkillMask(word: SkillWord, now: number): number {
  const all = availableTypes(word);
  const types = isRefreshDue(word, now) ? all.filter((t) => t.version === 'hard') : all.filter(isOpenType(word, now, skillScores(word)));
  return skillMask(types.map((t) => t.skills[0]));
}

/** When a skill could next count: tomorrow when only hard types are left and they counted today */
export function nextAskableAt(word: SkillWord, now: number): number | null {
  if (askableTypes(word, now).length) return now;
  if (wordScore(word) >= 100) return word.refresh?.next ?? null;
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  return askableTypes(word, tomorrow.getTime()).length ? tomorrow.getTime() : null;
}

/**
 * The word's quiz type results and refresh after an answer. Right ticks the type off; wrong marks it
 * to be asked again. A hinted answer ticks nothing off, and on a type already ticked off (a refresh)
 * it takes the tick away, like a wrong one. A miss on a refresh also takes a carried hard unit away
 * from each skill the type counts toward, so a word carried over at 100% drops too.
 */
export function afterTypeAnswer(
  word: SkillWord,
  typeId: string | undefined,
  correct: boolean,
  hinted: boolean,
  now: number
): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  const type = skillType(typeId);
  const unchanged = { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: word.refresh };
  if (!type || !typeId) return unchanged;
  const refreshing = isRefreshDue(word, now);
  const before = word.quizTypes?.[typeId];
  const right = correct && !hinted;
  let quizTypes = word.quizTypes;
  if (right) quizTypes = { ...quizTypes, [typeId]: { correct: true, at: now } };
  else if (!correct || before?.correct || refreshing) quizTypes = { ...quizTypes, [typeId]: { correct: false, at: now } };
  else if (hinted && !before) return unchanged;
  let skillCarry = word.skillCarry;
  if (refreshing && !right) {
    skillCarry = { ...skillCarry };
    for (const s of type.skills) {
      const carry = skillCarry[s];
      if (carry?.hard) skillCarry[s] = { ...carry, hard: Math.max(0, carry.hard - 1) };
    }
  }
  const after: SkillWord = { ...word, quizTypes, skillCarry };
  const full = wordScore(after) >= 100;
  let refresh = word.refresh;
  if (refreshing && right) refresh = { step: (refresh?.step ?? 0) + 1, next: now + REFRESH_DAYS * DAY_MS * 2 ** ((refresh?.step ?? 0) + 1) };
  else if (full && (!refresh || wordScore(word) < 100)) refresh = { step: refresh?.step ?? 0, next: now + REFRESH_DAYS * DAY_MS * 2 ** (refresh?.step ?? 0) };
  return { quizTypes, skillCarry, refresh };
}

/**
 * The quiz type a whole-line answer ticks off for the skill: the word's next one not ticked yet that
 * counts toward it, its own types first, easy ones while the skill is under 50, and no hard one when
 * the skill already had one today. Locked skills count too, since the line asks them anyway.
 */
function nextTypeFor(word: SkillWord, skill: Skill, now: number): SkillType | undefined {
  const points = skillPoints(word, skill) ?? 0;
  if (points >= 100) return undefined;
  const doneToday = hardSkillsToday(word, now);
  // Easy types add nothing once a skill is at 50
  const open = availableTypes(word).filter(
    (t) =>
      t.skills.includes(skill) &&
      !word.quizTypes?.[t.id]?.correct &&
      (t.version === 'hard' ? !t.skills.some((s) => doneToday.has(s)) : points < 50)
  );
  const rank = (t: SkillType) =>
    (t.skills[0] === skill ? 0 : 4) + ((points < 50 ? t.version === 'easy' : t.version === 'hard') ? 0 : 2) + (word.quizTypes?.[t.id] ? 0 : 1);
  return open.sort((a, b) => rank(a) - rank(b))[0];
}

/** The type ticked off last that counts toward the skill, which a wrong whole-line answer takes away */
function lastTickedFor(word: SkillWord, skill: Skill): string | undefined {
  return Object.entries(word.quizTypes ?? {})
    .filter(([id, r]) => r.correct && !!skillType(id)?.skills.includes(skill))
    .sort((a, b) => b[1].at - a[1].at)[0]?.[0];
}

/**
 * A saved word's result in a whole-line typing quiz (line-listen, line-translate): right ticks off
 * its next quiz type for each skill the line counts toward, as if it had been asked that one; wrong
 * takes the last tick away from each (or a step of carried points), so the word loses points there
 */
export function afterLineAnswer(word: SkillWord, lineTypeId: string, correct: boolean, now: number): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  const type = skillType(lineTypeId);
  let w: SkillWord = word;
  const used: string[] = [];
  for (const skill of type?.skills ?? []) {
    // A type ticked off (or taken away) for one skill that counts toward this one too is its change
    if (used.some((id) => skillType(id)?.skills.includes(skill))) continue;
    const id = correct ? nextTypeFor(w, skill, now)?.id : lastTickedFor(w, skill);
    if (id) used.push(id);
    if (id) w = { ...w, ...afterTypeAnswer(w, id, correct, false, now) };
    else if (!correct) {
      // Nothing ticked off: the points carried over from its old level go down a step instead
      const carry = w.skillCarry?.[skill];
      if (carry?.hard) w = { ...w, skillCarry: { ...w.skillCarry, [skill]: { ...carry, hard: Math.max(0, carry.hard - 1) } } };
      else if (carry?.easy) w = { ...w, skillCarry: { ...w.skillCarry, [skill]: { ...carry, easy: Math.max(0, carry.easy - 1) } } };
    }
  }
  return { quizTypes: w.quizTypes, skillCarry: w.skillCarry, refresh: w.refresh };
}

/**
 * A word missed a second time, in a review's Once more round: its last tick for each skill of the
 * missed quiz type is taken away (or a step of carried points), so it loses points. Right answers there stay practice.
 */
export function afterRetryMiss(word: SkillWord, typeId: string, now: number): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  return afterLineAnswer(word, typeId, false, now);
}

/** The Fill in the blank quiz types whose right answer also gives the line's other saved words a little Meaning */
export const LINE_BOOST_TYPES = ['lyric', 'lyric-blind'];
/** Meaning points a word gets from a right Fill in the blank answer on another word in its line */
export const LINE_MEANING_BOOST = 10;

/**
 * A saved word's Meaning after another word in its line was filled in right: a small part of a quiz
 * type (LINE_MEANING_BOOST points), kept as carried credit: the easy half up to 50, the hard half past it. Nothing changes for a word whose Meaning is already full.
 */
export function afterLineBoost(word: SkillWord, now: number): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  const unchanged = { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: word.refresh };
  const points = skillPoints(word, 'meaning') ?? 0;
  if (points >= 100) return unchanged;
  const units = LINE_MEANING_BOOST / TYPE_POINTS;
  const carry = word.skillCarry?.meaning ?? {};
  // What fits under 50 goes into the easy half, the rest into the hard half
  const easy = Math.min(units, Math.max(0, (50 - points) / TYPE_POINTS));
  const hard = units - easy;
  const meaning = { ...carry };
  if (easy > 0) meaning.easy = (carry.easy ?? 0) + easy;
  if (hard > 0) meaning.hard = (carry.hard ?? 0) + hard;
  const skillCarry: SkillCarry = { ...word.skillCarry, meaning };
  const after: SkillWord = { ...word, skillCarry };
  let refresh = word.refresh;
  if (wordScore(after) >= 100 && wordScore(word) < 100) refresh = { step: refresh?.step ?? 0, next: now + REFRESH_DAYS * DAY_MS * 2 ** (refresh?.step ?? 0) };
  return { quizTypes: word.quizTypes, skillCarry, refresh };
}

/**
 * Credit for a word saved before skills, or set to a level by hand, from its old level and streak,
 * so it keeps its level's color: Recognized has every skill a quarter full (25%), Recalled every skill
 * half full (50%), Known every skill full (100%).
 */
export function carryFromLevel(level: MasteryLevel | undefined, streak = 0): SkillCarry {
  const all = (easy: number, hard: number): SkillCarry => Object.fromEntries(SKILLS.map((s) => [s, { easy, hard }]));
  switch (level) {
    case 'Known':
      return all(2, 2);
    case 'Recalled':
      return all(2, 0);
    case 'Recognized':
      return all(1, 0);
    default:
      return streak >= 1 ? { meaning: { easy: 1, hard: 0 } } : {};
  }
}

/**
 * A word set to a level by hand: Seen starts it over, the others carry that level's credit over
 * (carryFromLevel), Known also starting its refreshes
 */
export function skillsForLevel(word: SkillWord, level: MasteryLevel, now: number): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  if (level === 'Seen') return { quizTypes: undefined, skillCarry: undefined, refresh: undefined };
  return {
    quizTypes: word.quizTypes,
    skillCarry: carryFromLevel(level),
    refresh: level === 'Known' ? { step: 0, next: now + REFRESH_DAYS * DAY_MS } : undefined,
  };
}

/**
 * A word's level buttons (0/25/50/100%) pressed while only some skills are chosen in the sidebar:
 * just those skills are set to the level's credit (carryFromLevel), and the quiz types counting
 * toward them that would put them above lose their tick. The other skills stay as they are.
 */
export function skillsForChosenSkills(word: SkillWord, level: MasteryLevel, chosen: Skill[], now: number): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  const credit = carryFromLevel(level);
  const skillCarry: SkillCarry = { ...word.skillCarry };
  for (const skill of chosen) skillCarry[skill] = credit[skill] ?? { easy: 0, hard: 0 };
  const quizTypes = Object.fromEntries(
    Object.entries(word.quizTypes ?? {}).filter(([id]) => {
      const type = skillType(id);
      if (!type || level === 'Known' || !type.skills.some((s) => chosen.includes(s))) return true;
      return level === 'Recalled' && type.version === 'easy';
    })
  );
  const full = wordScore({ ...word, quizTypes, skillCarry }) >= 100;
  return { quizTypes, skillCarry, refresh: full ? word.refresh ?? { step: 0, next: now + REFRESH_DAYS * DAY_MS } : undefined };
}

/** What a skill can be set to by hand on the word page */
export type SkillSetting = 0 | 50 | 100;
export const SKILL_SETTINGS: SkillSetting[] = [0, 50, 100];

/**
 * One skill set by hand to empty, half (Easy) or full: its carried credit is set to that, and the
 * quiz types counting toward it that would put it above lose their tick, so they're asked again
 */
export function skillsForSetting(word: SkillWord, skill: Skill, value: SkillSetting, now: number): Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh'> {
  const skillCarry: SkillCarry = { ...word.skillCarry, [skill]: value === 100 ? { easy: 2, hard: 2 } : value === 50 ? { easy: 2, hard: 0 } : { easy: 0, hard: 0 } };
  const quizTypes = Object.fromEntries(
    Object.entries(word.quizTypes ?? {}).filter(([id]) => {
      const type = skillType(id);
      if (value === 100 || !type?.skills.includes(skill)) return true;
      return value === 50 && type.version === 'easy';
    })
  );
  const next = { ...word, quizTypes, skillCarry };
  const full = wordScore(next) >= 100;
  return { quizTypes, skillCarry, refresh: full ? word.refresh ?? { step: 0, next: now + REFRESH_DAYS * DAY_MS } : undefined };
}

/**
 * A word saved before skills, moved over once: its old level carried over (carryFromLevel), its
 * answers since quiz types were saved (2026-11-27) replayed, and a word at 100% given a refresh,
 * spread over the next month (`spread`, 0 to 1) so they don't all come back on the same day
 */
export function migrateToSkills<W extends SkillWord & { masteryLevel?: MasteryLevel; quiz?: { streak?: number; lastAnsweredAt?: number }; history?: { at: number; type?: string; correct?: boolean; hinted?: boolean }[] }>(
  word: W,
  now: number,
  spread: number
): W {
  let w: W = { ...word, skillCarry: carryFromLevel(word.masteryLevel, word.quiz?.streak ?? 0) };
  for (const event of word.history ?? []) {
    if (!event.type || event.correct === undefined) continue;
    w = { ...w, ...afterTypeAnswer(w, event.type, event.correct, !!event.hinted, event.at) };
  }
  if (wordScore(w) >= 100) {
    const last = word.quiz?.lastAnsweredAt ?? now;
    w = { ...w, refresh: { step: 0, next: Math.max(last + REFRESH_DAYS * DAY_MS, now + Math.round(spread * REFRESH_DAYS) * DAY_MS) } };
  } else w = { ...w, refresh: undefined };
  return { ...w, masteryLevel: scoreLevel(wordScore(w)) };
}
