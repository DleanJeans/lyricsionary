import { languageKey } from '../constants/languages';
import { cachedText } from './cachedText';
import { daysBetween } from './days';
import { editDistance } from './editDistance';
import { shuffle } from './shuffle';
import type { MasteryLevel, WordEntry } from '../types';
import { isGermanLanguage } from '../languages/german';
import { isLanguage } from '../languages';
import { firstIpa, splitIpas } from './ipaList';
import { peekSynonyms } from './meaningSynonyms';
import { peekWiktionaryDefinitions } from './wiktionary';
import { splitElisionParts } from './wordTransform';
import { meanings, savedTypeOf, shownDefinition, type PartOfSpeech } from './partOfSpeech';
import { afterLineAnswer, afterSayIt, afterTypeAnswer, askableSkillMask, askableTypes, earnsBonus, easyChanges, hasFirstTryBonus, isEasyAnswer, meaningFor, meaningKeys, quickNote, nextAskableAt, SAY_IT_TYPE, scoreLevel, skillMask, skillPoints, SKILLS, skillType, wordScore, type Skill, type SkillType } from './skills';
import { wordMeanings } from './wordMeanings';
import { matchesWithoutHyphens, plainHyphens } from './hyphens';

/** Which quiz a level takes: the meaning quiz proves Recognized, the lyric quiz Recalled and Known */
export type QuizKind = 'meaning' | 'lyric';

export interface QuizStats {
  /** Points from correct answers in a row that count toward the next level (a picked answer is 1, typed without the IPA 2, said without the IPA 3) */
  streak: number;
  correct: number;
  wrong: number;
  lastAnsweredAt?: number;
  lastCorrectAt?: number;
  lastWrongAt?: number;
  /** The local day ("2026-10-25") of the last answer that counted toward the next level */
  lastCountedDay?: string;
  /**
   * When each skill last had a quiz of its own (the skill the quiz type belongs to), for its own
   * cooldown (LYR-209). Missing on words last answered before it: their last answer cools every skill.
   */
  skillAt?: Partial<Record<Skill, number>>;
}

export const QUIZ_RULES = {
  /** Points in a row, any day, to go from Seen to Recognized: 2 picked answers, or one typed without the IPA */
  toRecognized: 2,
  /** Points in a row, counting one answer a day, to go from Recognized to Recalled */
  toRecalled: 3,
  /** Days a Recalled word goes without a quiz before a correct answer makes it Known */
  knownAfterDays: 14,
  /** A skill of a word is quizzed once in this long, right or wrong, so its answers are spread out over the day */
  cooldownMs: 4 * 60 * 60 * 1000,
  /** A quiz holds its paired skill (PAIRED_SKILL) off this long, and Review doesn't ask the word again before it (LYR-209, LYR-390) */
  otherSkillsMs: 60 * 60 * 1000,
  options: 4,
};

/** A hinted answer stops this short of the points a level needs */
const HINT_CAP = 0.5;
const DAY_MS = 24 * 60 * 60 * 1000;

export const quizKindFor = (level?: MasteryLevel): QuizKind | null =>
  !level || level === 'Seen' ? 'meaning' : level === 'Known' ? null : 'lyric';

export const localDay = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/** The local hour a new streak day starts, not midnight: one sitting around midnight can't earn two streak days */
export const DAY_STARTS_AT = 4;

/** Noon of the streak day `time` is in, so steps of whole days stay on their day across daylight saving changes */
export const streakNoon = (time: number) => {
  const date = new Date(time);
  if (date.getHours() < DAY_STARTS_AT) date.setDate(date.getDate() - 1);
  return date.setHours(12, 0, 0, 0);
};

/** The day `time` counts for in streaks, daily goals and the activity log */
export const streakDay = (time: number) => localDay(streakNoon(time));

/** Whether the word was quizzed too recently to ask again */
export const isCoolingDown = (quiz: QuizStats | undefined, now: number) =>
  !!quiz?.lastAnsweredAt && now - quiz.lastAnsweredAt < QUIZ_RULES.cooldownMs;

/**
 * The skill a quiz of each skill holds off (LYR-390): Meaning and Writing go together, and Listening and
 * Speaking. The other pair stays free, so a right Meaning or Writing answer can be followed by saying the
 * word for Speaking.
 */
export const PAIRED_SKILL: Record<Skill, Skill> = { meaning: 'writing', writing: 'meaning', listening: 'speaking', speaking: 'listening' };

/**
 * When a skill of the word can earn again: 4 hours after its own last quiz (LYR-209), and 1 hour after
 * one of its paired skill (LYR-390). A word last answered before skills had their own times waits the
 * 4 hours on every skill, as it used to. When Review asks it again is skillDueAt.
 */
export function skillRestedAt(quiz: QuizStats | undefined, skill: Skill): number {
  const last = quiz?.lastAnsweredAt;
  if (last === undefined) return 0;
  if (!quiz?.skillAt) return last + QUIZ_RULES.cooldownMs;
  const own = quiz.skillAt[skill];
  const paired = quiz.skillAt[PAIRED_SKILL[skill]];
  return Math.max(own === undefined ? 0 : own + QUIZ_RULES.cooldownMs, paired === undefined ? 0 : paired + QUIZ_RULES.otherSkillsMs);
}

/** Whether the skill was quizzed too recently, or its paired skill in the last hour (LYR-209, LYR-390) */
export const isSkillCoolingDown = (quiz: QuizStats | undefined, skill: Skill, now: number) => now < skillRestedAt(quiz, skill);

