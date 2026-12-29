import { canHear, voicesVersion } from './voiceAvailable';
import { languageKey } from '../constants/languages';
import { startOfDay } from './days';
import type { MasteryLevel } from '../types';
import { meaningKey } from './wordMeanings';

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

/** What a word must have for a quiz type to be asked: a lyric line with it, its IPA, a recording, Speaking on, or a language still below A1 */
type Need = 'line' | 'meaning' | 'ipa' | 'audio' | 'speak' | 'belowA1';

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
  /** Earns points like any other, but full marks never wait for it, so adding it took nothing off a word's score */
  extra?: boolean;
  /** An easy type that still adds its points once the skill is at 50, where the others stop */
  pastHalf?: boolean;
}

/** Every quiz type, in pairs where both versions exist, the easy one first */
export const SKILL_TYPES: SkillType[] = [
  { id: 'meaning', name: 'Pick the meaning', version: 'easy', skills: ['meaning'], needs: [] },
  // Below A1 only (LYR-592): the meaning alone is shown. It counts past 50, so a word a quick answer took there is still asked it
  { id: 'word-pick', name: 'Pick the word', version: 'easy', skills: ['meaning'], needs: ['meaning', 'belowA1'], extra: true, pastHalf: true },
  { id: 'lyric', name: 'Fill in the blank', version: 'easy', skills: ['meaning'], needs: ['line'] },
  { id: 'lyric-blind', name: 'Fill in the blank', version: 'hard', skills: ['meaning'], needs: ['line'] },
  { id: 'meaning-listen', name: 'Meaning from audio', version: 'easy', skills: ['listening', 'meaning'], needs: ['audio'] },
  { id: 'lyric-listen', name: 'Hear the word', version: 'easy', skills: ['listening'], needs: ['audio'] },
  { id: 'lyric-listen-typed', name: 'Hear the word', version: 'hard', skills: ['listening', 'writing'], needs: ['audio'] },
  { id: 'meaning-ipa', name: 'Meaning from IPA', version: 'hard', skills: ['meaning'], needs: ['ipa'] },
  { id: 'say-word', name: 'Say the word', version: 'easy', skills: ['speaking'], needs: ['speak'] },
  { id: 'say-word-blind', name: 'Say the word', version: 'hard', skills: ['speaking'], needs: ['speak'] },
  { id: 'meaning-typed', name: 'Type the word', version: 'hard', skills: ['writing', 'meaning'], needs: ['meaning'], extra: true },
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
  // Learn's Say the line (LYR-211): each saved word said right in a whole line ticks off its next Speaking type
  { id: 'line-say', name: 'Say the line', version: 'easy', skills: ['speaking'], needs: ['line', 'speak'], bonus: true },
  // Learn's Write mode: a saved word written right in your own sentence counts toward Writing, even before Meaning is full
  { id: 'write-sentence', name: 'Write a sentence', version: 'easy', skills: ['writing'], needs: [], bonus: true },
];

const typesById = new Map(SKILL_TYPES.map((t) => [t.id, t]));
export const skillType = (id: string | undefined) => (id ? typesById.get(id) : undefined);

/** Whether the type's points stop at 50 in a skill */
const stopsAtHalf = (type: SkillType) => type.version === 'easy' && !type.pastHalf;

/** The Meaning quizzes that ask a word by itself, which a language below A1 is asked before any other (LYR-592) */
export const WORD_ALONE_TYPES: readonly string[] = ['meaning', 'word-pick'];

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
  /**
   * A right answer that took hints keeps part of the type's points (LYR-201): 25 less 5 for each hint. The
   * type isn't ticked off (correct stays false), so it's asked again until a clean answer fills it to 25.
   */
  points?: number;
  /** Skills this tick no longer counts for, after a second miss in Once more (LYR-120); its other skills keep it */
  dropped?: Skill[];
}

/** Whether the type is ticked off: answered right, and still counting for its main skill */
export const isTicked = (typeId: string, result: TypeResult | undefined): boolean => {
  const main = skillType(typeId)?.skills[0];
  return !!result?.correct && !(main && result.dropped?.includes(main));
};

/** Points a hinted right answer keeps on its quiz type (LYR-201): 5 off the 25 for each hint, 0 once none are left */
export const HINT_COST = 5;
export const hintedTypePoints = (hints: number) => Math.max(0, TYPE_POINTS - HINT_COST * hints);

/** What hints cost in every other quiz (LYR-208): one flat 15 off the 25, however many hints (Show translation, Highlight, Hear it) are taken */
export const QUIZ_HINT_COST = 15;
export const quizHintedPoints = (hints: number) => (hints > 0 ? TYPE_POINTS - QUIZ_HINT_COST : TYPE_POINTS);

/** The share of the type's 25 points the result holds: 1 when ticked off, the part a hinted answer kept, else 0 */
export const typeUnits = (result: TypeResult | undefined): number =>
  !result ? 0 : result.correct ? 1 : Math.max(0, Math.min(TYPE_POINTS, result.points ?? 0)) / TYPE_POINTS;

/** Credit carried over from the old levels, in 25-point units per skill: easy ones fill only the first half */
export type SkillCarry = Partial<Record<Skill, { easy?: number; hard?: number }>>;

/** When a word at 100% is asked one of its hard types again, and how many refreshes it has passed */
export interface Refresh {
  next: number;
  step: number;
  /** The last check was missed (LYR-280): it's asked again at once, and passing it starts the waits over */
  missed?: boolean;
}

/**
 * One meaning's own Meaning progress (LYR-80): the results of the quiz types that count toward
 * Meaning, asked about that meaning, and its carried credit
 */
export interface SenseSkill {
  quizTypes?: Record<string, TypeResult>;
  carry?: { easy?: number; hard?: number };
}

/** What scoring reads from a word */
export interface SkillWord {
  language: string;
  pronunciation?: string;
  contexts?: { context?: string; definition?: string }[];
  audio?: unknown[];
  quizTypes?: Record<string, TypeResult>;
  skillCarry?: SkillCarry;
  refresh?: Refresh;
  /** When each skill last had a quiz of its own, so a refresh rechecks the one left longest (LYR-280) */
  quiz?: { skillAt?: Partial<Record<Skill, number>>; correct?: number; wrong?: number; lastAnsweredAt?: number };
  /** Quiz answers have a `kind`; level changes by hand don't */
  history?: { kind?: string }[];
  /**
   * A word with two or more meanings: each meaning's Meaning progress, by its meaningKey. Listening,
   * Writing and Speaking stay the word's own (quizTypes), since sound and spelling are the same for every meaning.
   */
  senses?: Record<string, SenseSkill>;
}

/** What an answer or a hand-set level changes on a word */
export type SkillChanges = Pick<SkillWord, 'quizTypes' | 'skillCarry' | 'refresh' | 'senses'>;

export const TYPE_POINTS = 25;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Days to a word's first refresh after it reaches 100%; each one passed doubles it */
export const REFRESH_DAYS = 30;

// Languages Speaking is switched off for (languageKey), set by the store from its saved setting
let speakingOff = new Set<string>();
/** Counts the changes to what a language can be asked, so what was worked out before one isn't used */
let languageChanges = 0;
export const setSpeakingOff = (languages: string[]) => {
  speakingOff = new Set(languages.map(languageKey));
  languageChanges++;
};
// Languages whose Meaning is still below A1 (languageKey), set by the store from the saved words (cefr.ts languagesBelowA1)
let belowA1: ReadonlySet<string> = new Set();
export const setBelowA1 = (languages: ReadonlySet<string>) => {
  if (languages.size === belowA1.size && [...languages].every((l) => belowA1.has(l))) return;
  belowA1 = languages;
  languageChanges++;
};
/** Whether the language is below A1, where a line says little as most of its other words aren't known either (LYR-592) */
export const isBelowA1 = (language: string) => belowA1.has(languageKey(language));
export const isSpeakingOn = (language: string) => !speakingOff.has(languageKey(language));

