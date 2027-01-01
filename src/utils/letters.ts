// The alphabet course's progress and quizzes (LYR-611). Letters are never words: they're saved apart, in each
// profile, and never touch Words, the CEFR level, word counts, word scores or Anki. They only count, like a word,
// for the day's goal and the streak.
import { ALPHABETS, alphabetOf, alphabetOfWord, type Alphabet } from '../languages/alphabets';
import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { shuffle } from './shuffle';
import { skillType, type Skill } from './skills';

export const LETTERS_KEY = '@lyricsionary_letters';

export type LetterQuiz = 'sound' | 'ear' | 'word' | 'typed';
/** The four steps to a known letter, easiest first */
export const LETTER_QUIZZES: LetterQuiz[] = ['sound', 'ear', 'word', 'typed'];
export const LETTER_QUIZ_SKILL: Record<LetterQuiz, Skill> = { sound: 'meaning', ear: 'listening', word: 'meaning', typed: 'writing' };
export const LETTER_QUIZ_NAME: Record<LetterQuiz, string> = { sound: 'Pick the sound', ear: 'By ear', word: 'Read the word', typed: 'Type the word' };

/** The wait words have between quizzes, and the check a known one gets */
export const LETTER_WAIT_MS = 4 * 60 * 60 * 1000;
export const LETTER_CHECK_MS = 30 * 24 * 60 * 60 * 1000;
const LOG_KEPT = 40;

export interface LetterState {
  /** The quizzes answered right */
  got: LetterQuiz[];
  /** When it's asked next, while not known */
  due: number;
  /** When it was last answered right, or met */
  at: number;
  /** Its answers, for the day's goal */
  log?: { at: number; quiz: LetterQuiz; right: boolean }[];
}

export type LetterProgress = Record<string, LetterState>;

export const isLetterProgress = (value: unknown): value is LetterProgress =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.values(value).every((s: any) => !!s && Array.isArray(s.got) && typeof s.due === 'number' && typeof s.at === 'number');

/** `ear`: the device has the language's voice. Without one By ear is skipped */
export const isKnownLetter = (state: LetterState | undefined, ear: boolean) =>
  !!state && LETTER_QUIZZES.every((q) => state.got.includes(q) || (q === 'ear' && !ear));

export const knownLetters = (alphabet: Alphabet, progress: LetterProgress, ear: boolean) => alphabet.all.filter((c) => isKnownLetter(progress[c], ear)).length;

/** The next lesson to take: the first with a letter not met yet; -1 once all are */
export const nextLesson = (alphabet: Alphabet, progress: LetterProgress) => alphabet.lessons.findIndex((l) => [...l.letters].some((c) => !progress[c]));

/** Lessons met: letters are met in order, so what can be read grows with them */
export const metLetters = (progress: LetterProgress) => new Set(Object.keys(progress));

/** How many of the common words (two letters or more in Russian) can be read with these letters */
export const readableCount = (words: readonly string[], letters: Set<string>) =>
  words.filter((w) => {
    const alphabet = alphabetOfWord(w);
    return w.length >= alphabet.shortest && alphabet.lettersOf(w).every((c) => letters.has(c));
  }).length;

/** A letter's color in the word list: known, met but not known yet, or not met */
export type LetterStage = 'known' | 'learning' | 'new';
export const letterStage = (state: LetterState | undefined, ear: boolean): LetterStage => (!state ? 'new' : isKnownLetter(state, ear) ? 'known' : 'learning');

export interface WordsByLetters {
  readable: string[];
  /** The rest by how many different letters they still need, closest first; 3 is three or more */
  partly: { missing: 1 | 2 | 3; words: string[] }[];
}

