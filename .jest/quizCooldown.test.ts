import { readFileSync } from 'fs';
import { join } from 'path';
import { NEW_WORD_COOLDOWN_MS, quizCoolingDown } from '../src/utils/quizCooldown';

const now = 10 * NEW_WORD_COOLDOWN_MS;
const saved = (ago: number) => ({ savedAt: now - ago });
const later = { savingTap: false, lookedUp: false };

describe('no quiz right after saving a word (LYR-348)', () => {
  it('waits an hour after saving', () => {
    expect(quizCoolingDown(saved(1000), later, now)).toBe(true);
    expect(quizCoolingDown(saved(NEW_WORD_COOLDOWN_MS - 1), later, now)).toBe(true);
    expect(quizCoolingDown(saved(NEW_WORD_COOLDOWN_MS), later, now)).toBe(false);
    expect(quizCoolingDown({}, later, now)).toBe(false);
  });

  it('still asks on the tap that saves a new word, until its Word Details was opened', () => {
    expect(quizCoolingDown(saved(1000), { savingTap: true, lookedUp: false }, now)).toBe(false);
    expect(quizCoolingDown(saved(1000), { savingTap: true, lookedUp: true }, now)).toBe(true);
  });

  it('holds off both card quizzes, in songs and in books', () => {
    const read = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');
    for (const screen of ['screens/LearnScreen.tsx', 'screens/ReadScreen.tsx']) {
      expect(read(screen)).toContain('useQuizCooldown(selectedTap');
      expect(read(screen)).toContain('coolingDown: quizCooling');
    }
    expect(read('screens/LearnScreen.tsx')).toContain('hidden={quizCooling ||');
  });
});