/**
 * When Review can ask the skill in a quiz of its own: once it's rested, and at least 1 hour after the
 * word's last quiz of any skill, so a word just answered doesn't come straight back about the other pair (LYR-390)
 */
export const skillDueAt = (quiz: QuizStats | undefined, skill: Skill): number =>
  Math.max(skillRestedAt(quiz, skill), quiz?.lastAnsweredAt === undefined ? 0 : quiz.lastAnsweredAt + QUIZ_RULES.otherSkillsMs);

/** The quiz types Review can ask the word now (askableTypes), leaving out the skills still cooling down */
export const dueTypes = (entry: WordEntry, now: number, only?: readonly Skill[]): SkillType[] =>
  askableTypes(entry, now, only).filter((t) => now >= skillDueAt(entry.quiz, t.skills[0]));

/** The skills Review could ask the word about now as a skillMask, like askableSkillMask but without the ones cooling down */
export const dueSkillMask = (entry: WordEntry, now: number): number => {
  const askable = askableSkillMask(entry, now);
  return askable && askable & ~skillMask(SKILLS.filter((s) => now < skillDueAt(entry.quiz, s)));
};

/** Whether Review can ask the word now: one of its skills can count and isn't cooling down (skills.ts, LYR-209) */
export function isDue(entry: WordEntry, now: number): boolean {
  return dueSkillMask(entry, now) !== 0;
}

/**
 * The skills the word had a quiz of its own on earlier today, other than `skill` (LYR-209), so a
 * result can say the word was already asked today about something else. Only words answered since
 * skills got their own times know this. Speaking said after the last answer (LYR-390) isn't earlier.
 */
export function otherSkillsToday(quiz: QuizStats | undefined, skill: Skill | undefined, now: number): Skill[] {
  const today = localDay(now);
  return (Object.entries(quiz?.skillAt ?? {}) as [Skill, number][])
    .filter(([s, at]) => s !== skill && at <= (quiz?.lastAnsweredAt ?? now) && localDay(at) === today)
    .sort((a, b) => a[1] - b[1])
    .map(([s]) => s);
}

/** Days a wrong answer keeps a word on the Tricky list */
const TRICKY_DAYS = 7;

/** Whether the word was answered wrong in the last week, or its last answer was wrong */
export function isTricky(quiz: QuizStats | undefined, now: number): boolean {
  if (!quiz || quiz.wrong === 0 || quiz.lastAnsweredAt === undefined) return false;
  if (quiz.lastWrongAt !== undefined && now - quiz.lastWrongAt < TRICKY_DAYS * DAY_MS) return true;
  // Answered before lastWrongAt was kept: the last answer was wrong when it wasn't the last right one
  return quiz.lastCorrectAt !== quiz.lastAnsweredAt;
}

/**
 * Most missed first: more wrong answers, then the larger share of answers wrong (so a word missed 4
 * times comes before one missed once); words never answered wrong keep their order after these
 */
export function compareMostMissed(a: QuizStats | undefined, b: QuizStats | undefined): number {
  const share = (q: QuizStats | undefined) => (q && q.wrong > 0 ? q.wrong / (q.wrong + q.correct) : 0);
  return (b?.wrong ?? 0) - (a?.wrong ?? 0) || share(b) - share(a);
}

/**
 * When a quiz will next count toward the word's skills, and which skill it's for: now when due, null for
 * a word at 100% with no refresh. Each skill waits out its own cooldown (skillDueAt, LYR-209).
 */
export function nextDue(entry: WordEntry, now: number): { at: number; skill?: Skill } | null {
  const askable = nextAskableAt(entry, now);
  if (askable === null) return null;
  const from = Math.max(askable, now);
  let best: { at: number; skill?: Skill } | null = null;
  for (const t of askableTypes(entry, from)) {
    const skill = t.skills[0];
    const at = Math.max(from, skillDueAt(entry.quiz, skill));
    if (!best || at < best.at) best = { at, skill };
  }
  return best ?? { at: from };
}

/** When a quiz will next count toward the word's skills: now when due, null for a word at 100% with no refresh */
export function nextDueAt(entry: WordEntry, now: number): number | null {
  return nextDue(entry, now)?.at ?? null;
}