/** The common words split by what these letters read, each part in the list's order (LYR-611) */
export function splitByLetters(words: readonly string[], letters: Set<string>): WordsByLetters {
  const parts: string[][] = [[], [], [], []];
  for (const w of words) {
    const alphabet = alphabetOfWord(w);
    if (w.length < alphabet.shortest) continue;
    parts[Math.min(3, new Set(alphabet.lettersOf(w).filter((c) => !letters.has(c))).size)].push(w);
  }
  return { readable: parts[0], partly: ([1, 2, 3] as const).filter((n) => parts[n].length).map((n) => ({ missing: n, words: parts[n] })) };
}

export function introduceLetters(progress: LetterProgress, letters: string[], now: number): LetterProgress {
  const next = { ...progress };
  for (const c of letters) next[c] ??= { got: [], due: now + LETTER_WAIT_MS, at: now };
  return next;
}

/** "I know some": Review asks each of them once, typed */
export function markKnownLetters(progress: LetterProgress, letters: string[], now: number): LetterProgress {
  const next = { ...progress };
  for (const c of letters) next[c] = { ...next[c], got: ['sound', 'ear', 'word'], due: now, at: now };
  return next;
}

/** `later`: a miss waits too (a lesson's quick check), where Review asks it again */
export function answerLetter(progress: LetterProgress, letter: string, quiz: LetterQuiz, right: boolean, now: number, later = false): LetterProgress {
  const state = progress[letter] ?? { got: [], due: now, at: now };
  const got = right ? [...new Set([...state.got, quiz])] : state.got.filter((q) => q !== quiz);
  const log = [...(state.log ?? []), { at: now, quiz, right }].slice(-LOG_KEPT);
  return { ...progress, [letter]: { got, log, at: right ? now : state.at, due: right || later ? now + LETTER_WAIT_MS : now } };
}

/** Reading a word right counts for every letter met in it */
export function readRight(progress: LetterProgress, word: string, now: number): LetterProgress {
  const next = { ...progress };
  for (const c of new Set(alphabetOfWord(word).lettersOf(word))) {
    const state = next[c];
    if (state) next[c] = { ...state, got: [...new Set<LetterQuiz>([...state.got, 'word'])], at: now };
  }
  return next;
}

/** When each letter was last typed right inside a word of its language in Review, which keeps a known letter fresh */
export function typedInWords(words: readonly WordEntry[]): Record<string, number> {
  const at: Record<string, number> = {};
  for (const w of words) {
    const alphabet = w.history?.length ? ALPHABETS.find((a) => a.id === languageKey(w.language)) : undefined;
    if (!alphabet) continue;
    let last = 0;
    for (const e of w.history!) {
      if (e.correct && e.type && e.at > last && skillType(e.type)?.skills.includes('writing')) last = e.at;
    }
    if (!last) continue;
    for (const c of alphabet.lettersOf(w.word.toLowerCase())) if (!(at[c] >= last)) at[c] = last;
  }
  return at;
}

export interface DueLetter {
  letter: string;
  quiz: LetterQuiz;
}

export interface LetterAsk {
  alphabet: Alphabet;
  /** The ticked skills; all when left out */
  skills?: readonly Skill[];
  ear: boolean;
  fresh?: Record<string, number>;
}

/** The letters due now, in the lessons' order, each with the quiz it's asked */
export function dueLetters(progress: LetterProgress, now: number, { alphabet, skills, ear, fresh = {} }: LetterAsk): DueLetter[] {
  const asked = (q: LetterQuiz) => (ear || q !== 'ear') && (!skills || skills.includes(LETTER_QUIZ_SKILL[q]));
  return alphabet.all.flatMap((letter) => {
    const state = progress[letter];
    if (!state) return [];
    let quiz: LetterQuiz | undefined;
    if (isKnownLetter(state, ear)) {
      if (now >= Math.max(state.at, fresh[letter] ?? 0) + LETTER_CHECK_MS) quiz = asked('typed') ? 'typed' : LETTER_QUIZZES.find(asked);
    } else if (now >= state.due) {
      quiz = LETTER_QUIZZES.find((q) => !state.got.includes(q) && asked(q));
    }
    return quiz ? [{ letter, quiz }] : [];
  });
}

