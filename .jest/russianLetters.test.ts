import { RUSSIAN_LESSONS, RUSSIAN_LETTERS } from '../src/languages/russianAlphabet';
import { RUSSIAN_STROKES } from '../src/languages/russianStrokes';
import { goalStreak, dailyWordCounts } from '../src/utils/languageStreaks';
import {
  ALPHABET,
  answerLetter,
  dueLetters,
  introduceLetters,
  isKnownLetter,
  LETTER_CHECK_MS,
  LETTER_WAIT_MS,
  letterStreakWords,
  markKnownLetters,
  mergeLetters,
  nextLesson,
  practiceWord,
  readableCount,
  readOptions,
  traced,
  typedInWords,
  type LetterProgress,
  type Point,
} from '../src/utils/letters';
import { SYNCED_KEYS } from '../src/services/sync/records';
import type { WordEntry } from '../src/types';

const common: string[] = require('../src/data/vocabTest/ru.json').words;
const NOW = new Date(2026, 11, 28, 12).getTime();

describe('Russian alphabet course', () => {
  it('teaches all 33 letters once, each with data and strokes to trace', () => {
    expect(new Set(ALPHABET).size).toBe(33);
    for (const c of ALPHABET) {
      expect(RUSSIAN_LETTERS[c].word).toContain(c);
      expect(RUSSIAN_STROKES[c].length).toBeGreaterThan(0);
    }
  });

  it('reads more common words after each lesson', () => {
    const met = new Set<string>();
    const counts = RUSSIAN_LESSONS.map((l) => {
      for (const c of l.letters) met.add(c);
      return readableCount(common.slice(0, 1000), met);
    });
    expect(readableCount(common, new Set(ALPHABET))).toBeGreaterThan(900);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
  });

  it('asks a letter its four quizzes, 4 hours apart, then checks it after 30 days', () => {
    let p: LetterProgress = introduceLetters({}, ['р'], NOW);
    expect(dueLetters(p, NOW, { ear: true })).toEqual([]);
    let at = NOW;
    for (const quiz of ['sound', 'ear', 'word', 'typed'] as const) {
      at += LETTER_WAIT_MS;
      expect(dueLetters(p, at, { ear: true })).toEqual([{ letter: 'р', quiz }]);
      p = answerLetter(p, 'р', quiz, true, at);
    }
    expect(isKnownLetter(p.р, true)).toBe(true);
    expect(dueLetters(p, at + LETTER_CHECK_MS - 1, { ear: true })).toEqual([]);
    expect(dueLetters(p, at + LETTER_CHECK_MS, { ear: true })).toEqual([{ letter: 'р', quiz: 'typed' }]);
    // Typed right in a word meanwhile: no check needed yet
    expect(dueLetters(p, at + LETTER_CHECK_MS, { ear: true, fresh: { р: at + 1000 } })).toEqual([]);
    // A miss is asked again at once
    const missed = answerLetter(p, 'р', 'typed', false, at + LETTER_CHECK_MS);
    expect(dueLetters(missed, at + LETTER_CHECK_MS, { ear: true })).toEqual([{ letter: 'р', quiz: 'typed' }]);
  });

  it('skips By ear without a voice and follows the ticked skills', () => {
    const p = answerLetter({}, 'а', 'sound', true, NOW);
    const later = NOW + LETTER_WAIT_MS;
    expect(dueLetters(p, later, { ear: false })[0].quiz).toBe('word');
    expect(dueLetters(p, later, { ear: true, skills: ['writing'] })[0].quiz).toBe('typed');
    expect(dueLetters(p, later, { ear: true, skills: ['speaking'] })).toEqual([]);
  });

  it('marks letters already known, to be checked once by typing', () => {
    const p = markKnownLetters({}, ['а', 'к'], NOW);
    expect(dueLetters(p, NOW, { ear: true }).map((d) => d.quiz)).toEqual(['typed', 'typed']);
    expect(nextLesson(p)).toBe(0);
  });

  it('counts a letter like a word for the goal and streak', () => {
    let p: LetterProgress = {};
    for (const c of 'акмот') p = answerLetter(p, c, 'sound', true, NOW);
    p = answerLetter(p, 'а', 'ear', true, NOW + 1);
    const counts = dailyWordCounts(letterStreakWords(p)).get('russian');
    expect(goalStreak(counts, 5, NOW + 2).met).toBe(true);
    expect(goalStreak(counts, 5, NOW + 2).today).toBe(5);
    expect(letterStreakWords(p, NOW)).toEqual([]);
  });

  it('keeps letters fresh from words typed right', () => {
    const word = { word: 'Мама', language: 'Russian', history: [{ at: NOW, kind: 'lyric', type: 'lyric-typed', correct: true }] } as unknown as WordEntry;
    expect(typedInWords([word])).toEqual({ м: NOW, а: NOW });
  });

  it('picks a practice word of letters already met, the user\'s own first', () => {
    const met = new Set('акмот');
    const sources = { saved: [{ word: 'Комната', meaning: 'room' }], lines: ['мама там'], common };
    expect(practiceWord('н', met, sources)).toEqual({ word: 'комната', meaning: 'room', own: true });
    expect(['мама', 'там']).toContain(practiceWord('м', met, { ...sources, saved: [] }).word);
    expect(practiceWord('ъ', met, { saved: [], lines: [], common: [] }).word).toBe('объект');
  });

  it('offers the right reading once among four', () => {
    const options = readOptions('ресторан');
    expect(options).toHaveLength(4);
    expect(new Set(options).size).toBe(4);
    expect(options).toContain('ryestoran');
  });

  it('measures a tracing', () => {
    const letter: Point[][] = [[[0, 0], [100, 0]]];
    expect(traced(letter, [[[0, 2], [100, 2]]], 10)).toEqual({ covered: 100, off: false });
    expect(traced(letter, [[[0, 0], [40, 0]]], 10).covered).toBeLessThan(75);
    expect(traced(letter, [[[0, 80], [100, 80]]], 10).off).toBe(true);
  });

  it('syncs, keeping the answers of both devices', () => {
    expect(SYNCED_KEYS).toContain('letters');
    const a = answerLetter({}, 'а', 'sound', true, NOW);
    const b = answerLetter(a, 'а', 'ear', true, NOW + 5);
    const merged = mergeLetters(a, b);
    expect(merged.а.got).toEqual(['sound', 'ear']);
    expect(merged.а.log).toHaveLength(2);
  });
});