/** "Due now", "Due in 3 hours", "Due tomorrow" or "Due in 12 days", for the word card */
export function dueLabel(dueAt: number, now: number): string {
  const ms = dueAt - now;
  if (ms <= 0) return 'Due for a quiz now';
  const hours = Math.ceil(ms / (60 * 60 * 1000));
  if (hours < 12) return `Next quiz in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = daysBetween(now, dueAt);
  if (days <= 0) return `Next quiz in ${hours} hours`;
  if (days === 1) return 'Next quiz tomorrow';
  return `Next quiz in ${days} days`;
}

/**
 * The word's quiz stats and level after an answer. A wrong answer starts the streak again but never
 * lowers the level; moving up a level starts the streak for the next one.
 */
export function recordAnswer(
  level: MasteryLevel | undefined,
  quiz: QuizStats | undefined,
  kind: QuizKind,
  correct: boolean,
  now: number,
  points = 1,
  hinted = false
): { masteryLevel: MasteryLevel; quiz: QuizStats } {
  const current = level ?? 'Seen';
  const before: QuizStats = quiz ?? { streak: 0, correct: 0, wrong: 0 };
  const answered: QuizStats = { ...before, lastAnsweredAt: now };
  if (!correct) {
    return { masteryLevel: current, quiz: { ...answered, streak: 0, wrong: before.wrong + 1, lastWrongAt: now } };
  }
  const right: QuizStats = { ...answered, correct: before.correct + 1, lastCorrectAt: now };
  const day = localDay(now);
  // A hinted answer (its points already lowered by the caller) can't be the one that makes a level
  const capped = (streak: number, needed: number) => (hinted ? Math.min(streak, needed - HINT_CAP) : streak);

  if (current === 'Seen' && kind === 'meaning') {
    const streak = capped(before.streak + points, QUIZ_RULES.toRecognized);
    return streak >= QUIZ_RULES.toRecognized
      ? { masteryLevel: 'Recognized', quiz: { ...right, streak: 0, lastCountedDay: undefined } }
      : { masteryLevel: current, quiz: { ...right, streak } };
  }
  if (current === 'Recognized' && kind === 'lyric') {
    // Only the first correct answer of a day counts
    if (before.lastCountedDay === day) return { masteryLevel: current, quiz: right };
    const streak = capped(before.streak + points, QUIZ_RULES.toRecalled);
    return streak >= QUIZ_RULES.toRecalled
      ? { masteryLevel: 'Recalled', quiz: { ...right, streak: 0, lastCountedDay: undefined } }
      : { masteryLevel: current, quiz: { ...right, streak, lastCountedDay: hinted ? before.lastCountedDay : day } };
  }
  if (current === 'Recalled' && kind === 'lyric') {
    const gap = before.lastAnsweredAt === undefined ? 0 : now - before.lastAnsweredAt;
    if (!hinted && gap >= QUIZ_RULES.knownAfterDays * DAY_MS) {
      return { masteryLevel: 'Known', quiz: { ...right, streak: 0 } };
    }
  }
  // Practice that doesn't count toward a level, e.g. a lyric quiz on a Recalled word answered too soon
  return { masteryLevel: current, quiz: right };
}

/** The quiz stats with the skill the quiz type belongs to marked as just quizzed (LYR-209) */
function withSkillAt(quiz: QuizStats, quizType: string | undefined, now: number): QuizStats {
  const skill = skillType(quizType)?.skills[0];
  return skill ? { ...quiz, skillAt: { ...quiz.skillAt, [skill]: now } } : quiz;
}

/**
 * Everything an answer changes on a word: its quiz stats (cooldown, Tricky), its quiz type results
 * and refresh (skills.ts), and the level its score stands for
 */
export function answerChanges(
  word: WordEntry,
  kind: QuizKind,
  correct: boolean,
  now: number,
  points = 1,
  hinted = false,
  quizType?: string,
  /** The meaning asked about, for a word with several (LYR-80) */
  definition?: string,
  /** What a hinted right answer keeps on its quiz type (LYR-201), else it keeps nothing */
  hintPoints = 0,
  /** How long the answer took to start (LYR-279): a quick right one skips ahead (LYR-285) */
  seconds?: number,
  /** A Speaking quiz said on the first try, which skips ahead when right, however long it took (LYR-603) */
  firstTry?: boolean
): Pick<WordEntry, 'quiz' | 'quizTypes' | 'skillCarry' | 'refresh' | 'senses' | 'masteryLevel'> {
  const { quiz } = recordAnswer(word.masteryLevel, word.quiz, kind, correct, now, points, hinted);
  let skills = afterTypeAnswer(word, quizType, correct, hinted, now, definition, hintPoints);
  if (earnsBonus(quizType, correct, hinted, seconds, firstTry)) skills = easyChanges(word, { ...word, ...skills }, quizType!, now, definition).changes;
  return { quiz: withSkillAt(quiz, quizType, now), ...skills, masteryLevel: scoreLevel(wordScore({ ...word, ...skills })) };
}

/** What saying the word after a right review answer changes on it (LYR-205): its next Speaking type, and Speaking starts its own cooldown (LYR-390) */
export const sayItChanges = (word: WordEntry, hints: number, now: number): Pick<WordEntry, 'quiz' | 'quizTypes' | 'skillCarry' | 'refresh' | 'senses'> => ({
  ...afterSayIt(word, hints, now),
  quiz: withSkillAt(word.quiz ?? { streak: 0, correct: 0, wrong: 0 }, SAY_IT_TYPE, now),
});

/** What a saved word's result in a whole-line typing quiz changes on it (skills.ts afterLineAnswer) */
export function lineAnswerChanges(
  word: WordEntry,
  lineTypeId: string,
  correct: boolean,
  now: number,
  /** The meaning the line uses, for a word with several (LYR-80) */
  definition?: string,
  /** How long the line's answer took to start: a quick right one skips ahead (LYR-285) */
  seconds?: number
): Pick<WordEntry, 'quiz' | 'quizTypes' | 'skillCarry' | 'refresh' | 'senses' | 'masteryLevel'> {
  const { quiz: answered } = recordAnswer(word.masteryLevel, word.quiz, 'lyric', correct, now);
  const quiz = withSkillAt(answered, lineTypeId, now);
  let skills = afterLineAnswer(word, lineTypeId, correct, now, definition);
  if (isEasyAnswer(lineTypeId, correct, false, seconds)) skills = easyChanges(word, { ...word, ...skills }, lineTypeId, now, definition).changes;
  return { quiz, ...skills, masteryLevel: scoreLevel(wordScore({ ...word, ...skills })) };
}

// Small words two meanings can share without meaning the same, e.g. "to" in "to go" and "to run"
const FILLER_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'my', 'your', 'his', 'her', 'its',
  'our', 'their', 'be', 'is', 'it', 'one', 'oneself', 'someone', 'something', 'with', 'by', 'from', 'up',
]);

// A quiz compares its answer with every other saved word's meanings, and a review builds a quiz for
// every due word, so what's worked out from a meaning is kept (cachedText)
const contentWords = cachedText((text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}']+/u)
    .filter((word) => word && !FILLER_WORDS.has(word))
);

/** Whether two meanings share a content word, e.g. "heart" and "my heart", so both would be right */
export function meaningsOverlap(a: string, b: string): boolean {
  const words = new Set(contentWords(a));
  return contentWords(b).some((word) => words.has(word));
}

// Words for one and the same meaning, so "mine" isn't a wrong answer for "my" (LYR-624)
const SAME_SENSE: Record<string, string> = { mine: 'my', yours: 'your', ours: 'our', hers: 'her', theirs: 'their', an: 'a' };

/**
 * Each meaning in a definition, whole: "my, mine (possessive)" is "my". meaningsOverlap can't tell that
 * "my", "a" or "of the" are shared, since they're made of small words only (LYR-624)
 */
const senseKeys = cachedText((text: string) =>
  meanings(text.replace(/\([^)]*\)/g, ' ').replace(/\/| or /g, ';')).map((sense) => {
    const bare = sense.replace(/\s+/g, ' ').replace(/^(a|an|the) (?=\S)/, '');
    return SAME_SENSE[bare] ?? bare;
  })
);

/** Whether the word is another form of the target's, e.g. voulez of vouloir, so their meaning is one */
function formOfSame(target: WordEntry, other: WordEntry): boolean {
  const spelled = (forms: string[] | undefined, word: string) => !!forms?.some((f) => f.toLowerCase() === word.toLowerCase());
  return (
    other.baseId === target.id ||
    target.baseId === other.id ||
    (!!target.baseId && other.baseId === target.baseId) ||
    spelled(target.forms, other.word) ||
    spelled(other.forms, target.word)
  );
}

const similarLength = (a: string, b: string) =>
  Math.max(a.length, b.length) <= 2 * Math.max(1, Math.min(a.length, b.length));

const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * How alike an option looks to the answer, so it can't be ruled out at a glance: the same number of
 * words ("to run" / "to go"), the same starting letter, ignoring a verb's "to" ("love" / "luck"), a
 * rhyme ("Herz" / "Schmerz") and a similar length
 */
export function lookAlikeScore(option: string, answer: string): number {
  const a = lookAlike(option);
  const b = lookAlike(answer);
  const sameCount = a.wordCount === b.wordCount;
  const sameStart = !!b.first && a.first === b.first;
  const rhymes = b.ending.length === 2 && a.ending === b.ending;
  return (sameCount ? 2 : 0) + (sameStart ? 1 : 0) + (rhymes ? 1 : 0) + (similarLength(option, answer) ? 1 : 0);
}

// What lookAlikeScore compares: the number of words, the first letter and the last two letters
const lookAlike = cachedText((text: string) => {
  const words = text.trim().split(/\s+/);
  return {
    wordCount: words.length,
    first: (contentWords(text)[0] ?? letters(text)).charAt(0),
    ending: letters(words[words.length - 1] ?? '').slice(-2),
  };
});

// The sounds of an IPA, without slashes, brackets, stress, length marks or syllable dots
const ipaSounds = cachedText((pronunciation: string) => [...firstIpa(pronunciation).replace(/[/[\]ˈˌː.\s]/g, '')]);

/**
 * How alike two words sound, from 0 (nothing shared) to 1 (the same IPA): one minus the edit distance
 * between their IPA sounds over the longer one. 0 when either has no IPA.
 */
export function ipaSimilarity(a: string | undefined, b: string | undefined): number {
  const x = ipaSounds(a ?? '');
  const y = ipaSounds(b ?? '');
  if (!x.length || !y.length) return 0;
  return 1 - editDistance(x, y) / Math.max(x.length, y.length);
}

// An IPA as it's compared between words: notation aside (slashes, brackets, syllable dots, secondary
// stress, tie bars, optional sounds), keeping the length and main stress that tell words apart
const soundForm = cachedText((ipa: string) =>
  ipa.normalize('NFD').replace(/\([^)]*\)/g, '').replace(/[/[\]\s.ˌ‿\u035C\u0361-]/g, '').replace(/g/g, 'ɡ')
);
const unstressed = (ipa: string) => ipa.replace(/ˈ/g, '');

/** Every way a word is said: its own IPAs, else the ones saved with its lines */
const soundForms = (entry: WordEntry): string[] =>
  (splitIpas(entry.pronunciation).length ? splitIpas(entry.pronunciation) : (entry.contexts ?? []).flatMap((c) => splitIpas(c.ipa)))
    .map(soundForm)
    .filter(Boolean);

// Stress only tells two apart when both mark it, since a one-syllable word is often written without
const sameForm = (a: string, b: string) => a === b || (unstressed(a) === unstressed(b) && (!a.includes('ˈ') || !b.includes('ˈ')));

/** Whether two words have an IPA in common, e.g. abîmé and abîmer, so hearing one can't tell them apart */
const soundAlike = (a: string[], b: string[]) => a.some((x) => b.some((y) => sameForm(x, y)));

// French "-er", "-é" and "-ais" at the end of a word: /e/ and /ɛ/ there are one sound to many speakers,
// and a recognizer writes either, e.g. "quitter" for "quittais" (LYR-600)
const spokenSound = (ipa: string, language: string) => {
  const form = soundForm(ipa);
  return isLanguage(language, 'French') ? form.replace(/ɛ$/, 'e') : form;
};

/** Whether two words, by their IPAs, are one and the same when said, so a recognizer can't tell them apart */
export function saidTheSame(a: string[], b: string[], language: string): boolean {
  const forms = (ipas: string[]) => ipas.map((ipa) => spokenSound(ipa, language)).filter(Boolean);
  return soundAlike(forms(a), forms(b));
}

// Most a similar sound adds to an option's score: under a same-type match (8), over a look-alike spelling
const IPA_WEIGHT = 6;
const soundScore = (word: WordEntry, target: WordEntry) => Math.round(ipaSimilarity(word.pronunciation, target.pronunciation) * IPA_WEIGHT);

// The best scored, at random among equal scores so the same ones don't always come up
function pickBest<T>(candidates: { item: T; score: number }[], count: number, random: () => number): T[] {
  return shuffle(candidates, random)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((c) => c.item);
}

export interface QuizTarget {
  entry: WordEntry;
  /** The definition being asked about, e.g. the one saved for this lyric line */
  answer: string;
  partOfSpeech?: PartOfSpeech;
  songId?: string;
  /** Words that can't be wrong answers, e.g. the parts of a German compound */
  excludeWords?: string[];
  /** Synonyms of the answer, which would be right too (LYR-557) */
  synonyms?: string[];
  /** The gap follows an apostrophe (m'_____), so a wrong option starting with a consonant is ruled out at a glance */
  afterElision?: boolean;
  /** The meaning alone is shown (Pick the word), so a word that means the same can't be a wrong answer (LYR-592) */
  byMeaning?: boolean;
  /** The word is only heard (a listening quiz), so words said the same way can't be wrong answers (LYR-579) */
  byEar?: boolean;
}

/** Whether the word comes straight after an elided article or pronoun in the line, e.g. égare in m'égare */
export const followsElision = (line: string, word: string) => {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\p{L}['’‘]${escaped}(?![\\p{L}])`, 'iu').test(line);
};