/** What the word has for quizzes to be made from */
function hasNeed(word: SkillWord, need: Need): boolean {
  switch (need) {
    case 'line':
      return !!word.contexts?.some((c) => c.context?.trim());
    case 'meaning':
      return !!word.contexts?.some((c) => c.definition?.trim());
    case 'ipa':
      return !!word.pronunciation?.trim();
    case 'audio':
      return canHear(word);
    case 'speak':
      return isSpeakingOn(word.language);
    case 'belowA1':
      return isBelowA1(word.language);
  }
}

/** The quiz types the word can be asked (not bonus ones) */
export const availableTypes = (word: SkillWord): readonly SkillType[] => typesFor(word).types;

// What's due is asked of every saved word again after each answer, and what a word can be asked only depends on which
// of the needs it has, so the types are picked out once for each set of needs (LYR-515)
const NEEDS: readonly Need[] = ['line', 'meaning', 'ipa', 'audio', 'speak', 'belowA1'];
const typesByNeeds = new Map<number, { types: readonly SkillType[]; possible: Record<Skill, number> }>();
function typesFor(word: SkillWord) {
  const has = NEEDS.reduce((mask, need, i) => (hasNeed(word, need) ? mask | (1 << i) : mask), 0);
  let found = typesByNeeds.get(has);
  if (!found) {
    const types = SKILL_TYPES.filter((t) => !t.bonus && t.needs.every((n) => has & (1 << NEEDS.indexOf(n))));
    // Full marks come from the skill's own types; shared types it also gets count toward it as a faster route
    const possible = Object.fromEntries(
      SKILLS.map((skill) => {
        const own = types.filter((t) => t.skills[0] === skill && !t.extra);
        return [skill, unitPoints(own.filter((t) => t.version === 'easy').length, own.filter((t) => t.version === 'hard').length)];
      })
    ) as Record<Skill, number>;
    typesByNeeds.set(has, (found = { types, possible }));
  }
  return found;
}

/** Whether the skill goes into the word's score: Listening only with a recording or a voice, Speaking only when it's on */
export function countsSkill(word: SkillWord, skill: Skill): boolean {
  if (skill === 'listening') return hasNeed(word, 'audio');
  if (skill === 'speaking') return isSpeakingOn(word.language);
  return true;
}

// The store makes a new object of a word that changes, so what's worked out from the others is kept: going through
// every saved word's quiz types again after each answer took a second or more on an older phone (LYR-515). The device's
// voices, Speaking being switched off and the language getting to A1 change it too
interface KeptScores {
  setup: number;
  parts: unknown[];
  points: Partial<Record<Skill, number | null>>;
  askable?: { day: string; refreshed: boolean; mask: number };
}
const SCORED_PARTS = ['quizTypes', 'skillCarry', 'senses', 'refresh', 'contexts', 'pronunciation', 'audio', 'language', 'quiz', 'history'] as const satisfies readonly (keyof SkillWord)[];
const keptScores = new WeakMap<SkillWord, KeptScores>();
function keptFor(word: SkillWord): KeptScores {
  const setup = voicesVersion() * 1000 + languageChanges;
  let kept = keptScores.get(word);
  if (!kept || kept.setup !== setup || !SCORED_PARTS.every((part, i) => kept!.parts[i] === word[part])) {
    kept = { setup, parts: SCORED_PARTS.map((part) => word[part]), points: {} };
    keptScores.set(word, kept);
  }
  return kept;
}

/** Points from units: easy ones fill up to 50, hard ones either half, 100 at most */
const unitPoints = (easy: number, hard: number) => Math.min(100, Math.min(50, easy * TYPE_POINTS) + hard * TYPE_POINTS);

/**
 * The skill's points out of 100: 25 for each of its quiz types answered right, easy ones only up to
 * 50, scaled up when the word can take fewer types than that (no line, no IPA), so the types it can
 * take are enough. Null when the word can't be scored on it at all.
 */
export function skillPoints(word: SkillWord, skill: Skill): number | null {
  const { points } = keptFor(word);
  let found = points[skill];
  if (found === undefined) points[skill] = found = findSkillPoints(word, skill);
  return found;
}

function findSkillPoints(word: SkillWord, skill: Skill): number | null {
  // A word with several meanings: Meaning is the average of its meanings' own bars (LYR-80)
  if (skill === 'meaning' && hasSenses(word)) {
    const keys = meaningKeys(word);
    return Math.round(keys.reduce((sum, key) => sum + sensePoints(word, key), 0) / keys.length);
  }
  return singlePoints(word, skill);
}

