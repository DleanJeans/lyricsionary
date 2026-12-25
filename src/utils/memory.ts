import { FSRS7Model, FSRS7_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-7';
import type { WordEntry, WordEvent } from '../types';
import { countsSkill, isEasyAnswer, isHardSaid, meaningKeys, SKILLS, skillType, type Skill } from './skills';

/**
 * How well each skill of a saved word is remembered, by FSRS-7 (LYR-281). The answers in the word's
 * history are the truth: memory is worked out again from them, so two devices' answers joined by sync
 * give one memory. Nothing in the app is timed by it yet.
 */

/** What FSRS knows of one skill after its last answer (`at`) */
export interface SkillMemory {
  stability: number;
  stabilityFast: number;
  difficulty: number;
  at: number;
}

/**
 * A word's memory after its answers up to `at`: Meaning has one for each meaning, by meaningKey ('' for
 * a word with none written), the other skills one each. On a word it's the checkpoint of the answers
 * its history no longer has room for.
 */
export interface WordMemory {
  at: number;
  meanings: Record<string, SkillMemory>;
  skills: Partial<Record<Exclude<Skill, 'meaning'>, SkillMemory>>;
}

/** What memory is worked out from */
export type MemoryWord = Pick<WordEntry, 'contexts' | 'history' | 'memory'>;

/** How likely a word should still be known when its check comes */
export const RECALL_TARGET = 0.9;
/** FSRS-7 asks again within minutes after a miss on a new word; a check waits a day at least */
export const MIN_CHECK_DAYS = 1;

const DAY_MS = 24 * 60 * 60 * 1000;
const model = FSRS7Model.create({ config: { weights: FSRS7_DEFAULT_WEIGHTS } });

/** FSRS's grades: Again, Hard, Good, Easy */
export type Grade = 1 | 2 | 3 | 4;

/**
 * An answer's grade: wrong is Again, right with a hint or close is Hard, right is Good. Easy takes a quick
 * answer typed or said on a hard quiz: a quick pick may be a guess, right one time in four.
 */
export function gradeOf(event: Pick<WordEvent, 'type' | 'correct' | 'hinted' | 'hints' | 'seconds'>): Grade {
  if (!event.correct) return 1;
  if (event.hinted || event.hints) return 2;
  return isHardSaid(event.type) && isEasyAnswer(event.type, true, false, event.seconds) ? 4 : 3;
}

/**
 * The meaning an answer about `key` counts for: a word with one meaning has only that one, and an answer
 * that names none is about the first. None for a meaning the word no longer has.
 */
const meaningOf = (keys: string[], key: string | undefined): string | undefined =>
  keys.length < 2 || !key ? keys[0] ?? '' : keys.includes(key) ? key : undefined;

/** Memory after more answers; ones up to `from.at` are in it already, and are left out */
function replay(from: WordMemory | undefined, events: WordEvent[], keys: string[]): WordMemory {
  const memory: WordMemory = { at: from?.at ?? 0, meanings: {}, skills: { ...from?.skills } };
  // The word's meanings may have changed since the checkpoint
  for (const [was, m] of Object.entries(from?.meanings ?? {})) {
    const key = meaningOf(keys, was);
    if (key !== undefined && !(memory.meanings[key]?.at >= m.at)) memory.meanings[key] = m;
  }
  const start = memory.at;
  const answers = events.filter((e) => e.kind && e.correct !== undefined && !e.retry && e.at > start).sort((a, b) => a.at - b.at);
  for (const event of answers) {
    const grade = gradeOf(event);
    const answered = (was: SkillMemory | undefined): SkillMemory => ({
      ...model.step({ memoryState: was ?? null, elapsedDays: was ? (event.at - was.at) / DAY_MS : 0, rating: grade }),
      at: event.at,
    });
    // Answers from before quiz types were kept count as Meaning
    const tested: Skill[] = skillType(event.type)?.skills ?? ['meaning'];
    // A wrong answer says only that the quiz's main skill was missed
    for (const skill of event.correct ? tested : tested.slice(0, 1)) {
      if (skill !== 'meaning') memory.skills[skill] = answered(memory.skills[skill]);
      else {
        const key = meaningOf(keys, event.meaningKey);
        if (key !== undefined) memory.meanings[key] = answered(memory.meanings[key]);
      }
    }
    memory.at = event.at;
  }
  return memory;
}

const keysOf = (word: Pick<MemoryWord, 'contexts'>) => meaningKeys({ language: '', contexts: word.contexts });

// Kept by the word itself: the store makes a new object for a word that changes
const remembered = new WeakMap<object, WordMemory>();

/** The word's memory, from its checkpoint and the answers in its history */
export function wordMemory(word: MemoryWord): WordMemory {
  let memory = remembered.get(word);
  if (!memory) remembered.set(word, (memory = replay(word.memory, word.history ?? [], keysOf(word))));
  return memory;
}

/** Works out many words' memory ahead of need, a few milliseconds at a time so a phone stays smooth */
export async function rememberWords(words: MemoryWord[], pause: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0)), stepMs = 8): Promise<void> {
  let start = Date.now();
  for (const word of words) {
    wordMemory(word);
    if (Date.now() - start < stepMs) continue;
    await pause();
    start = Date.now();
  }
}