/** What tells a contraction: whether the word is written with an apostrophe, and its plain letters without it */
interface ContractionForm {
  apostrophe: boolean;
  letters: string;
}
const contractionForm = cachedText((word: string): ContractionForm => ({
  apostrophe: /['’‘]/.test(word),
  letters: word.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, ''),
}));

const isSubsequence = (short: string, long: string) => {
  let i = 0;
  for (const ch of long) if (ch === short[i]) i++;
  return i === short.length;
};
const isContractionOf = ({ apostrophe, letters: s }: ContractionForm, { letters: l }: ContractionForm) =>
  apostrophe && s.length >= 1 && s.length <= l.length && s[0] === l[0] && (l.startsWith(s) || (s.at(-1) === l.at(-1) && isSubsequence(s, l)));

const isContractionPairOf = (a: ContractionForm, b: ContractionForm) => isContractionOf(a, b) || isContractionOf(b, a);

/** Whether one word is just a contraction of the other, e.g. b'soin and besoin, or un' and una, so both can't be options */
export const isContractionPair = (a: string, b: string): boolean => isContractionPairOf(contractionForm(a), contractionForm(b));

/**
 * The words taken as options so far, to ask whether another is a contraction of one of them (or the other way
 * round). One of the two always has an apostrophe, so a word without one is only compared with those that do:
 * comparing every saved word with every other took most of a quiz's building time (LYR-515)
 */
