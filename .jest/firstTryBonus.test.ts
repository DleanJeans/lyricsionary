import { describe, expect, it } from 'vitest';
import type { WordEntry } from '../src/types';
import { bonusLabel, bonusSkips } from '../src/utils/quickBonus';
import { earnsBonus, skillPoints } from '../src/utils/skills';
import { answerChanges, answerQuickNote } from '../src/utils/wordQuiz';

const NOW = new Date(2026, 11, 28, 12).getTime();
const word = () => ({ id: 'w', word: 'fenêtre', language: 'French', pronunciation: '/fə.nɛtʁ/', contexts: [{ context: 'La fenêtre est ouverte', definition: 'window' }] }) as unknown as WordEntry;
const said = (firstTry: boolean, seconds: number) => ({ ...word(), ...answerChanges(word(), 'meaning', true, NOW, 1, false, 'say-word-blind', undefined, 0, seconds, firstTry) });

describe('First try bonus on Speaking quizzes (LYR-603)', () => {
  it('is for the first try however long it took, while other quizzes are still timed', () => {
    expect(earnsBonus('say-word', true, false, 90, true)).toBe(true);
    expect(earnsBonus('say-word', true, false, undefined, true)).toBe(true);
    expect(earnsBonus('say-gap', true, false, 2, false)).toBe(false);
    expect(earnsBonus('say-word', true, true, 2, true)).toBe(false);
    expect(earnsBonus('say-word', false, false, 2, true)).toBe(false);
    expect(earnsBonus('meaning', true, false, 2, false)).toBe(true);
    expect(earnsBonus('meaning', true, false, 30, true)).toBe(false);
  });

  it('takes the word ahead and says so', () => {
    expect(skillPoints(said(true, 90), 'speaking')).toBe(100);
    expect(skillPoints(said(false, 2), 'speaking')).toBeLessThan(100);
    expect(answerQuickNote(word(), 'say-word-blind', true, false, NOW, 90, undefined, true)).toBe('First try bonus: Speaking +100%');
    expect(answerQuickNote(word(), 'say-word-blind', true, false, NOW, 2, undefined, false)).toBeUndefined();
    expect(answerQuickNote(word(), 'meaning', true, false, NOW, 2)).toBe('Quick answer: Meaning +50%');
    expect(bonusLabel(bonusSkips(word(), 'say-word', NOW), 'First try bonus')).toBe('First try bonus: Speaking → 50%');
  });
});
