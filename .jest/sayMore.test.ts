import { reviewLineEarn, SAY_LINE_TYPE, sayAloneWords, sayLineEarn, sayLineWords } from '../src/utils/sayLine';
import { wordSaidChanges } from '../src/utils/sayWord';
import { afterSayBonus, SAY_LINE_BONUS, setSpeakingOff, skillPoints } from '../src/utils/skills';
import { lineAnswerChanges } from '../src/utils/wordQuiz';
import { describeWordEvent } from '../src/utils/wordHistory';
import type { WordEntry } from '../src/types';

const now = new Date(2026, 11, 25, 12).getTime();
const word = (text: string, extra: Partial<WordEntry> = {}) =>
  ({ id: text, word: text, language: 'French', pronunciation: 'a', contexts: [{ context: 'Je garde la lumière', definition: 'x' }], history: [], ...extra }) as unknown as WordEntry;
const speaking = (w: Parameters<typeof skillPoints>[0]) => skillPoints(w, 'speaking') ?? 0;

beforeEach(() => setSpeakingOff([]));

describe('say the whole line after a review answer (LYR-374)', () => {
  it('gives each saved word a Speaking bonus, even while it rests, but nothing once full', () => {
    const w = word('garde');
    expect(speaking({ ...w, ...afterSayBonus(w, now) })).toBe(SAY_LINE_BONUS);
    const full = word('la', { skillCarry: { speaking: { easy: 2, hard: 2 } } });
    expect(afterSayBonus(full, now).skillCarry).toBe(full.skillCarry);
    expect(reviewLineEarn(full, false, now).earn).toBe('full');
    const before = word('la');
    const rested = { ...before, ...lineAnswerChanges(before, SAY_LINE_TYPE, true, now) };
    expect(reviewLineEarn(rested, false, now)).toMatchObject({ earn: 'points', points: SAY_LINE_BONUS, noTick: true });
  });

  it('gives a word said on its own only the bonus, and one not said yet its own points too', () => {
    const w = word('lumière');
    const own = sayLineEarn(w, now).points;
    expect(reviewLineEarn(w, false, now)).toMatchObject({ points: own + SAY_LINE_BONUS, noTick: false });
    expect(reviewLineEarn(w, true, now)).toMatchObject({ points: SAY_LINE_BONUS, noTick: true });
    const words = sayLineWords('Je garde la lumière', (t) => (t === 'lumière' ? w : undefined), now, new Set([w.id]));
    expect(words.map((x) => x.points)).toEqual([0, 0, 0, SAY_LINE_BONUS]);
  });

  it('earns nothing with Speaking off', () => {
    setSpeakingOff(['French']);
    const w = word('garde');
    expect(reviewLineEarn(w, false, now).earn).toBe('none');
    expect(afterSayBonus(w, now).skillCarry).toBe(w.skillCarry);
  });

  it('gives a word said on its own there 35, where Word Details’ mic gives a quiz’s 25 (LYR-627)', () => {
    const w = word('garde');
    const chip = () => sayAloneWords('Je garde la lumière', (t) => (t === 'garde' ? w : undefined), now).find((x) => x.entry)!;
    expect(chip()).toMatchObject({ earn: 'points', points: 35 });
    expect(speaking({ ...w, ...wordSaidChanges(w, now, true).changes })).toBe(35);
    expect(wordSaidChanges(w, now, true).type).toBe('say-word');
    expect(speaking({ ...w, ...wordSaidChanges(w, now).changes })).toBe(25);
    expect(sayLineEarn(w, now).points).toBe(25);
  });

  it('shows the bonus in the word history', () => {
    expect(describeWordEvent({ at: now, boost: { skill: 'speaking', from: 25, to: 35 } })).toBe('Speaking +10 (25→35), from saying the whole line');
  });
});