function contractionsTaken() {
  const all: ContractionForm[] = [];
  const withApostrophe: ContractionForm[] = [];
  return {
    has: (word: string) => {
      const form = contractionForm(word);
      return (form.apostrophe ? all : withApostrophe).some((other) => isContractionPairOf(form, other));
    },
    add: (word: string) => {
      const form = contractionForm(word);
      all.push(form);
      if (form.apostrophe) withApostrophe.push(form);
    },
  };
}

const startsWithVowel = (word: string) => /^[aeiouyh]/.test(word.trim().toLowerCase().normalize('NFD'));

export interface Quiz {
  options: string[];
  answerIndex: number;
}

const fromSong = (entry: WordEntry, songId?: string) =>
  !!songId && (entry.contexts ?? []).some((c) => c.songId === songId);

// The same for two spellings of one word, e.g. Swiss weiss and weiß in German
const spellingKey = (word: string, german: boolean) => (german ? word.toLowerCase().replace(/ß/g, 'ss') : word.toLowerCase());

const otherWords = (target: QuizTarget, words: WordEntry[]) => {
  const excluded = new Set((target.excludeWords ?? []).map((w) => w.toLowerCase()));
  const german = isGermanLanguage([target.entry.language]);
  const word = spellingKey(target.entry.word, german);
  const language = languageKey(target.entry.language);
  const heard = target.byEar ? soundForms(target.entry) : [];
  return words.filter(
    (w) =>
      w.id !== target.entry.id &&
      !(heard.length && soundAlike(heard, soundForms(w))) &&
      spellingKey(w.word, german) !== word &&
      !excluded.has(w.word.toLowerCase()) &&
      !formOfSame(target.entry, w) &&
      languageKey(w.language) === language
  );
};

/**
 * Whether the word was answered right earlier today. Its answer was just shown as the right one, so
 * as another quiz's wrong option it's easy to rule out; such options come last (ANSWERED_TODAY) and
 * are used only when there aren't enough others.
 */
export const answeredRightToday = (entry: WordEntry, today: string) =>
  !!entry.quiz?.lastCorrectAt && localDay(entry.quiz.lastCorrectAt) === today;

// Below every other score, so pickBest takes them only to fill the options up
const ANSWERED_TODAY = -100;
// Above every other score, but not above ANSWERED_TODAY's gap
const ELISION_VOWEL = 50;

const finish = (answer: string, wrong: string[], random: () => number, fewest = 2): Quiz | null => {
  // Fewer than 2 wrong options makes too easy a quiz
  if (wrong.length < fewest) return null;
  const options = shuffle([answer, ...wrong], random);
  return { options, answerIndex: options.indexOf(answer) };
};

