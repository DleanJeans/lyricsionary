import { describe, expect, it } from 'vitest';
import type { WordEntry } from '../src/types';
import { askableTypes, isEasyAnswer, meaningKeys, sensePoints, skillPoints } from '../src/utils/skills';
import { answerChanges, answerQuickNote, lineAnswerChanges, lineQuickNote } from '../src/utils/wordQuiz';

const NOW = new Date(2026, 11, 24, 12).getTime();
const word = (extra: Partial<WordEntry> = {}) =>
  ({
    id: 'w',
    word: 'fenêtre',
    language: 'French',
    pronunciation: '/fə.nɛtʁ/',
    audio: [{ url: 'a.mp3' }],
    contexts: [{ context: 'La fenêtre est ouverte', definition: 'window' }],
    ...extra,
  }) as unknown as WordEntry;
const answer = (w: WordEntry, type: string, seconds?: number, hinted = false, correct = true) => ({
  ...w,
  ...answerChanges(w, 'meaning', correct, NOW, 1, hinted, type, undefined, 0, seconds),
});

describe('quick right answers (LYR-285)', () => {
  it('is Easy within 5 seconds for a pick and 10 for a typed or spoken answer', () => {
    expect(isEasyAnswer('meaning', true, false, 5)).toBe(true);
    expect(isEasyAnswer('meaning', true, false, 5.1)).toBe(false);
    expect(isEasyAnswer('lyric-typed', true, false, 10)).toBe(true);
    expect(isEasyAnswer('say-word-blind', true, false, 10.1)).toBe(false);
    expect(isEasyAnswer('meaning', true, false, undefined)).toBe(false);
    expect(isEasyAnswer('meaning', true, true, 1)).toBe(false);
    expect(isEasyAnswer('meaning', false, false, 1)).toBe(false);
  });

  it('takes the main skill of a pick to 50, keeping the tick it earned', () => {
    const after = answer(word(), 'meaning', 2);
    expect(skillPoints(after, 'meaning')).toBe(50);
    expect(after.quizTypes?.meaning.correct).toBe(true);
    const hard = answer(word(), 'lyric-blind', 2);
    expect(skillPoints(hard, 'meaning')).toBe(50);
    expect(hard.quizTypes?.['lyric-blind'].correct).toBe(true);
    expect(skillPoints(answer(word(), 'meaning-listen', 2), 'listening')).toBe(50);
  });

  it('takes every skill of a hard typed or spoken quiz to 100', () => {
    const after = answer(word(), 'lyric-typed-blind', 8);
    expect(skillPoints(after, 'writing')).toBe(100);
    expect(skillPoints(after, 'meaning')).toBe(100);
    // A Speaking quiz's bonus is for the first try instead (LYR-603, firstTryBonus.test.ts)
    expect(skillPoints(answer(word(), 'say-word-blind', 8), 'speaking')).toBeLessThan(100);
    // The easy version gives help: main skill to 50 only
    expect(skillPoints(answer(word(), 'lyric-typed', 8), 'writing')).toBe(50);
    expect(skillPoints(answer(word(), 'lyric-typed', 8), 'meaning')).toBeLessThan(50);
  });

  it('takes Type the word to 100 too, which shows only the meaning (LYR-285 step 7)', () => {
    const half = word({ skillCarry: { meaning: { easy: 2, hard: 0 } } } as Partial<WordEntry>);
    expect(skillPoints(half, 'meaning')).toBe(50);
    const after = answer(half, 'meaning-typed', 1.7);
    expect(skillPoints(after, 'meaning')).toBe(100);
    expect(skillPoints(after, 'writing')).toBe(100);
    expect(answerQuickNote(half, 'meaning-typed', true, false, NOW, 1.7)).toBe('Quick answer: Writing +100%, Meaning +50%');
  });

  it('moves only the meaning asked about', () => {
    const w = word({ contexts: [{ context: 'La fenêtre est ouverte', definition: 'window' }, { context: 'Une fenêtre de tir', definition: 'opportunity' }] } as Partial<WordEntry>);
    const [first, second] = meaningKeys(w);
    const after = { ...w, ...answerChanges(w, 'meaning', true, NOW, 1, false, 'meaning', 'opportunity', 0, 2) };
    expect(sensePoints(after, second)).toBe(50);
    expect(sensePoints(after, first)).toBe(0);
  });

  it('names the meaning that skipped, with what Meaning comes to over all of them (LYR-392)', () => {
    const w = word({ contexts: [{ context: 'La fenêtre est ouverte', definition: 'window' }, { context: 'Une fenêtre de tir', definition: 'opportunity' }] } as Partial<WordEntry>);
    expect(answerQuickNote(w, 'meaning', true, false, NOW, 3, 'window')).toBe('Quick answer: Meaning “window” +50% (Meaning is 25% over 2 meanings)');
  });

  it('says what skipped ahead, and nothing when being quick added nothing', () => {
    expect(answerQuickNote(word(), 'lyric-typed-blind', true, false, NOW, 3)).toBe('Quick answer: Writing and Meaning +100%');
    expect(answerQuickNote(word(), 'meaning', true, false, NOW, 3)).toBe('Quick answer: Meaning +50%');
    expect(answerQuickNote(word(), 'meaning', true, false, NOW, 30)).toBeUndefined();
    expect(answerQuickNote(answer(word(), 'lyric-typed-blind', 3), 'meaning', true, false, NOW, 3)).toBeUndefined();
  });

  it('says only what was added when a skill already had points (LYR-393)', () => {
    const quarter = word({ skillCarry: { meaning: { easy: 1, hard: 0 } } } as Partial<WordEntry>);
    expect(answerQuickNote(quarter, 'lyric-typed-blind', true, false, NOW, 3)).toBe('Quick answer: Writing +100%, Meaning +75%');
  });

  it('counts for a whole line typed quickly', () => {
    const after = { ...word(), ...lineAnswerChanges(word(), 'line-translate', true, NOW, undefined, 4) };
    expect(skillPoints(after, 'writing')).toBe(100);
    expect(lineQuickNote(word(), 'line-translate', true, NOW, 4)).toBe('Quick answer: Writing and Meaning +100%');
    expect(skillPoints({ ...word(), ...lineAnswerChanges(word(), 'line-translate', true, NOW) }, 'writing')).toBeLessThan(100);
  });

  it('needs fewer answers to finish a word when all of them are quick', () => {
    const count = (seconds?: number) => {
      let w = word();
      let now = NOW;
      let n = 0;
      for (; n < 30; n++) {
        let [type] = askableTypes(w, now);
        if (!type) [type] = askableTypes(w, (now += 24 * 60 * 60 * 1000));
        if (!type) break;
        w = { ...w, ...answerChanges(w, 'meaning', true, now, 1, false, type.id, undefined, 0, seconds) };
      }
      return n;
    };
    console.log('answers', count(), count(2));
    expect(count(2)).toBeLessThan(count());
  });
});
