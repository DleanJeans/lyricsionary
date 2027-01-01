import { compose, jamoOf, jamoOfKey, keystrokes } from '../src/languages/hangul';
import { KOREAN, RUSSIAN } from '../src/languages/alphabets';
import { KOREAN_LETTERS } from '../src/languages/koreanAlphabet';
import { SYNCED_KEYS } from '../src/services/sync/records';
import type { WordEntry } from '../src/types';
import {
  answerLetter,
  dueLetters,
  introduceLetters,
  knownLetters,
  LETTER_WAIT_MS,
  letterOptions,
  letterStreakWords,
  nextLesson,
  pickedSounds,
  practiceWord,
  readableCount,
  readOptions,
  soundOf,
  splitByLetters,
  typedInWords,
} from '../src/utils/letters';

const common: string[] = require('../src/data/alphabet/ko.json').words;
const NOW = new Date(2027, 0, 1, 12).getTime();

describe('Korean alphabet course', () => {
  it('teaches all 40 letters once, each with a word that holds it and three to tell it from', () => {
    expect(KOREAN.all).toHaveLength(40);
    expect(new Set(KOREAN.all).size).toBe(40);
    for (const c of KOREAN.all) {
      const { word, near } = KOREAN_LETTERS[c];
      expect(jamoOf(word)).toContain(c);
      expect(new Set([c, ...near]).size).toBe(4);
    }
  });

  it('never asks by ear between two letters said alike', () => {
    const alike = ['ㅐㅔ', 'ㅒㅖ', 'ㅙㅚㅞ'];
    for (const c of KOREAN.all) {
      for (const group of alike) expect(letterOptions(c).filter((o) => group.includes(o)).length).toBeLessThan(2);
    }
  });

  it('reads more common words after each lesson, and all of them after the last', () => {
    const met = new Set<string>();
    const thousand = common.slice(0, 1000);
    const counts = KOREAN.lessons.map((l) => {
      for (const c of l.letters) met.add(c);
      return readableCount(thousand, met);
    });
    expect(counts).toEqual([6, 94, 313, 559, 608, 783, 905, 986, 1000]);
    expect(splitByLetters(thousand, new Set('ㅇㅏㅓㅗㅣ')).readable).toContain('아이');
  });

  it('builds blocks from keys as a Korean keyboard does', () => {
    for (const word of ['한국', '안녕', '왜', '의자', '없어', '아빠', '닭', '우유']) {
      expect(compose(keystrokes(word))).toBe(word);
    }
    // A bottom consonant moves to the next block when a vowel follows
    expect(compose(['ㅇ', 'ㅏ', 'ㄴ'])).toBe('안');
    expect(compose(['ㅇ', 'ㅏ', 'ㄴ', 'ㅏ'])).toBe('아나');
    expect(compose(['ㅁ'])).toBe('ㅁ');
    expect(keystrokes('왜')).toEqual(['ㅇ', 'ㅗ', 'ㅐ']);
  });

  it('types by the computer key, whatever its layout', () => {
    expect(jamoOfKey('KeyQ', false)).toBe('ㅂ');
    expect(jamoOfKey('KeyQ', true)).toBe('ㅃ');
    expect(jamoOfKey('KeyK', true)).toBe('ㅏ');
    expect(jamoOfKey('Digit1', false)).toBeUndefined();
  });

  it('keeps its own progress apart from Russian', () => {
    const p = introduceLetters({}, ['ㅇ', 'ㅏ'], NOW);
    const later = NOW + LETTER_WAIT_MS;
    expect(dueLetters(p, later, { alphabet: KOREAN, ear: true }).map((d) => d.letter)).toEqual(['ㅇ', 'ㅏ']);
    expect(dueLetters(p, later, { alphabet: RUSSIAN, ear: true })).toEqual([]);
    expect(nextLesson(KOREAN, p)).toBe(0);
    expect(nextLesson(RUSSIAN, introduceLetters(p, ['а'], NOW))).toBe(0);
    const known = ['sound', 'ear', 'word', 'typed'].reduce((all, quiz) => answerLetter(all, 'ㅏ', quiz as 'sound', true, NOW), p);
    expect([knownLetters(KOREAN, known, true), knownLetters(RUSSIAN, known, true)]).toEqual([1, 0]);
  });

  it('counts its answers for the Korean goal and streak', () => {
    const p = answerLetter({}, 'ㅏ', 'sound', true, NOW);
    expect(letterStreakWords(p)[0].language).toBe('Korean');
  });

  it('keeps letters fresh from Korean words typed right', () => {
    const word = { word: '안', language: 'Korean', history: [{ at: NOW, kind: 'lyric', type: 'lyric-typed', correct: true }] } as unknown as WordEntry;
    expect(typedInWords([word])).toEqual({ ㅇ: NOW, ㅏ: NOW, ㄴ: NOW });
  });

  it('picks a practice word of letters already met, else the letter\'s own', () => {
    const met = new Set('ㅇㅏㅓㅗㅣ');
    expect(practiceWord('ㅗ', met, { saved: [{ word: '오이', meaning: 'cucumber' }], lines: [], common }).word).toBe('오이');
    expect(practiceWord('ㅞ', met, { saved: [], lines: [], common: [] }).word).toBe('웨이터');
  });

  it('offers the right reading once among four, and says blocks', () => {
    for (const word of ['나무', '아이', '우유']) {
      const options = readOptions(word);
      expect(new Set(options).size).toBe(4);
    }
    expect(readOptions('나무')).toContain('namu');
    expect(soundOf('ㅇ')).toBe('silent, ng');
    expect(pickedSounds('ㄱ', 'ㅋ')).toEqual(['카', '가']);
    expect(pickedSounds('ㅏ', 'ㅏ')).toEqual(['아']);
  });

  it('syncs the switch', () => {
    expect(SYNCED_KEYS).toContain('korean_alphabet');
  });
});