/** Every meaning known for a word: its saved ones, and what Wiktionary lists for it when already read, e.g. "forget" for oublier */
const knownMeanings = (entry: WordEntry) =>
  [
    ...(entry.contexts ?? []).map((c) => ({ text: c.definition, partOfSpeech: c.partOfSpeech })),
    ...(entry.definitions ?? []),
    ...(peekWiktionaryDefinitions(entry.word, entry.language ?? '') ?? []),
  ].filter((d): d is { text: string; partOfSpeech?: string } => !!d.text?.trim());

/**
 * A meaning quiz: the target's definition and the definitions of other saved words in its language,
 * preferring the same type of word, then meanings that look like it (lookAlikeScore), then words from
 * the same song. Words answered right earlier today are options only when there aren't enough others.
 */
export function buildMeaningQuiz(target: QuizTarget, words: WordEntry[], random = Math.random, now = Date.now()): Quiz | null {
  const today = localDay(now);
  const meaningsKnown = [{ text: target.answer, partOfSpeech: target.partOfSpeech }, ...knownMeanings(target.entry)];
  const ownMeanings = [
    ...meaningsKnown.map((d) => d.text),
    // And so are their synonyms (LYR-557, LYR-568)
    ...(target.synonyms ?? []),
    ...peekSynonyms(meaningsKnown, target.entry.language).map((s) => s.text),
  ];
  // A meaning sharing a content word with one of the word's own would be right too (meaningsOverlap),
  // and so would one of the same small words, e.g. "my" (senseKeys)
  const ownWords = new Set(ownMeanings.flatMap(contentWords));
  const ownSenses = new Set(ownMeanings.flatMap(senseKeys));
  // Options show verbs without their "to", e.g. "take" for "to take"
  const answer = shownDefinition(target.answer, target.partOfSpeech);
  // "to take" with no type yet is the same option as a verb's "take"
  const optionKey = (text: string) => meanings(text).join(';');
  const seen = new Set<string>([optionKey(answer)]);
  const candidates: { item: string; score: number }[] = [];
  for (const word of otherWords(target, words)) {
    const used = answeredRightToday(word, today) ? ANSWERED_TODAY : 0;
    const senses = [
      ...(word.contexts ?? []).map((c) => ({ text: c.definition, partOfSpeech: c.partOfSpeech })),
      ...(word.definitions ?? []).map((d) => ({ text: d.text, partOfSpeech: savedTypeOf(d.text, word.contexts) })),
    ];
    for (const sense of senses) {
      const text = sense.text?.trim() && shownDefinition(sense.text.trim(), sense.partOfSpeech);
      if (!text || seen.has(optionKey(text))) continue;
      if (contentWords(text).some((w) => ownWords.has(w)) || senseKeys(text).some((k) => ownSenses.has(k))) continue;
      seen.add(optionKey(text));
      const sameType = !!target.partOfSpeech && sense.partOfSpeech === target.partOfSpeech;
      candidates.push({
        item: text,
        score: used + (sameType ? 8 : 0) + soundScore(word, target.entry) + lookAlikeScore(text, answer) + (fromSong(word, target.songId) ? 1 : 0),
      });
    }
  }
  return finish(answer, pickBest(candidates, QUIZ_RULES.options - 1, random), random, target.byEar ? 1 : 2);
}

const isCapitalized = (word: string) => word.charAt(0) !== word.charAt(0).toLowerCase();

/**
 * A lyric quiz: the target word and other saved words in its language to fill the lyric's gap with,
 * preferring the same type of word, then words that look like it (lookAlikeScore), then words from the
 * same song. In German only words capitalized like the answer are options, since a noun's capital
 * would give it away. Words answered right earlier today are options only when there aren't enough
 * others.
 */
export function buildLyricQuiz(target: QuizTarget, words: WordEntry[], random = Math.random, now = Date.now()): Quiz | null {
  const today = localDay(now);
  const answer = target.entry.word;
  const german = isGermanLanguage([target.entry.language]);
  const seen = new Set<string>([spellingKey(answer, german)]);
  const taken = contractionsTaken();
  const candidates: { item: { word: string; heard: string[] }; score: number }[] = [];
  // Asked from the meaning alone, a word with a meaning like it, or like a synonym of it, would be right too
  const asked = { text: target.answer, partOfSpeech: target.partOfSpeech };
  const askedWords = new Set(target.byMeaning ? [target.answer, ...(target.synonyms ?? []), ...peekSynonyms([asked], target.entry.language).map((s) => s.text)].flatMap(contentWords) : []);
  // In every quiz, a word sharing one of the answer's meanings word for word is never a wrong option (LYR-624).
  // The target's `answer` is the meaning asked where it has one, and the word itself where the gap has none
  const ownMeanings = [...(target.byMeaning || target.answer !== answer ? [asked] : []), ...knownMeanings(target.entry)];
  const ownSenses = new Set(
    [...(target.synonyms ?? []), ...ownMeanings.map((d) => d.text), ...peekSynonyms(ownMeanings, target.entry.language).map((s) => s.text)].flatMap(senseKeys)
  );
  const meansTheSame = (word: WordEntry) =>
    knownMeanings(word).some((m) => contentWords(m.text).some((w) => askedWords.has(w)) || senseKeys(m.text).some((k) => ownSenses.has(k)));
  for (const word of otherWords(target, words)) {
    if (seen.has(spellingKey(word.word, german))) continue;
    if (german && isCapitalized(word.word) !== isCapitalized(answer)) continue;
    // A contraction of the answer (or of another option) would be right too
    if (isContractionPair(word.word, answer) || taken.has(word.word)) continue;
    if (meansTheSame(word)) continue;
    seen.add(spellingKey(word.word, german));
    taken.add(word.word);
    const sameType = !!target.partOfSpeech && (word.contexts ?? []).some((c) => c.partOfSpeech === target.partOfSpeech);
    candidates.push({
      item: { word: word.word, heard: target.byEar ? soundForms(word) : [] },
      score:
        (answeredRightToday(word, today) ? ANSWERED_TODAY : 0) +
        (sameType ? 8 : 0) +
        soundScore(word, target.entry) +
        lookAlikeScore(word.word, answer) +
        (fromSong(word, target.songId) ? 2 : 0) +
        // After an apostrophe only vowel-starting options are as hard to rule out, so they come first
        (target.afterElision && startsWithVowel(word.word) ? ELISION_VOWEL : 0),
    });
  }
  // Heard, two options said the same way are both wrong at a glance, so only one of them is offered
  const picked: { word: string; heard: string[] }[] = [];
  for (const c of pickBest(candidates, candidates.length, random)) {
    if (picked.length === QUIZ_RULES.options - 1) break;
    if (!picked.some((p) => soundAlike(p.heard, c.heard))) picked.push(c);
  }
  return finish(answer, picked.map((p) => p.word), random, target.byEar ? 1 : 2);
}

