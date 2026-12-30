import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { rememberShown, shownBefore } from '../src/components/barUndo';

const src = (p: string) => readFileSync(`src/${p}`, 'utf8');

// LYR-639: a locked skill has no bar, its lock in the percentage column, and bars animate as they're set and unlock
describe('locked skill bars', () => {
  const skills = src('components/WordSkills.tsx');

  it('says "Unlocked at Meaning n%" in place of the bar, which only unlocked skills have', () => {
    expect(skills).toContain('`Unlocked at Meaning ${UNLOCK_MEANING[skill]}%`');
    expect(skills).not.toContain('to unlock');
    expect(skills).toContain('{off || locked ? (');
  });

  it('has the lock in the percentage column', () => {
    expect(skills).toContain('lock={locked || opening ? { open: opening, changed } : undefined}');
    expect(skills).toContain("lock.open ? 'lock-open' : 'lock-closed'");
  });

  it('animates the bars to a new value, the Total and meanings too', () => {
    expect(skills).toContain('<HalfFill points={points}');
    expect(skills).toContain('<HalfFill points={filled}');
    expect(skills).toContain('<Unlocked animate={changed}');
    expect(src('components/WordQuiz.tsx')).toContain('useFilling(score, from)');
    expect(src('components/WordMeanings.tsx')).toContain('<MeaningFill points={points}');
  });

  it('keeps what was shown for a moment, for the card that takes a new word\'s place', () => {
    vi.useFakeTimers();
    const shown = { skills: [{ points: 0, locked: true }], senses: {}, score: 0 };
    rememberShown('skills de haus', shown);
    expect(shownBefore('skills de haus')).toBe(shown);
    expect(shownBefore('skills de baum')).toBeUndefined();
    vi.advanceTimersByTime(2000);
    expect(shownBefore('skills de haus')).toBeUndefined();
    vi.useRealTimers();
  });
});
