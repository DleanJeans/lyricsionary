import { describe, expect, it } from 'vitest';
import type { WordEntry } from '../src/types';
import { answerTimer } from '../src/utils/answerTimer';
import { bonusLabel, bonusSkips, bonusView, lineBonusSkips } from '../src/utils/quickBonus';
import { easyLimit, isHardSaid } from '../src/utils/skills';

const NOW = new Date(2026, 11, 26, 9).getTime();
const word = (extra: Partial<WordEntry> = {}) =>
  ({ id: 'w', word: 'fenêtre', language: 'French', contexts: [{ context: 'La fenêtre est ouverte', definition: 'window' }], ...extra }) as unknown as WordEntry;

describe('Quick Bonus (LYR-406)', () => {
  it('gives a pick 5 seconds and a typed answer 10, Type the word included', () => {
    expect(easyLimit('meaning')).toBe(5);
    expect(easyLimit('lyric-typed')).toBe(10);
    expect(easyLimit('meaning-typed')).toBe(10);
    expect(isHardSaid('meaning-typed')).toBe(true);
  });

  it('says what a quick right answer would take the word to', () => {
    expect(bonusLabel(bonusSkips(word(), 'meaning', NOW))).toBe('Quick Bonus: Meaning → 50%');
    expect(bonusLabel(bonusSkips(word(), 'lyric-typed-blind', NOW))).toBe('Quick Bonus: Writing and Meaning → 100%');
    expect(bonusLabel(lineBonusSkips(word(), 'line-translate', NOW))).toContain('→ 100%');
    expect(bonusLabel([])).toBeUndefined();
  });

  it('has nothing to offer once the skill is there', () => {
    const full = word({ skillCarry: { meaning: { easy: 2, hard: 2 } } } as Partial<WordEntry>);
    expect(bonusSkips(full, 'meaning', NOW)).toEqual([]);
  });

  it('leaves the time spent writing out, and counts deleting', () => {
    const t = answerTimer();
    t.ready(NOW);
    t.wrote(NOW + 2000);
    t.wrote(NOW + 2500);
    // Stopped from 2 s until a second after the last letter
    expect(t.clock(NOW + 3000)).toEqual({ thought: 2, paused: true });
    // Deleting calls nothing, so the clock runs on
    expect(t.clock(NOW + 6500)?.thought).toBe(5);
    t.end(NOW + 6500);
    expect(t.seconds()).toBe(5);
  });

  it('keeps a pick on its time, and takes no time from a dropped or early answer', () => {
    const t = answerTimer();
    t.ready(NOW);
    t.pick(NOW + 1000);
    expect(t.clock(NOW + 4000)).toEqual({ thought: 4, answered: 1, paused: false });
    t.end(NOW + 9000);
    expect(t.seconds()).toBe(1);
    const gone = answerTimer();
    gone.ready(NOW);
    gone.drop();
    expect(gone.clock(NOW)).toBeUndefined();
    const early = answerTimer();
    early.wrote(NOW);
    early.ready(NOW + 1000);
    early.end(NOW + 2000);
    expect(early.seconds()).toBeUndefined();
  });

  it('holds the bar on a pick while the seconds run on to Last answer', () => {
    expect(bonusView({ thought: 1, paused: false }, 5, true)).toMatchObject({ phase: 'running', time: '4.0 s', fill: 0.8 });
    expect(bonusView({ thought: 3, answered: 1, paused: false }, 5, true)).toMatchObject({ phase: 'locked', time: '2.0 s', fill: 0.8 });
    expect(bonusView({ thought: 7, answered: 1, paused: false }, 5, true)).toMatchObject({ phase: 'locked', time: 'Last answer', last: true, fill: 0.8 });
    expect(bonusView({ thought: 7, answered: 6, paused: false }, 5, true)).toMatchObject({ phase: 'missed', fill: 0 });
    // A spoken answer can't be changed, so there's no last answer to warn about
    expect(bonusView({ thought: 17, answered: 1, paused: false }, 10, false)).toMatchObject({ time: '', last: false });
  });

  it('runs on after the mic stops without the answer, and times the try that counts (LYR-603)', () => {
    const t = answerTimer();
    t.ready(1000);
    t.act(3000);
    expect(t.clock(5000)).toMatchObject({ answered: 2, thought: 4 });
    t.miss();
    expect(t.clock(5000)?.answered).toBeUndefined();
    expect(t.seconds()).toBeUndefined();
    t.act(7000);
    expect(t.seconds()).toBe(6);
  });
});