const ACCENTED_SCRIPTS = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{M}\s'-]+$/u;

const typedForm = (text: string) =>
  plainHyphens(text.normalize('NFC'))
    // Invisible characters (zero-width spaces, soft hyphens, direction marks) that lyrics sites leave in words
    .replace(/[\p{Cf}\u00AD]/gu, '')
    .replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ')
    // Russian stress marks are a reading aid, not spelling
    .replace(/([Ѐ-ӿ])́/g, '$1');

const withoutAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss');

/**
 * How a typed answer compares to the word: right, right but for its accents (still counted, e.g.
 * "corazon" for corazón), or wrong. Case, edge punctuation and a hyphen left out don't matter. Accents only fold in
 * Latin, Cyrillic and Greek words, since a kana's dakuten or a Hangul syllable isn't an accent.
 */
const LOOKALIKES: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ɡ: 'g', ο: 'o', α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ρ: 'p', υ: 'u' };
/** Cyrillic/Greek letters that look like Latin ones, so a word with one pasted in still matches what's typed */
const foldLookalikes = (text: string) => (/\p{Script=Latin}/u.test(text) ? text.replace(/[а-яіјѕԁɡο-ωα]/gu, (c) => LOOKALIKES[c] ?? c) : text);

export function checkTypedAnswer(typed: string, answer: string, mustCapitalize = false): 'right' | 'accents' | 'capital' | 'wrong' {
  let a = typedForm(typed);
  let b = typedForm(answer);
  if (a !== b && foldLookalikes(a) === foldLookalikes(b)) {
    a = foldLookalikes(a);
    b = foldLookalikes(b);
  }
  if (!a) return 'wrong';
  const right = matchesWithoutHyphens(a, b);
  const close = right || (ACCENTED_SCRIPTS.test(b) && matchesWithoutHyphens(withoutAccents(a), withoutAccents(b)));
  // A German noun is written with a capital, so a lowercase try is wrong even when the letters match
  if (close && mustCapitalize) {
    const first = typed.trim().replace(/^[^\p{L}\p{N}]+/u, '').charAt(0);
    if (first !== first.toUpperCase() || first === first.toLowerCase()) return 'capital';
  }
  if (right) return 'right';
  return close ? 'accents' : 'wrong';
}

export type TypedResult = ReturnType<typeof checkTypedAnswer>;

/**
 * The text in a typed quiz's answer box, kept outside React state so Check always reads what's in the
 * box now. On a phone the last letter (or the keyboard's word being composed, committed when the box
 * loses focus) can land after Check or Done was pressed, and a handler made on the render before it
 * still held the shorter text: "senz" was checked and marked Wrong while the box, and the answer
 * card, showed "senza" (LYR-1). Once checked, the text is locked, so the shown answer is always the
 * one that was checked.
 */
export interface TypedAnswerBox {
  readonly text: string;
  /** Takes a change from the box; false once the answer is checked, when it's ignored */
  change(text: string): boolean;
  /** Checks what's in the box now against the word, and locks it */
  check(answer: string, mustCapitalize?: boolean): { text: string; result: TypedResult };
  /** Locks the box without checking it (I don't remember, or a spoken answer) */
  lock(): string;
}

export function typedAnswerBox(initial = '', locked = false): TypedAnswerBox {
  let text = initial;
  let done = locked;
  return {
    get text() {
      return text;
    },
    change(next) {
      if (done) return false;
      text = next;
      return true;
    },
    check(answer, mustCapitalize = false) {
      done = true;
      return { text, result: checkTypedAnswer(text, answer, mustCapitalize) };
    },
    lock() {
      done = true;
      return text;
    },
  };
}

/** A typed answer right but for its accents is worth half of what a clean one is (at least a half) */
export const accentPoints = (points: number) => Math.max(0.5, points / 2);