/** skillPoints for a word scored as one meaning */
function singlePoints(word: SkillWord, skill: Skill): number | null {
  const carryEasy = word.skillCarry?.[skill]?.easy ?? 0;
  const carryHard = word.skillCarry?.[skill]?.hard ?? 0;
  let easy = 0;
  let hard = 0;
  for (const [id, result] of Object.entries(word.quizTypes ?? {})) {
    const type = skillType(id);
    const units = typeUnits(result);
    if (!units || !type?.skills.includes(skill) || result.dropped?.includes(skill)) continue;
    if (stopsAtHalf(type)) easy += units;
    else hard += units;
  }
  const carried = unitPoints(carryEasy, carryHard);
  const earned = unitPoints(carryEasy + easy, carryHard + hard);
  const possible = typesFor(word).possible[skill];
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

/** Whether only an extra type gives the word this skill, e.g. Writing from Type the word on a word with no line or IPA */
const onlyExtra = (word: SkillWord, skill: Skill) => {
  const own = availableTypes(word).filter((t) => t.skills[0] === skill);
  return own.length > 0 && own.every((t) => t.extra);
};

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** The word's score, 0 to 100: the average of its skills */
export function wordScore(word: SkillWord): number {
  const scores = Object.entries(skillScores(word)) as [Skill, number][];
  if (!scores.length) return 0;
  // A skill only an extra type gives joins the average once it doesn't pull it down (LYR-297)
  const base = scores.filter(([skill]) => !onlyExtra(word, skill)).map(([, points]) => points);
  const without = base.length ? average(base) : 0;
  return Math.round(average(scores.filter(([skill, points]) => !onlyExtra(word, skill) || points >= without).map(([, points]) => points)));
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
  // A word with several meanings goes by the one known best, so a new meaning never locks a skill again
  const meaning = hasSenses(word) ? Math.max(...meaningKeys(word).map((key) => sensePoints(word, key))) : singlePoints(word, 'meaning') ?? 100;
  return meaning >= UNLOCK_MEANING[skill];
}

// ---- Meanings (LYR-80): a word with two or more meanings has a Meaning bar for each ----

/** Whether a quiz type's right answer counts toward Meaning */
const countsMeaning = (id: string) => !!skillType(id)?.skills.includes('meaning');

/** The results of the quiz types that count toward Meaning */
const meaningTicks = (quizTypes: Record<string, TypeResult> | undefined) => {
  const ticks = Object.entries(quizTypes ?? {}).filter(([id]) => countsMeaning(id));
  return ticks.length ? Object.fromEntries(ticks) : undefined;
};

/** The word's meanings (meaningKey of its contexts' definitions), in the order they were saved */
export function meaningKeys(word: SkillWord): string[] {
  const keys: string[] = [];
  for (const c of word.contexts ?? []) {
    const key = meaningKey(c.definition);
    if (key && !keys.includes(key)) keys.push(key);
  }
  return keys;
}

/** Whether Meaning is scored per meaning: two or more meanings, or meanings that already have their own progress */
export const hasSenses = (word: SkillWord) => {
  const count = meaningKeys(word).length;
  return count >= 2 || (count > 0 && !!word.senses);
};

/**
 * A meaning's progress. Until any meaning has its own, the first meaning has the word's own Meaning
 * progress (a word that just got its second meaning) and the others none yet.
 */
function senseRecord(word: SkillWord, key: string): SenseSkill | undefined {
  if (word.senses) return word.senses[key];
  if (key !== meaningKeys(word)[0]) return undefined;
  return { quizTypes: meaningTicks(word.quizTypes), carry: word.skillCarry?.meaning };
}

/**
 * The word as one meaning sees it, for scoring that meaning's Meaning: only that meaning's lines,
 * and its own results and carried credit
 */
export function senseWord(word: SkillWord, key: string): SkillWord {
  const record = senseRecord(word, key);
  return {
    language: word.language,
    pronunciation: word.pronunciation,
    audio: word.audio,
    contexts: (word.contexts ?? []).filter((c) => meaningKey(c.definition) === key),
    quizTypes: record?.quizTypes,
    skillCarry: record?.carry ? { meaning: record.carry } : undefined,
  };
}

/** A meaning's Meaning points, 0 to 100 */
export const sensePoints = (word: SkillWord, key: string) => singlePoints(senseWord(word, key), 'meaning') ?? 0;

/** Each meaning's Meaning points, in the order the meanings were saved; empty for a word scored as one meaning */
export const meaningScores = (word: SkillWord): { key: string; points: number }[] =>
  hasSenses(word) ? meaningKeys(word).map((key) => ({ key, points: sensePoints(word, key) })) : [];

/** When the meaning was last answered right */
const lastRightAt = (word: SkillWord, key: string) =>
  Math.max(0, ...Object.values(senseRecord(word, key)?.quizTypes ?? {}).filter((r) => r.correct).map((r) => r.at));

/**
 * The meaning Review asks about next: the one with the least Meaning, the one practised longest ago
 * on a tie (so a word at 100% refreshes its meanings in turn). Undefined for a word with one meaning.
 */
export function targetMeaning(word: SkillWord): string | undefined {
  const scores = meaningScores(word);
  if (!scores.length) return undefined;
  return scores.reduce((best, s) => (s.points < best.points || (s.points === best.points && lastRightAt(word, s.key) < lastRightAt(word, best.key)) ? s : best)).key;
}

/** The meanings with the least Meaning, any of which Review may ask about next; empty for a word with one meaning */
export function weakestMeanings(word: SkillWord): string[] {
  const scores = meaningScores(word);
  const least = Math.min(...scores.map((s) => s.points));
  return scores.filter((s) => s.points === least).map((s) => s.key);
}

/** The meaning an answer about `definition` counts for: that one when the word has it, else the one Review would ask */
export function meaningFor(word: SkillWord, definition?: string): string | undefined {
  if (!hasSenses(word)) return undefined;
  const key = meaningKey(definition);
  return key && meaningKeys(word).includes(key) ? key : targetMeaning(word);
}

/**
 * The meaning an answer asked about, kept in the word's history (LYR-279): `definition` when it's one of
 * several, else for a type counting toward Meaning the one it counted for. None for a word with one.
 */
export function askedMeaningKey(word: SkillWord, typeId: string | undefined, definition?: string): string | undefined {
  if (!hasSenses(word)) return undefined;
  const key = meaningKey(definition);
  if (key && meaningKeys(word).includes(key)) return key;
  return typeId && countsMeaning(typeId) ? targetMeaning(word) : undefined;
}

/** The definition the word was saved with in a lyric line, so what the line gives goes to that meaning */
export const definitionInLine = (contexts: { context?: string; definition?: string }[] | undefined, line: string) => {
  const wanted = line.trim();
  if (!wanted) return undefined;
  return contexts?.find((c) => c.definition?.trim() && c.context?.trim() && (c.context.trim() === wanted || c.context.includes(wanted)))?.definition;
};

/** Every meaning's record, the first one's taken from the word's own Meaning progress when none has one yet */
function allSenses(word: SkillWord): Record<string, SenseSkill> {
  if (word.senses) return word.senses;
  const result: Record<string, SenseSkill> = {};
  for (const key of meaningKeys(word)) {
    const record = senseRecord(word, key);
    if (record) result[key] = record;
  }
  return result;
}

/** What a meaning keeps from its word as one meaning sees it */
const toRecord = (w: SkillWord): SenseSkill => {
  const record: SenseSkill = {};
  if (w.quizTypes && Object.keys(w.quizTypes).length) record.quizTypes = w.quizTypes;
  if (w.skillCarry?.meaning) record.carry = w.skillCarry.meaning;
  return record;
};

/** The word's meanings' records with one of them changed */
function withSense(word: SkillWord, key: string, change: (sense: SkillWord) => Pick<SkillWord, 'quizTypes' | 'skillCarry'>): Record<string, SenseSkill> {
  const sense = senseWord(word, key);
  return { ...allSenses(word), [key]: toRecord({ ...sense, ...change(sense) }) };
}

/**
 * Splits a word's Meaning into one per meaning, once, when the update comes: every meaning it has
 * gets the word's Meaning progress so far, so no word drops. Meanings saved later start at 0.
 */
export function splitSenses<W extends SkillWord>(word: W): W {
  if (word.senses || meaningKeys(word).length < 2) return word;
  const record: SenseSkill = { quizTypes: meaningTicks(word.quizTypes), carry: word.skillCarry?.meaning };
  return { ...word, senses: Object.fromEntries(meaningKeys(word).map((key) => [key, record])) };
}

/**
 * The meaning whose definition was edited: when one meaning went away and one came that has no
 * record, the new one is the old one renamed (e.g. a typo fixed). A word's only meaning changed for
 * another is always the same one renamed.
 */
export function renamedMeaning(before: SkillWord, after: SkillWord): { from: string; to: string } | undefined {
  const senses = after.senses;
  const was = meaningKeys(before);
  const now = meaningKeys(after);
  if (was.length === 1 && now.length === 1 && was[0] !== now[0] && (!senses || senses[was[0]])) return { from: was[0], to: now[0] };
  const gone = was.filter((k) => !now.includes(k) && (!senses || senses[k]));
  const added = now.filter((k) => !was.includes(k) && !senses?.[k]);
  return gone.length === 1 && added.length === 1 ? { from: gone[0], to: added[0] } : undefined;
}

/** The meanings' records after a definition was edited: the renamed one keeps its progress */
export function rekeySenses(before: SkillWord, after: SkillWord): Record<string, SenseSkill> | undefined {
  const senses = after.senses;
  const renamed = senses && renamedMeaning(before, after);
  if (!renamed) return senses;
  const { [renamed.from]: moved, ...rest } = senses;
  return { ...rest, [renamed.to]: moved };
}

export const localDayOf = (time: number) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** The local day of a time and when it starts and ends, kept for the time asked last: a list is gone through with one time */
let lastDay: { time: number; day: string; start: number; end: number } | null = null;
function dayOf(time: number) {
  if (lastDay?.time !== time) {
    const start = startOfDay(time);
    // The next midnight, also on a day a clock change makes 23 or 25 hours long
    lastDay = { time, day: localDayOf(time), start, end: startOfDay(start + 36 * 60 * 60 * 1000) };
  }
  return lastDay;
}

/** The skills that already had a hard type ticked off today, since each counts one hard answer a day */
function hardSkillsToday(word: SkillWord, now: number): Set<Skill> {
  const { start, end } = dayOf(now);
  const skills = new Set<Skill>();
  for (const [id, result] of Object.entries(word.quizTypes ?? {})) {
    const type = skillType(id);
    if (type?.version === 'hard' && result.correct && result.at >= start && result.at < end) type.skills.forEach((s) => skills.add(s));
  }
  return skills;
}

const hasQuizHistory = (word: SkillWord) =>
  !!(word.quiz?.lastAnsweredAt || word.quiz?.correct || word.quiz?.wrong) ||
  Object.keys(word.quizTypes ?? {}).length > 0 ||
  !!word.history?.some((e) => e.kind);

/**
 * A word at 100% that was never quizzed: it was set there by hand (LYR-310). It counts as marked known:
 * left off the Words screen, listed in the CEFR sheet's "Marked known", and never asked in Review.
 * The saved word itself is kept, with its meaning and lines.
 */
export const isMarkedKnown = (word: SkillWord) => !hasQuizHistory(word) && wordScore(word) >= 100;

/** Whether the word is at 100% and its refresh has come */
export const isRefreshDue = (word: SkillWord, now: number) => !!word.refresh && now >= word.refresh.next && wordScore(word) >= 100 && hasQuizHistory(word);

/** A missed refresh: due again at once, and back to the first wait once it's passed (LYR-280) */
const missedRefresh = (now: number): Refresh => ({ step: 0, next: now, missed: true });

/** When the skill was last tested: by a quiz of its own, or by any quiz type that counts toward it */
const lastTestedAt = (word: SkillWord, skill: Skill) =>
  Object.entries(word.quizTypes ?? {}).reduce((last, [id, r]) => (skillType(id)?.skills.includes(skill) ? Math.max(last, r.at) : last), word.quiz?.skillAt?.[skill] ?? 0);

/** The types a refresh picks from: the hard ones, or all of them for a word that can take no hard one */
const refreshTypes = (all: readonly SkillType[]) => {
  const hard = all.filter((t) => t.version === 'hard');
  return hard.length ? hard : all;
};

/**
 * A refresh's order (LYR-280): first the types testing the skill left longest, of those the ones
 * testing two skills, then the type answered longest ago
 */
function byLongestUntested(word: SkillWord, types: SkillType[]): SkillType[] {
  const oldest = (t: SkillType) => Math.min(...t.skills.map((s) => lastTestedAt(word, s)));
  const answeredAt = (t: SkillType) => word.quizTypes?.[t.id]?.at ?? 0;
  return [...types].sort((a, b) => oldest(a) - oldest(b) || b.skills.length - a.skills.length || answeredAt(a) - answeredAt(b));
}

/**
 * The quiz types Review can ask the word now, best first: the earliest skill in the order that
 * isn't full, easy types first while it's under 50, ones answered wrong before ones not asked yet.
 * A refresh asks one of the word's hard types instead, rotating through the skills. Empty when nothing can count now.
 */
export function askableTypes(word: SkillWord, now: number, only?: readonly Skill[]): SkillType[] {
  const all = availableTypes(word);
  // The review picker's skill filter: only the types that belong to a ticked skill
  const types = only ? all.filter((t) => only.includes(t.skills[0])) : all;
  if (isRefreshDue(word, now)) return byLongestUntested(word, refreshTypes(all).filter((t) => types.includes(t)));
  return openTypes(word, now, types)
    .sort((a, b) => a.rank - b.rank)
    .map((o) => o.type);
}

/**
 * The types that can count now (not a refresh), each with its place in askableTypes' order. A word
 * with several meanings is asked Meaning's own types about the meaning Review asks next (targetMeaning),
 * with that meaning's results; its other types go by the word's own. Below A1 the quizzes asking the word
 * by itself come first and the ones needing its line last, after every other skill's (LYR-592).
 */
function openTypes(word: SkillWord, now: number, types: readonly SkillType[]): { type: SkillType; rank: number }[] {
  const scores = skillScores(word);
  const doneToday = hardSkillsToday(word, now);
  const beginner = isBelowA1(word.language);
  const ranked = (w: SkillWord, s: Partial<Record<Skill, number>>) => (t: SkillType) => {
    const skill = t.skills[0];
    const easyFirst = (s[skill] ?? 0) < 50 ? (t.version === 'easy' ? 0 : 1) : t.version === 'hard' ? 0 : 1;
    const wrongFirst = w.quizTypes?.[t.id] ? 0 : 1;
    if (beginner && WORD_ALONE_TYPES.includes(t.id)) return { type: t, rank: wrongFirst - 2 };
    const lineLast = beginner && t.needs.includes('line') ? SKILLS.length * 4 : 0;
    return { type: t, rank: lineLast + SKILLS.indexOf(skill) * 4 + easyFirst * 2 + wrongFirst };
  };
  const key = targetMeaning(word);
  if (!key) return types.filter(isOpenType(word, scores, doneToday)).map(ranked(word, scores));
  const sense = senseWord(word, key);
  const senseScores = { ...scores, meaning: sensePoints(word, key) };
  const wanted = new Set(types.map((t) => t.id));
  // The meaning's own types: Fill in the blank only when that meaning has a line
  const senseTypes = availableTypes(sense).filter((t) => t.skills[0] === 'meaning' && wanted.has(t.id));
  return [
    ...types.filter((t) => t.skills[0] !== 'meaning').filter(isOpenType(word, scores, doneToday)).map(ranked(word, scores)),
    ...senseTypes.filter(isOpenType(sense, senseScores, doneToday)).map(ranked(sense, senseScores)),
  ];
}

/** Whether a type can count now (askableTypes' test for a word that isn't due a refresh) */
function isOpenType(word: SkillWord, scores: Partial<Record<Skill, number>>, doneToday: Set<Skill>): (t: SkillType) => boolean {
  const unlocked: Partial<Record<Skill, boolean>> = {};
  return (t) => {
    const skill = t.skills[0];
    if (!(unlocked[skill] ??= isUnlocked(word, skill)) || (scores[skill] ?? 0) >= 100 || isTicked(t.id, word.quizTypes?.[t.id])) return false;
    if (t.version === 'hard' && t.skills.some((s) => doneToday.has(s))) return false;
    // An easy quiz adds nothing once every skill it counts toward is at 50, so the hard version is asked instead
    if (stopsAtHalf(t) && t.skills.every((s) => (scores[s] ?? 0) >= 50)) return false;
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
  // It only changes by itself with the day (a hard answer a day) and once a refresh comes
  const { day } = dayOf(now);
  const refreshed = !!word.refresh && now >= word.refresh.next;
  const kept = keptFor(word);
  if (kept.askable?.day !== day || kept.askable.refreshed !== refreshed) kept.askable = { day, refreshed, mask: findAskableMask(word, now) };
  return kept.askable.mask;
}

function findAskableMask(word: SkillWord, now: number): number {
  const all = availableTypes(word);
  const types = isRefreshDue(word, now) ? refreshTypes(all) : openTypes(word, now, all).map((o) => o.type);
  return skillMask(types.map((t) => t.skills[0]));
}

/** When a skill could next count: tomorrow when only hard types are left and they counted today */
export function nextAskableAt(word: SkillWord, now: number): number | null {
  if (askableTypes(word, now).length) return now;
  if (wordScore(word) >= 100) return hasQuizHistory(word) ? word.refresh?.next ?? null : null;
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  return askableTypes(word, tomorrow.getTime()).length ? tomorrow.getTime() : null;
}

/**
 * The type's result and carried credit after an answer on a word scored as one meaning, or null when
 * nothing changes (a hinted answer on a type never asked)
 */
function typeTick(word: SkillWord, type: SkillType, typeId: string, correct: boolean, hinted: boolean, now: number, refreshing: boolean, hintPoints = 0): Pick<SkillWord, 'quizTypes' | 'skillCarry'> | null {
  const before = word.quizTypes?.[typeId];
  const right = correct && !hinted;
  // A hinted right answer that keeps points (LYR-201): the type holds them, or more if it held more already
  const kept = correct && hinted && hintPoints > 0 ? Math.min(TYPE_POINTS - 1, hintPoints) : 0;
  let quizTypes = word.quizTypes;
  // Its other skills still hold the tick, so only a clean right answer may replace it (LYR-120)
  if (before?.dropped && !right) return null;
  if (right) quizTypes = { ...quizTypes, [typeId]: { correct: true, at: now } };
  else if (kept) {
    const held = before && !before.correct ? before.points ?? 0 : 0;
    quizTypes = { ...quizTypes, [typeId]: { correct: false, at: now, points: Math.max(kept, held) } };
  }
  else if (!correct || before?.correct || refreshing) quizTypes = { ...quizTypes, [typeId]: { correct: false, at: now } };
  else if (hinted && !before) return null;
  // A hinted answer that kept nothing leaves a type's earlier partial points as they were
  else if (hinted) return null;
  let skillCarry = word.skillCarry;
  if (refreshing && !right) {
    skillCarry = { ...skillCarry };
    for (const s of type.skills) {
      const carry = skillCarry[s];
      if (carry?.hard) skillCarry[s] = { ...carry, hard: Math.max(0, carry.hard - 1) };
    }
  }
  return { quizTypes, skillCarry };
}

/** The refresh after a change: a passed refresh doubles the wait (back to the first one if it was missed before), and a word that just got to 100% gets its first */
function nextRefresh(before: SkillWord, after: SkillWord, refreshing: boolean, right: boolean, now: number): Refresh | undefined {
  let refresh = before.refresh;
  if (refreshing && right) {
    const step = refresh?.missed ? 0 : (refresh?.step ?? 0) + 1;
    refresh = { step, next: now + REFRESH_DAYS * DAY_MS * 2 ** step };
  } else if (wordScore(after) >= 100 && (!refresh || wordScore(before) < 100)) refresh = { step: refresh?.step ?? 0, next: now + REFRESH_DAYS * DAY_MS * 2 ** (refresh?.step ?? 0) };
  return refresh;
}

/** afterTypeAnswer on the word's own results, and on one meaning's (`key`) when given */
function typeAnswer(word: SkillWord, typeId: string | undefined, correct: boolean, hinted: boolean, now: number, key?: string, hintPoints = 0): SkillChanges {
  const type = skillType(typeId);
  const unchanged = { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: word.refresh, senses: word.senses };
  if (!type || !typeId) return unchanged;
  const refreshing = isRefreshDue(word, now);
  const ticks = typeTick(word, type, typeId, correct, hinted, now, refreshing, hintPoints);
  if (!ticks) return unchanged;
  // The word's own results keep every type, since Listening, Writing and Speaking and a hard answer a day go by them
  const senses = key ? withSense(word, key, (s) => typeTick(s, type, typeId, correct, hinted, now, refreshing, hintPoints) ?? s) : word.senses;
  const refresh = refreshing && !correct ? missedRefresh(now) : nextRefresh(word, { ...word, ...ticks, senses }, refreshing, correct && !hinted, now);
  return { ...ticks, senses, refresh };
}

/**
 * The word's quiz type results and refresh after an answer. Right ticks the type off; wrong marks it
 * to be asked again. A hinted answer ticks nothing off, and on a type already ticked off (a refresh)
 * it takes the tick away, like a wrong one, unless it keeps `hintPoints` (LYR-201: 25 less 5 a hint),
 * which the type then holds instead. A miss on a refresh also takes a carried hard unit away
 * from each skill the type counts toward, so a word carried over at 100% drops too. On a word with
 * several meanings, a type that counts toward Meaning also counts for the meaning asked (`definition`,
 * else the one Review asks next).
 */
export function afterTypeAnswer(word: SkillWord, typeId: string | undefined, correct: boolean, hinted: boolean, now: number, definition?: string, hintPoints = 0): SkillChanges {
  const key = typeId && countsMeaning(typeId) ? meaningFor(word, definition) : undefined;
  return typeAnswer(word, typeId, correct, hinted, now, key, hintPoints);
}

/**
 * The points a right answer to the quiz type would add to the word, over every skill it counts toward
 * (LYR-620): 25 for each, less what hints take, and 0 where the type has nothing more to give
 */
export function answerGain(word: SkillWord, typeId: string | undefined, hints: number, hintPoints: number, now: number, definition?: string): number {
  const after = { ...word, ...afterTypeAnswer(word, typeId, true, hints > 0, now, definition, hintPoints) };
  return Math.round(SKILLS.filter((s) => countsSkill(word, s)).reduce((sum, s) => sum + Math.max(0, (skillPoints(after, s) ?? 0) - (skillPoints(word, s) ?? 0)), 0));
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
      !isTicked(t.id, word.quizTypes?.[t.id]) &&
      (t.version === 'hard' ? !t.skills.some((s) => doneToday.has(s)) : points < 50 || !stopsAtHalf(t))
  );
  const rank = (t: SkillType) =>
    (t.skills[0] === skill ? 0 : 4) + ((points < 50 ? t.version === 'easy' : t.version === 'hard') ? 0 : 2) + (word.quizTypes?.[t.id] ? 0 : 1);
  return open.sort((a, b) => rank(a) - rank(b))[0];
}

/** The type ticked off last that counts toward the skill, which a wrong whole-line answer takes away */
function lastTickedFor(word: SkillWord, skill: Skill): string | undefined {
  return Object.entries(word.quizTypes ?? {})
    .filter(([id, r]) => r.correct && !r.dropped?.includes(skill) && !!skillType(id)?.skills.includes(skill))
    .sort((a, b) => b[1].at - a[1].at)[0]?.[0];
}

/**
 * One skill's change in a whole-line answer: right ticks off the word's next type for it, wrong takes
 * the last tick away (or a step of carried points). `id` is the type changed, or the one to change.
 */
function lineStep(w: SkillWord, skill: Skill, correct: boolean, now: number, id?: string): { word: SkillWord; id?: string } {
  const typeId = id ?? (correct ? nextTypeFor(w, skill, now)?.id : lastTickedFor(w, skill));
  if (typeId) return { word: { ...w, ...typeAnswer(w, typeId, correct, false, now) }, id: typeId };
  if (correct) return { word: w };
  // Nothing ticked off: the points carried over from its old level go down a step instead
  const carry = w.skillCarry?.[skill];
  if (carry?.hard) return { word: { ...w, skillCarry: { ...w.skillCarry, [skill]: { ...carry, hard: Math.max(0, carry.hard - 1) } } } };
  if (carry?.easy) return { word: { ...w, skillCarry: { ...w.skillCarry, [skill]: { ...carry, easy: Math.max(0, carry.easy - 1) } } } };
  return { word: w };
}

/**
 * A saved word's result in a whole-line typing quiz (line-listen, line-translate): right ticks off
 * its next quiz type for each skill the line counts toward, as if it had been asked that one; wrong
 * takes the last tick away from each (or a step of carried points), so the word loses points there.
 * On a word with several meanings, Meaning's change goes to the meaning the line uses (`definition`).
 */
export function afterLineAnswer(word: SkillWord, lineTypeId: string, correct: boolean, now: number, definition?: string): SkillChanges {
  const type = skillType(lineTypeId);
  const key = type?.skills.includes('meaning') ? meaningFor(word, definition) : undefined;
  let w: SkillWord = word;
  const used: string[] = [];
  for (const skill of type?.skills ?? []) {
    // A meaning's own Meaning is changed below, on that meaning
    if (key && skill === 'meaning') continue;
    // A type ticked off (or taken away) for one skill that counts toward this one too is its change
    if (used.some((id) => skillType(id)?.skills.includes(skill))) continue;
    const step = lineStep(w, skill, correct, now);
    w = step.word;
    if (step.id) used.push(step.id);
  }
  if (key) {
    // A type changed for another skill that also counts toward Meaning is the meaning's change too
    const shared = used.find(countsMeaning);
    const senses = withSense(w, key, (s) => lineStep(s, 'meaning', correct, now, shared).word);
    const after = { ...w, senses };
    w = { ...after, refresh: nextRefresh(word, after, false, false, now) };
  }
  // A missed refresh counts even when the miss only took carried points
  const refresh = !correct && isRefreshDue(word, now) ? missedRefresh(now) : w.refresh;
  return { quizTypes: w.quizTypes, skillCarry: w.skillCarry, refresh, senses: w.senses };
}

/**
 * A word missed a second time, in a review's Once more round. Only the quiz type's main skill (the
 * first it lists) loses points, never a secondary one (Type in the blank takes from Writing, not
 * Meaning): the last tick of a type that counts for that skill alone is taken away, or else a step
 * of its carried points, or else (Writing earned only from Type in the blank) the last shared tick of
 * a type whose main skill it is stops counting for it. Right answers there stay practice.
 */
export function afterRetryMiss(word: SkillWord, typeId: string, now: number, definition?: string): SkillChanges {
  const main = skillType(typeId)?.skills[0];
  const unchanged: SkillChanges = { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: word.refresh, senses: word.senses };
  if (!main) return unchanged;
  const id = Object.entries(word.quizTypes ?? {})
    .filter(([tid, r]) => r.correct && skillType(tid)?.skills.length === 1 && skillType(tid)?.skills[0] === main)
    .sort((a, b) => b[1].at - a[1].at)[0]?.[0];
  if (id) {
    const w = { ...word, ...typeAnswer(word, id, false, false, now, main === 'meaning' ? meaningFor(word, definition) : undefined) };
    return { quizTypes: w.quizTypes, skillCarry: w.skillCarry, refresh: w.refresh, senses: w.senses };
  }
  // No tick of its own to take away: the points carried over from its old level go down a step
  const carry = word.skillCarry?.[main];
  const step = carry?.hard ? { hard: Math.max(0, carry.hard - 1) } : carry?.easy ? { easy: Math.max(0, carry.easy - 1) } : undefined;
  let w: SkillWord = carry && step ? { ...word, skillCarry: { ...word.skillCarry, [main]: { ...carry, ...step } } } : word;
  if (!step) {
    const shared = Object.entries(word.quizTypes ?? {})
      .filter(([tid, r]) => r.correct && !r.dropped?.includes(main) && skillType(tid)?.skills[0] === main)
      .sort((a, b) => b[1].at - a[1].at)[0];
    if (shared) w = { ...word, quizTypes: { ...word.quizTypes, [shared[0]]: { ...shared[1], dropped: [...(shared[1].dropped ?? []), main] } } };
  }
  const refresh = isRefreshDue(word, now) ? missedRefresh(now) : w.refresh;
  return { quizTypes: w.quizTypes, skillCarry: w.skillCarry, refresh, senses: w.senses };
}

/** The Fill in the blank quiz types whose right answer also gives the line's other saved words a little Meaning */
export const LINE_BOOST_TYPES = ['lyric', 'lyric-blind'];
/** Meaning points a word gets from a right Fill in the blank answer on another word in its line */
export const LINE_MEANING_BOOST = 10;

/**
 * A saved word's Meaning after another word in its line was filled in right: a small part of a quiz
 * type (LINE_MEANING_BOOST points), kept as carried credit: the easy half up to 50, the hard half past it. Nothing changes for a word whose Meaning is already full.
 */
export function afterLineBoost(word: SkillWord, now: number, definition?: string): SkillChanges {
  const unchanged = { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: word.refresh, senses: word.senses };
  // A word with several meanings: the meaning the line uses gets it
  const key = meaningFor(word, definition);
  const target = key ? senseWord(word, key) : word;
  const skillCarry = boostedCarry(target, 'meaning', LINE_MEANING_BOOST);
  if (!skillCarry) return unchanged;
  const changes = key ? { skillCarry: word.skillCarry, senses: withSense(word, key, () => ({ quizTypes: target.quizTypes, skillCarry })) } : { skillCarry, senses: word.senses };
  const after: SkillWord = { ...word, ...changes };
  let refresh = word.refresh;
  if (wordScore(after) >= 100 && wordScore(word) < 100) refresh = { step: refresh?.step ?? 0, next: now + REFRESH_DAYS * DAY_MS * 2 ** (refresh?.step ?? 0) };
  return { quizTypes: word.quizTypes, ...changes, refresh };
}

/** A word's carried credit with `amount` more points of a skill, or null when the skill is full */
function boostedCarry(word: SkillWord, skill: Skill, amount: number): SkillCarry | null {
  const points = singlePoints(word, skill) ?? 0;
  if (points >= 100) return null;
  const units = amount / TYPE_POINTS;
  const carry = word.skillCarry?.[skill] ?? {};
  // What fits under 50 goes into the easy half, the rest into the hard half
  const easy = Math.min(units, Math.max(0, (50 - points) / TYPE_POINTS));
  const hard = units - easy;
  const next = { ...carry };
  if (easy > 0) next.easy = (carry.easy ?? 0) + easy;
  if (hard > 0) next.hard = (carry.hard ?? 0) + hard;
  return { ...word.skillCarry, [skill]: next };
}

/** Speaking points each saved word of a line gets on top when the whole line is said after a review answer (LYR-374) */
export const SAY_LINE_BONUS = 10;

/** A saved word's Speaking after its whole line was said right (SAY_LINE_BONUS), kept as carried credit; nothing once full or with Speaking off */
export function afterSayBonus(word: SkillWord, now: number): SkillChanges {
  const unchanged = { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: word.refresh, senses: word.senses };
  if (!countsSkill(word, 'speaking')) return unchanged;
  const skillCarry = boostedCarry(word, 'speaking', SAY_LINE_BONUS);
  if (!skillCarry) return unchanged;
  let refresh = word.refresh;
  if (wordScore({ ...word, skillCarry }) >= 100 && wordScore(word) < 100) refresh = { step: refresh?.step ?? 0, next: now + REFRESH_DAYS * DAY_MS * 2 ** (refresh?.step ?? 0) };
  return { ...unchanged, skillCarry, refresh };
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
export function skillsForLevel(word: SkillWord, level: MasteryLevel, now: number): SkillChanges {
  if (level === 'Seen') return { quizTypes: undefined, skillCarry: undefined, refresh: undefined, senses: undefined };
  const credit = carryFromLevel(level);
  return {
    quizTypes: word.quizTypes,
    skillCarry: credit,
    refresh: level === 'Known' ? { step: 0, next: now + REFRESH_DAYS * DAY_MS } : undefined,
    // Every meaning gets the level's Meaning credit
    senses: hasSenses(word) ? eachSense(word, meaningKeys(word), (s) => ({ quizTypes: s.quizTypes, skillCarry: { meaning: credit.meaning } })) : word.senses,
  };
}

/** The word's meanings' records with the given ones changed */
function eachSense(word: SkillWord, keys: string[], change: (sense: SkillWord) => Pick<SkillWord, 'quizTypes' | 'skillCarry'>): Record<string, SenseSkill> {
  let senses = allSenses(word);
  for (const key of keys) senses = withSense({ ...word, senses }, key, change);
  return senses;
}

/** What a skill can be set to by hand on the word page */
export type SkillSetting = 0 | 50 | 100;
export const SKILL_SETTINGS: SkillSetting[] = [0, 50, 100];

/** A skill's carried credit and results set by hand (skillsForSetting), or by a guess (skillsForGuess) */
function setSkill(word: SkillWord, skill: Skill, value: SkillSetting): Pick<SkillWord, 'quizTypes' | 'skillCarry'> {
  const carry = value === 100 ? { easy: 2, hard: 2 } : value === 50 ? { easy: 2, hard: 0 } : { easy: 0, hard: 0 };
  const skillCarry: SkillCarry = { ...word.skillCarry, [skill]: carry };
  const quizTypes = Object.fromEntries(
    Object.entries(word.quizTypes ?? {}).filter(([id]) => {
      const type = skillType(id);
      // A guess is made at 0%, so there are no ticks above what it gives
      if (value === 100 || !type?.skills.includes(skill)) return true;
      return value === 50 && stopsAtHalf(type);
    })
  );
  return { quizTypes, skillCarry };
}

/**
 * One skill set by hand to empty, half (Easy) or full: its carried credit is set to that, and the
 * quiz types counting toward it that would put it above lose their tick, so they're asked again.
 * On a word with several meanings, Meaning is set for one meaning (`meaning`, a meaningKey) or for all.
 */
export function skillsForSetting(word: SkillWord, skill: Skill, value: SkillSetting, now: number, meaning?: string): SkillChanges {
  const several = skill === 'meaning' && hasSenses(word);
  const one = several && meaning && meaningKeys(word).includes(meaning) ? meaning : undefined;
  // One meaning set leaves the word's own results as they are, since other skills share some of them
  const own = one ? { quizTypes: word.quizTypes, skillCarry: word.skillCarry } : setSkill(word, skill, value);
  const senses = several ? eachSense(word, one ? [one] : meaningKeys(word), (s) => setSkill(s, 'meaning', value)) : word.senses;
  const full = wordScore({ ...word, ...own, senses }) >= 100;
  return { ...own, senses, refresh: full ? word.refresh ?? { step: 0, next: now + REFRESH_DAYS * DAY_MS } : undefined };
}

/** Meaning's points for the meaning a guess asks about (`meaning`, a meaningKey, on a word with several) */
export function guessedPoints(word: SkillWord, meaning?: string): number {
  if (meaning && hasSenses(word) && meaningKeys(word).includes(meaning)) return sensePoints(word, meaning);
  return skillPoints(word, 'meaning') ?? 0;
}

/**
 * A new word's meaning guessed right on its card (LYR-335): typed fills Meaning, picked from 4 fills
 * 50%. On a word with several meanings only the one asked about is filled.
 */
export function skillsForGuess(word: SkillWord, value: 50 | 100, now: number, meaning?: string): SkillChanges {
  const several = hasSenses(word);
  const one = several && meaning && meaningKeys(word).includes(meaning) ? meaning : undefined;
  const own = one ? { quizTypes: word.quizTypes, skillCarry: word.skillCarry } : setSkill(word, 'meaning', value);
  const senses = several ? eachSense(word, one ? [one] : meaningKeys(word), (s) => setSkill(s, 'meaning', value)) : word.senses;
  const full = wordScore({ ...word, ...own, senses }) >= 100;
  return { ...own, senses, refresh: full ? word.refresh ?? { step: 0, next: now + REFRESH_DAYS * DAY_MS } : undefined };
}

/** Every skill (and every meaning) set by hand to the same value at once: the score ring's buttons */
export function skillsForAll(word: SkillWord, value: SkillSetting, now: number): SkillChanges {
  let changes: SkillChanges = {};
  for (const skill of SKILLS) changes = { ...changes, ...skillsForSetting({ ...word, ...changes }, skill, value, now) };
  return changes;
}

/**
 * A word saved before skills, moved over once: its old level carried over (carryFromLevel), its
 * answers since quiz types were saved (2026-11-27) replayed, and a word at 100% given a refresh,
 * spread over the next month (`spread`, 0 to 1) so they don't all come back on the same day
 */
export function migrateToSkills<W extends SkillWord & { masteryLevel?: MasteryLevel; quiz?: { streak?: number; lastAnsweredAt?: number }; history?: { at: number; type?: string; correct?: boolean; hinted?: boolean; retry?: boolean }[] }>(
  word: W,
  now: number,
  spread: number
): W {
  let w: W = { ...word, skillCarry: carryFromLevel(word.masteryLevel, word.quiz?.streak ?? 0) };
  for (const event of word.history ?? []) {
    if (!event.type || event.correct === undefined || event.retry) continue;
    w = { ...w, ...afterTypeAnswer(w, event.type, event.correct, !!event.hinted, event.at) };
  }
  if (wordScore(w) >= 100) {
    const last = word.quiz?.lastAnsweredAt ?? now;
    w = { ...w, refresh: { step: 0, next: Math.max(last + REFRESH_DAYS * DAY_MS, now + Math.round(spread * REFRESH_DAYS) * DAY_MS) } };
  } else w = { ...w, refresh: undefined };
  return { ...w, masteryLevel: scoreLevel(wordScore(w)) };
}

// ---- Say it for Speaking (LYR-205): after a right review answer, saying the word counts as its next Speaking quiz ----

/** The first quiz type a word said after a review answer counts as: Say the word, the easy one */
export const SAY_IT_TYPE = 'say-word';

/** The quiz type saying the word counts as now (LYR-390): its next Speaking type not ticked off yet, Say the word first */
export const sayItType = (word: SkillWord, now: number): string => nextTypeFor(word, 'speaking', now)?.id ?? SAY_IT_TYPE;

/**
 * Speaking points a word said in a review's bonus adds (LYR-627): the say-it row and Say another word. The
 * word's IPA and recording are hidden there, so it's 10 over a quiz that shows both.
 */
export const BONUS_SAY_POINTS = 35;

/** What saying it in the say-it row is worth: 5 less for each hint taken (the IPA, the recording), so 25 with both */
export const sayItPoints = (hints: number) => BONUS_SAY_POINTS - HINT_COST * hints;

/**
 * Adds what a bonus say (`after`: `before` with its Speaking type ticked off) is still short of `target`
 * Speaking points, as carried credit in the hard half: the easy half stops at 50, which would swallow it
 * once the next easy type is ticked. Nothing more when the say ticked nothing off.
 */
export function toppedUpSay(before: SkillWord, after: SkillWord, target: number, now: number): SkillChanges {
  const changes = { quizTypes: after.quizTypes, skillCarry: after.skillCarry, refresh: after.refresh, senses: after.senses };
  const from = skillPoints(before, 'speaking') ?? 0;
  const at = skillPoints(after, 'speaking') ?? 0;
  const short = Math.min(target - (at - from), 100 - at);
  if (at <= from || short <= 0 || !countsSkill(after, 'speaking')) return changes;
  const carry = after.skillCarry?.speaking;
  const skillCarry = { ...after.skillCarry, speaking: { ...carry, hard: (carry?.hard ?? 0) + short / TYPE_POINTS } };
  let refresh = after.refresh;
  if (wordScore({ ...after, skillCarry }) >= 100 && wordScore(before) < 100) refresh = { step: refresh?.step ?? 0, next: now + REFRESH_DAYS * DAY_MS * 2 ** (refresh?.step ?? 0) };
  return { ...changes, skillCarry, refresh };
}

/**
 * What saying the word after a review answer changes: its next Speaking type ticked off, hints or not, and
 * Speaking topped up to what the say is worth (sayItPoints). With both hints that's a quiz's own 25. A type that
 * counts toward Meaning too gives no single meaning of several its points, as saying a line does.
 */
export function afterSayIt(word: SkillWord, hints: number, now: number): SkillChanges {
  const said = typeAnswer(word, sayItType(word, now), true, false, now);
  return toppedUpSay(word, { ...word, ...said }, sayItPoints(hints), now);
}

/** The Speaking points saying the word now adds, with that many hints taken */
export const sayItGain = (word: SkillWord, hints: number, now: number): number =>
  Math.max(0, Math.round((skillPoints({ ...word, ...afterSayIt(word, hints, now) }, 'speaking') ?? 0) - (skillPoints(word, 'speaking') ?? 0)));

// ---- Quick right answers skip ahead (LYR-285) ----

/** A right answer with no hint is Easy within this many seconds (WordEvent.seconds, LYR-279; typing left out, LYR-406) */
export const EASY_PICK_SECONDS = 5;
export const EASY_SAID_SECONDS = 10;

/** The quiz types answered by typing or saying; every other one is picked from options */
const SAID_TYPES = new Set(['lyric-listen-typed', 'lyric-typed', 'lyric-typed-blind', 'lyric-ipa', 'meaning-typed', 'say-word', 'say-word-blind', 'say-gap', 'say-gap-blind', 'dictate', 'line-listen', 'line-translate', 'line-say', 'write-sentence']);

/** The seconds a quiz type gives for an Easy answer */
export const easyLimit = (typeId: string) => (SAID_TYPES.has(typeId) ? EASY_SAID_SECONDS : EASY_PICK_SECONDS);

/** Whether an answer counts as Easy. One with no time saved never does */
export function isEasyAnswer(typeId: string | undefined, correct: boolean, hinted: boolean, seconds: number | undefined): boolean {
  if (!typeId || !skillType(typeId) || !correct || hinted || seconds === undefined) return false;
  return seconds <= easyLimit(typeId);
}

/** A Speaking quiz: its bonus is for the first try, not for being quick (LYR-603) */
export const hasFirstTryBonus = (typeId: string | undefined) => !!typeId && !!skillType(typeId)?.skills.includes('speaking');

/**
 * Whether an answer skips ahead: on a Speaking quiz said right on the first try, on any other one
 * answered quickly (isEasyAnswer). Never with a hint or wrong
 */
export function earnsBonus(typeId: string | undefined, correct: boolean, hinted: boolean, seconds: number | undefined, firstTry: boolean | undefined): boolean {
  if (!hasFirstTryBonus(typeId)) return isEasyAnswer(typeId, correct, hinted, seconds);
  return correct && !hinted && !!firstTry;
}

/** A hard quiz typed or said: nothing to pick from and no help, so a quick right answer can't be a guess */
export const isHardSaid = (typeId: string | undefined) => !!typeId && SAID_TYPES.has(typeId) && skillType(typeId)?.version === 'hard';

/** A skill a quick answer took further than the answer alone would have */
export interface Skip {
  skill: Skill;
  /** Its points before the answer */
  from: number;
  to: 50 | 100;
}

/** One skill raised to `to` without taking away any tick: full gets full credit, half just enough easy credit */
function raised(word: SkillWord, skill: Skill, to: 50 | 100): SkillWord {
  const carry = word.skillCarry?.[skill] ?? {};
  const withCarry = (easy: number, hard: number): SkillWord => ({ ...word, skillCarry: { ...word.skillCarry, [skill]: { easy, hard } } });
  if (to === 100) return withCarry(2, 2);
  // The least easy credit that shows as 50: points are scaled by the types the word can take
  let low = carry.easy ?? 0;
  let high = 2;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if ((singlePoints(withCarry(mid, carry.hard ?? 0), skill) ?? 0) >= to) high = mid;
    else low = mid;
  }
  return withCarry(high, carry.hard ?? 0);
}

/**
 * What an Easy answer adds on top of the answer itself (`after`, the word with it counted): on a hard
 * typed or spoken type every skill of the type goes to 100%, on any other type the main skill goes up
 * to 50% if it's under that. `before` says which meaning was asked, on a word with several.
 */
export function easyChanges(before: SkillWord, after: SkillWord, typeId: string, now: number, definition?: string): { changes: SkillChanges; skips: Skip[] } {
  const type = skillType(typeId);
  const unchanged = { quizTypes: after.quizTypes, skillCarry: after.skillCarry, refresh: after.refresh, senses: after.senses };
  if (!type) return { changes: unchanged, skips: [] };
  const all = isHardSaid(typeId);
  const to = all ? 100 : 50;
  const key = countsMeaning(typeId) ? meaningFor(before, definition) : undefined;
  let word = after;
  const skips: Skip[] = [];
  for (const skill of all ? type.skills : type.skills.slice(0, 1)) {
    if (!countsSkill(word, skill)) continue;
    // A word with several meanings: only the meaning asked about moves
    if (skill === 'meaning' && key) {
      if (sensePoints(word, key) >= to) continue;
      word = { ...word, senses: withSense(word, key, (s) => raised(s, 'meaning', to)) };
    } else {
      if ((singlePoints(word, skill) ?? 0) >= to) continue;
      word = raised(word, skill, to);
    }
    skips.push({ skill, to, from: skill === 'meaning' && key ? sensePoints(before, key) : skillPoints(before, skill) ?? 0 });
  }
  if (!skips.length) return { changes: unchanged, skips };
  return { changes: { quizTypes: word.quizTypes, skillCarry: word.skillCarry, refresh: nextRefresh(after, word, false, false, now), senses: word.senses }, skips };
}

/** The one meaning of several that a quick answer moved, and the word's Meaning (their average) after it */
export interface SkippedSense {
  text: string;
  average: number;
  count: number;
}

/**
 * "Quick answer: Writing and Meaning +100%" ("First try bonus: ..." for a Speaking quiz), what the answer and the bonus added (LYR-393), each skill
 * on its own when they gained differently; undefined when being quick added nothing. On a word with
 * several meanings only the asked one skips, so it's named, with what Meaning comes to
 */
export function quickNote(skips: Skip[], sense?: SkippedSense, firstTry = false): string | undefined {
  if (!skips.length) return undefined;
  const moved = sense && skips.some((s) => s.skill === 'meaning') ? sense : undefined;
  const byGain = new Map<number, string[]>();
  for (const { skill, from, to } of skips) {
    const name = skill === 'meaning' && moved ? `${SKILL_NAMES.meaning} “${moved.text}”` : SKILL_NAMES[skill];
    byGain.set(to - from, [...(byGain.get(to - from) ?? []), name]);
  }
  const parts = [...byGain].map(([gain, names]) => `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]} +${gain}%`);
  const note = `${firstTry ? 'First try bonus' : 'Quick answer'}: ${parts.join(', ')}`;
  return moved ? `${note} (Meaning is ${moved.average}% over ${moved.count} meanings)` : note;
}

/** A skill's row in the score panel: one word's, or many picked words' together */
export interface SkillState {
  /** Goes into the score: Listening needs a recording, Speaking can be off */
  counted: boolean;
  /** The average over the words that count it */
  points: number;
  /** Its quizzes still wait for Meaning, on every word that counts it */
  locked: boolean;
  /** The value they're all at, or -1 when they differ */
  same: number;
}

export function skillState(words: SkillWord[], skill: Skill): SkillState {
  const counted = words.filter((w) => countsSkill(w, skill));
  const all = counted.map((w) => skillPoints(w, skill) ?? 0);
  return {
    counted: counted.length > 0,
    points: all.length ? Math.round(all.reduce((a, b) => a + b, 0) / all.length) : 0,
    locked: counted.length > 0 && counted.every((w) => !isUnlocked(w, skill)),
    same: all.length && all.every((p) => p === all[0]) ? all[0] : -1,
  };
}

/** A setting picked for many words at once: one skill, or all of them when none is named (the score ring) */
export interface PickedChange {
  skill?: Skill;
  value: SkillSetting;
}

/** "Set 3 words to 100%", or "Set Meaning of 1 word to 50%" */
export const pickedChangeText = (count: number, { skill, value }: PickedChange) =>
  `Set ${skill ? `${SKILL_NAMES[skill]} of ` : ''}${count} ${count === 1 ? 'word' : 'words'} to ${value}%`;
