import { readFileSync } from 'fs';
import { RUSSIAN } from '../src/languages/alphabets';
import { dictionarySpelling, RUSSIAN_LESSONS, RUSSIAN_LETTERS } from '../src/languages/russianAlphabet';
import { goalStreak, dailyWordCounts } from '../src/utils/languageStreaks';
import {
  answerLetter,
  dueLetters,
  introduceLetters,
  isKnownLetter,
  LETTER_CHECK_MS,
  LETTER_WAIT_MS,
  letterStage,
  letterStreakWords,
  markKnownLetters,
  mergeLetters,
  nextLesson,
  pickedSounds,
  practiceWord,
  readableCount,
  readOptions,
  splitByLetters,
  typedInWords,
  type LetterProgress,
} from '../src/utils/letters';
import { wordsToPreload } from '../src/hooks/useBookPreload';
import { alphabetLookup, savedAlphabetWords } from '../src/utils/alphabetLookup';
import { SYNCED_KEYS } from '../src/services/sync/records';
import type { WordEntry } from '../src/types';

const ALPHABET = RUSSIAN.all;
const common: string[] = require('../src/data/vocabTest/ru.json').words;
const NOW = new Date(2026, 11, 28, 12).getTime();

describe('Russian alphabet course', () => {
  it('teaches all 33 letters once, each with a word that holds it', () => {
    expect(new Set(ALPHABET).size).toBe(33);
    for (const c of ALPHABET) {
      expect(RUSSIAN_LETTERS[c].word).toContain(c);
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

  it('counts readable words among the 1,000 most common only, as the course says', () => {
    // The hook reads storage and stores, so its list is checked in the text
    const source = readFileSync('src/hooks/useLetters.ts', 'utf8');
    expect(source).toContain('COMMON[alphabet.id]().slice(0, 1000)');
    expect(readableCount(common.slice(0, 1000), new Set('акмот'))).toBe(13);
  });

  it('splits the common words by the letters they still need, each part most common first', () => {
    const thousand = common.slice(0, 1000);
    const met = new Set('акмотеврсн');
    const { readable, partly } = splitByLetters(thousand, met);
    expect(readable).toHaveLength(readableCount(thousand, met));
    expect(readable.slice(0, 3)).toEqual(['не', 'на', 'он']);
    expect(partly.map((p) => [p.missing, p.words.length])).toEqual([[1, 264], [2, 320], [3, 336]]);
    // A letter missing twice is one letter to learn
    expect(splitByLetters(['или'], new Set('л')).partly).toEqual([{ missing: 1, words: ['или'] }]);
    expect(splitByLetters(thousand, new Set(ALPHABET)).partly).toEqual([]);
  });

  it('colors a letter by known, still learning and not met', () => {
    const p = introduceLetters({}, ['а'], NOW);
    expect(letterStage(p.б, true)).toBe('new');
    expect(letterStage(p.а, true)).toBe('learning');
    expect(letterStage({ got: ['sound', 'word', 'typed'], due: NOW, at: NOW }, true)).toBe('learning');
    // Without a Russian voice By ear is never asked
    expect(letterStage({ got: ['sound', 'word', 'typed'], due: NOW, at: NOW }, false)).toBe('known');
  });

  it('looks words up under their ё spelling, but not where both spellings are words', () => {
    expect(dictionarySpelling('еще')).toBe('ещё');
    expect(dictionarySpelling('все')).toBe('все');
    const thousand = new Set(common.slice(0, 1000));
    expect(['еще', 'ее', 'мое', 'нем', 'счет', 'ребенок'].every((w) => thousand.has(w) && dictionarySpelling(w) !== w)).toBe(true);
  });

  it('asks a letter its four quizzes, 4 hours apart, then checks it after 30 days', () => {
    let p: LetterProgress = introduceLetters({}, ['р'], NOW);
    expect(dueLetters(p, NOW, { alphabet: RUSSIAN, ear: true })).toEqual([]);
    let at = NOW;
    for (const quiz of ['sound', 'ear', 'word', 'typed'] as const) {
      at += LETTER_WAIT_MS;
      expect(dueLetters(p, at, { alphabet: RUSSIAN, ear: true })).toEqual([{ letter: 'р', quiz }]);
      p = answerLetter(p, 'р', quiz, true, at);
    }
    expect(isKnownLetter(p.р, true)).toBe(true);
    expect(dueLetters(p, at + LETTER_CHECK_MS - 1, { alphabet: RUSSIAN, ear: true })).toEqual([]);
    expect(dueLetters(p, at + LETTER_CHECK_MS, { alphabet: RUSSIAN, ear: true })).toEqual([{ letter: 'р', quiz: 'typed' }]);
    // Typed right in a word meanwhile: no check needed yet
    expect(dueLetters(p, at + LETTER_CHECK_MS, { alphabet: RUSSIAN, ear: true, fresh: { р: at + 1000 } })).toEqual([]);
    // A miss is asked again at once
    const missed = answerLetter(p, 'р', 'typed', false, at + LETTER_CHECK_MS);
    expect(dueLetters(missed, at + LETTER_CHECK_MS, { alphabet: RUSSIAN, ear: true })).toEqual([{ letter: 'р', quiz: 'typed' }]);
  });

  it('skips By ear without a voice and follows the ticked skills', () => {
    const p = answerLetter({}, 'а', 'sound', true, NOW);
    const later = NOW + LETTER_WAIT_MS;
    expect(dueLetters(p, later, { alphabet: RUSSIAN, ear: false })[0].quiz).toBe('word');
    expect(dueLetters(p, later, { alphabet: RUSSIAN, ear: true, skills: ['writing'] })[0].quiz).toBe('typed');
    expect(dueLetters(p, later, { alphabet: RUSSIAN, ear: true, skills: ['speaking'] })).toEqual([]);
  });

  it('marks letters already known, to be checked once by typing', () => {
    const p = markKnownLetters({}, ['а', 'к'], NOW);
    expect(dueLetters(p, NOW, { alphabet: RUSSIAN, ear: true }).map((d) => d.quiz)).toEqual(['typed', 'typed']);
    expect(nextLesson(RUSSIAN, p)).toBe(0);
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

  it('syncs, keeping the answers of both devices', () => {
    expect(SYNCED_KEYS).toContain('letters');
    const a = answerLetter({}, 'а', 'sound', true, NOW);
    const b = answerLetter(a, 'а', 'ear', true, NOW + 5);
    const merged = mergeLetters(a, b);
    expect(merged.а.got).toEqual(['sound', 'ear']);
    expect(merged.а.log).toHaveLength(2);
  });
});

describe('IPA on a letter card and in the word list', () => {
  it('can look up every letter\'s example word as it is written', () => {
    for (const c of ALPHABET) {
      const word = dictionarySpelling(RUSSIAN_LETTERS[c].word);
      expect(wordsToPreload([[word]], () => false, () => false)).toEqual([word]);
    }
  });

  it('shows the saved word\'s IPA, else the one from Wiktionary, with or without brackets', () => {
    const saved = savedAlphabetWords(RUSSIAN, [{ word: 'Сон', language: 'Russian', pronunciation: '[son]' } as WordEntry]);
    expect(alphabetLookup(saved, 'сон', { ipa: '[other]', definition: 'sleep' }, true)).toEqual({ ipa: '[son]', meaning: 'sleep' });
    expect(alphabetLookup(saved, 'сон', undefined, false).ipa).toBe('son');
    expect(alphabetLookup(saved, 'дом', { ipa: 'dom' }, true).ipa).toBe('/dom/');
    expect(alphabetLookup(saved, 'дом', { ipa: '' }, true).ipa).toBeUndefined();
  });
});

describe('the sound after a pick', () => {
  it('says the letter when the pick is right', () => {
    expect(pickedSounds('е', 'е')).toEqual(['е']);
    expect(pickedSounds('м', 'м')).toEqual(['ма']);
  });
  it('says the wrong pick first, then the letter', () => {
    expect(pickedSounds('е', 'э')).toEqual(['э', 'е']);
    expect(pickedSounds('м', 'н')).toEqual(['на', 'ма']);
  });
});