const spokenForm = (text: string) => withoutAccents(typedForm(text)).replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Whether what a speech recognizer heard counts as the word. Looser than typing, since a recognizer
 * can't hear capitals, accents, apostrophes or hyphens and often mishears a letter: any of its guesses
 * counts, spacing and punctuation are ignored (j'ai = jai = j ai), the word may sit among extra words
 * it heard, and a long enough word may be one letter off, though not by leaving out an elided start:
 * "amore" isn't l'amore (LYR-626).
 */
export function checkSpokenAnswer(heardAlternatives: string[], answer: string): boolean {
  const target = spokenForm(answer);
  if (!target) return false;
  const allowed = target.length >= 10 ? 2 : target.length >= 4 ? 1 : 0;
  // Voiced and unvoiced pairs are easy to mishear (b/p, d/t, g/k), so they count as the same sound
  const soft = (t: string) => t.replace(/b/g, 'p').replace(/d/g, 't').replace(/g/g, 'k');
  const softTarget = soft(target);
  // The word without its elided start, e.g. amore of l'amore, or l’amore with a curly apostrophe
  const rest = splitElisionParts(answer.replace(/[\u2018\u2019\u02BC]/g, "'"))?.pop();
  const softRest = rest ? soft(spokenForm(rest)) : null;
  return heardAlternatives.some((heard) => {
    const forms = [spokenForm(heard), ...heard.split(/\s+/).map(spokenForm)].filter(Boolean);
    return forms.some(
      (f) =>
        f === target ||
        soft(f) === softTarget ||
        (allowed > 0 && soft(f) !== softRest && Math.abs(f.length - target.length) <= allowed && editDistance(soft(f), softTarget) <= allowed)
    );
  });
}

/** The guess nearest the word, e.g. the one to show as "Heard" */
export function closestHeard(heardAlternatives: string[], answer: string): string {
  const target = spokenForm(answer);
  let best = heardAlternatives[0] ?? '';
  let bestDistance = Infinity;
  for (const heard of heardAlternatives) {
    for (const part of [heard, ...heard.split(/\s+/)]) {
      const f = spokenForm(part);
      if (!f) continue;
      const d = editDistance(f, target);
      if (d < bestDistance) {
        bestDistance = d;
        best = part.trim();
      }
    }
  }
  return best;
}

/**
 * Marks which letters of the word and of what was heard line up, by the longest run of letters they
 * share in order (case, accents and punctuation ignored). Symbols are kept as they were written.
 */
export function alignSpoken(heard: string, answer: string): { heard: { char: string; hit: boolean }[]; word: { char: string; hit: boolean }[] } {
  const fold = (c: string) => withoutAccents(c.toLowerCase());
  const letters = (text: string) => Array.from(text).map((char) => ({ char, key: /[\p{L}\p{N}]/u.test(char) ? fold(char) : '' }));
  const a = letters(heard);
  const b = letters(answer);
  const ai = a.filter((x) => x.key);
  const bi = b.filter((x) => x.key);
  const dp = Array.from({ length: ai.length + 1 }, () => new Array<number>(bi.length + 1).fill(0));
  for (let i = ai.length - 1; i >= 0; i--)
    for (let j = bi.length - 1; j >= 0; j--) dp[i][j] = ai[i].key === bi[j].key ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hitA = new Set<object>();
  const hitB = new Set<object>();
  let i = 0;
  let j = 0;
  while (i < ai.length && j < bi.length) {
    if (ai[i].key === bi[j].key) {
      hitA.add(ai[i++]);
      hitB.add(bi[j++]);
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return {
    heard: a.map((x) => ({ char: x.char, hit: hitA.has(x) })),
    word: b.map((x) => ({ char: x.char, hit: !x.key || hitB.has(x) })),
  };
}

/** A Recalled word's lyric quiz is typed, since picking it out of a few is what Recognized proved */
export const isTypedQuiz = (level: MasteryLevel | undefined, kind: QuizKind) => kind === 'lyric' && level === 'Recalled';

/** Points a right answer is worth: picked 1, typed from the meaning or line (no IPA given) 2, said out loud (no IPA given) 3 */
export const answerPoints = (how: 'picked' | 'typed' | 'spoken') => (how === 'spoken' ? 3 : how === 'typed' ? 2 : 1);

/** The quick answer note for `word` as it was before the answer, `after` with the answer counted */
function skipNote(word: WordEntry, after: WordEntry, typeId: string, now: number, definition?: string): string | undefined {
  const { changes, skips } = easyChanges(word, after, typeId, now, definition);
  const keys = meaningKeys(word);
  const key = meaningFor(word, definition);
  if (!key || keys.length < 2) return quickNote(skips, undefined, hasFirstTryBonus(typeId));
  const text = wordMeanings(word.contexts ?? []).saved.find((m) => m.key === key)?.text ?? key;
  return quickNote(skips, { text, average: skillPoints({ ...after, ...changes }, 'meaning') ?? 0, count: keys.length }, hasFirstTryBonus(typeId));
}

/** What the result says about an answer being quick (LYR-285), for the word as it was before it */
export function answerQuickNote(word: WordEntry, typeId: string | undefined, correct: boolean, hinted: boolean, now: number, seconds: number | undefined, definition?: string, firstTry?: boolean): string | undefined {
  if (!earnsBonus(typeId, correct, hinted, seconds, firstTry)) return undefined;
  const after = { ...word, ...afterTypeAnswer(word, typeId, correct, hinted, now, definition) };
  return skipNote(word, after, typeId!, now, definition);
}

/** answerQuickNote for one saved word in a whole-line answer */
export function lineQuickNote(word: WordEntry, lineTypeId: string, correct: boolean, now: number, seconds: number | undefined, definition?: string): string | undefined {
  if (!isEasyAnswer(lineTypeId, correct, false, seconds)) return undefined;
  const after = { ...word, ...afterLineAnswer(word, lineTypeId, correct, now, definition) };
  return skipNote(word, after, lineTypeId, now, definition);
}