/** The letters' answers as words are counted for the day's goal and the streak; `before` leaves out later ones */
export function letterStreakWords(progress: LetterProgress, before = Infinity): WordEntry[] {
  return Object.entries(progress).flatMap(([letter, state]) => {
    const history = (state.log ?? []).filter((e) => e.at < before).map((e) => ({ at: e.at, kind: 'meaning' as const, correct: e.right }));
    return history.length ? [{ id: `letter:${letter}`, word: letter, language: alphabetOf(letter).language, pronunciation: '', contexts: [], lastLookedUp: 0, history }] : [];
  });
}

/** Both devices' letters: the state answered or met last, with the answers of both */
export function mergeLetters(local: LetterProgress, remote: LetterProgress): LetterProgress {
  const merged: LetterProgress = { ...remote };
  const touched = (s: LetterState) => Math.max(s.at, s.due, ...(s.log ?? []).map((e) => e.at));
  for (const [letter, mine] of Object.entries(local)) {
    const theirs = merged[letter];
    if (!theirs) {
      merged[letter] = mine;
      continue;
    }
    const log = new Map([...(theirs.log ?? []), ...(mine.log ?? [])].map((e) => [`${e.at}|${e.quiz}`, e]));
    merged[letter] = {
      ...(touched(theirs) > touched(mine) ? theirs : mine),
      log: [...log.values()].sort((a, b) => a.at - b.at).slice(-LOG_KEPT),
    };
  }
  return merged;
}

// --- Quizzes

export interface PracticeWord {
  word: string;
  meaning?: string;
  /** Where it came from: the user's own words or lines, or the language's common words */
  own: boolean;
}

export interface WordSources {
  /** Saved words of the language, with their meaning */
  saved: { word: string; meaning?: string }[];
  /** Its lines from songs and snippets */
  lines: string[];
  common: readonly string[];
}

export const lineTokens = (line: string, alphabet: Alphabet) => line.toLowerCase().split(alphabet.between).filter(Boolean);

/** A word to practise the letter in, made only of letters met (and it); the letter's own when none fits */
export function practiceWord(letter: string, met: Set<string>, sources: WordSources, random = Math.random): PracticeWord {
  const alphabet = alphabetOf(letter);
  const fits = (w: string) => {
    if (!alphabet.suits(w)) return false;
    const letters = alphabet.lettersOf(w);
    return letters.includes(letter) && letters.every((c) => c === letter || met.has(c));
  };
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const saved = sources.saved.map((s) => ({ ...s, word: s.word.toLowerCase() })).filter((s) => fits(s.word));
  if (saved.length) return { ...pick(saved), own: true };
  const sung = [...new Set(sources.lines.flatMap((line) => lineTokens(line, alphabet)))].filter(fits);
  if (sung.length) return { word: pick(sung), own: true };
  const common = sources.common.filter(fits).slice(0, 12);
  if (common.length) return { word: pick(common), own: false };
  return { word: alphabet.letters[letter].word, meaning: alphabet.letters[letter].meaning, own: false };
}

/** A letter's sound, as an answer to pick */
export const soundOf = (letter: string) => {
  const { latin, says } = alphabetOf(letter).letters[letter];
  return says ?? latin;
};

/** The word's romanization and three wrong ones */
export function readOptions(word: string, random = Math.random): string[] {
  const alphabet = alphabetOfWord(word);
  const right = alphabet.latin(word);
  const wrong = new Set(alphabet.misread(word).filter((read) => read !== right));
  return shuffle([right, ...shuffle([...wrong], random).slice(0, 3)], random);
}

export const letterOptions = (letter: string, random = Math.random) => shuffle([letter, ...alphabetOf(letter).letters[letter].near], random);

export const latinReading = (word: string) => alphabetOfWord(word).latin(word);

/** What the voice says once a letter is picked for another: a wrong pick's sound first, then the right one */
export const pickedSounds = (letter: string, picked: string): string[] => (picked === letter ? [letter] : [picked, letter]).map(alphabetOf(letter).say);