/** The word's checkpoint once `dropped`, its oldest answers, leave its history */
export const foldedMemory = (word: MemoryWord, dropped: WordEvent[]): WordMemory => replay(word.memory, dropped, keysOf(word));

/** One checkpoint of two, for a word changed on two devices or two forms made one: each skill's latest */
export function mergeMemory(a: WordMemory | undefined, b: WordMemory | undefined): WordMemory | undefined {
  if (!a || !b) return a ?? b;
  const latest = <T extends Partial<Record<string, SkillMemory>>>(x: T, y: T): T => {
    const merged: Partial<Record<string, SkillMemory>> = { ...x };
    for (const [key, m] of Object.entries(y)) if (m && !((merged[key]?.at ?? -1) >= m.at)) merged[key] = m;
    return merged as T;
  };
  return { at: Math.max(a.at, b.at), meanings: latest(a.meanings, b.meanings), skills: latest(a.skills, b.skills) };
}

/** The chance the skill is still known, 0 to 1 */
export const recallAt = (memory: SkillMemory, now: number): number => model.forgettingCurve(memory, Math.max(0, now - memory.at) / DAY_MS);

/** When the chance falls to the target, a day after the last answer at the soonest */
export const nextCheckAt = (memory: SkillMemory, target = RECALL_TARGET): number =>
  memory.at + Math.max(MIN_CHECK_DAYS, model.nextInterval(memory, target)) * DAY_MS;

export interface SkillCheck {
  skill: Skill;
  /** Which meaning (meaningKey), on a word with several */
  meaning?: string;
  /** None until the skill is first answered */
  memory?: SkillMemory;
  /** When to check it; a skill never answered, e.g. on a word set to 100% by hand, goes by the word's refresh */
  next?: number;
}

/** Each skill of the word that counts toward its score, and each of its meanings, with its next check */
export function skillChecks(word: WordEntry, target = RECALL_TARGET): SkillCheck[] {
  const { meanings, skills } = wordMemory(word);
  const check = (skill: Skill, memory: SkillMemory | undefined, meaning?: string): SkillCheck => ({
    skill,
    ...(meaning !== undefined ? { meaning } : {}),
    ...(memory ? { memory } : {}),
    next: memory ? nextCheckAt(memory, target) : word.refresh?.next,
  });
  const keys = keysOf(word);
  return SKILLS.filter((s) => countsSkill(word, s)).flatMap((skill) => {
    if (skill !== 'meaning') return [check(skill, skills[skill])];
    if (keys.length < 2) return [check(skill, meanings[keys[0] ?? ''])];
    return keys.map((key) => check(skill, meanings[key], key));
  });
}
