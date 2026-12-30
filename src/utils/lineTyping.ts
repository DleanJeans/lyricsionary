import type { WordPlace } from './automaticIgnores';
import type { WordEntry } from '../types';
import { checkDictation, type DictationResult } from './dictation';
import { lineWordsAt } from './lineQuiz';
import { countsSkill, skillScores, wordScore } from './skills';

/**
 * Whole-line typing quizzes: the whole line typed, from hearing it on Spotify ('listen', Writing +
 * Listening) or from its translation ('translate', Writing + Meaning). Every saved word in it under
 * 100% counts on its own, right or wrong, so one line moves several due words along.
 */
export type LineTypingMode = 'listen' | 'translate';

export const LINE_TYPE_IDS: Record<LineTypingMode, string> = { listen: 'line-listen', translate: 'line-translate' };

/** What a line needs of every saved word in it: Meaning at least this */
export const LINE_MIN_MEANING = 50;
/** ...and Listening at least this, for a word with a recording (one without is heard in the line) */
export const LINE_MIN_LISTENING = 25;

/** A saved word in the line that the quiz scores, with where each of its spots is */
export interface LineTypingWord {
  entry: WordEntry;
  spots: { start: number; end: number }[];
}

export interface LineTypingSetup {
  /** The saved words under 100%, each once, in line order */
  graded: LineTypingWord[];
  /** The line's words, for the dashes hinting at how many there are; saved marks the scored ones */
  slots: { length: number; scored: boolean }[];
}

/**
 * The words a line's typing quiz scores, or null when the line can't be asked: it has fewer than 3
 * words, a word that's neither saved nor ignored, a saved word under LINE_MIN_MEANING Meaning or
 * (with a recording) under LINE_MIN_LISTENING Listening, or no more than half its words are saved
 * words under 100%
 */
export function lineTypingSetup(
  line: string,
  findEntry: (word: string) => WordEntry | undefined,
  isIgnored: (word: string) => boolean
): LineTypingSetup | null {
  const words = lineWordsAt(line, (candidate) => !!findEntry(candidate));
  if (words.length < 3) return null;
  const graded = new Map<string, LineTypingWord>();
  const slots: LineTypingSetup['slots'] = [];
  let scoredWords = 0;
  for (const word of words) {
    const entry = findEntry(word.text);
    if (!entry) {
      if (!isIgnored(word.text)) return null;
      slots.push({ length: word.text.length, scored: false });
      continue;
    }
    const scores = skillScores(entry);
    if ((scores.meaning ?? 0) < LINE_MIN_MEANING) return null;
    if (countsSkill(entry, 'listening') && (scores.listening ?? 0) < LINE_MIN_LISTENING) return null;
    const scored = wordScore(entry) < 100;
    slots.push({ length: word.text.length, scored });
    if (!scored) continue;
    scoredWords++;
    const spot = { start: word.start, end: word.end };
    const kept = graded.get(entry.id);
    if (kept) kept.spots.push(spot);
    else graded.set(entry.id, { entry, spots: [spot] });
  }
  if (scoredWords * 2 <= words.length) return null;
  return { graded: [...graded.values()], slots };
}

export interface LineTypingResult {
  dictation: DictationResult;
  /** Each scored word's id and whether every spot of it was typed right (accents only off counts) */
  verdicts: { id: string; correct: boolean }[];
}

/** Checks a typed line: case, punctuation and accents don't count against it, a missed word does */
export function checkLineTyping(line: string, typed: string, graded: LineTypingWord[]): LineTypingResult {
  const dictation = checkDictation(line, typed);
  const verdicts = graded.map(({ entry, spots }) => ({
    id: entry.id,
    correct: spots.every((spot) => {
      const covering = dictation.words.filter((w) => w.start < spot.end && w.start + w.text.length > spot.start);
      return covering.length > 0 && covering.every((w) => w.mark !== 'missed');
    }),
  }));
  return { dictation, verdicts };
}

// What Review reads from the app's state to pick lines, set by the store as it changes: the ignored
// words (by song language) and whether what plays songs can play a line on its own
let ignoredChecker: (word: string, language: string, place?: WordPlace) => boolean = () => false;
let linesByEar = false;
export function setLineTypingEnv(env: { isIgnored?: (word: string, language: string, place?: WordPlace) => boolean; linesByEar?: boolean }) {
  if (env.isIgnored) ignoredChecker = env.isIgnored;
  if (env.linesByEar !== undefined) linesByEar = env.linesByEar;
}
export const isIgnoredForLines = (word: string, language: string, place?: WordPlace) => ignoredChecker(word, language, place);
export const canListenToLines = () => linesByEar;
