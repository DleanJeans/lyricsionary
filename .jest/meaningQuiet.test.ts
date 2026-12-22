import { meaningQuiet } from '../src/utils/meaningDisplay';
import { skillPoints } from '../src/utils/skills';

const word = (carry: any): any => ({ language: 'de', skillCarry: { meaning: carry } });

describe('Quiet 100% Meaning', () => {
  it('hides the meaning only when Meaning is 100% and the setting is on', () => {
    const full = word({ easy: 10, hard: 10 });
    expect(skillPoints(full, 'meaning')).toBeGreaterThanOrEqual(100);
    expect(meaningQuiet(full, true)).toBe(true);
    expect(meaningQuiet(full, false)).toBe(false);
  });
  it('keeps the meaning of a word below 100%', () => {
    expect(meaningQuiet(word({ easy: 1 }), true)).toBe(false);
    expect(meaningQuiet(undefined, true)).toBe(false);
  });
});
