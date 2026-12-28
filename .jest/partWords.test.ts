import { cefrProgress, cefrSkills, languagesBelowA1 } from '../src/utils/cefr';
import { newSteps } from '../src/utils/levelSteps';
import { setSpeakingOff, SKILLS, type Skill } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: any) => o.android ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
}));

const word = (id: string, points: Partial<Record<Skill, number>>, more = {}): any => ({
  id, word: id, language: 'French', pronunciation: '/x/', contexts: [{ context: `a ${id} b`, definition: 'thing' }], audio: [{ url: 'x' }],
  skillCarry: Object.fromEntries(SKILLS.map((s) => [s, { easy: Math.min(2, (points[s] ?? 0) / 25), hard: Math.max(0, (points[s] ?? 0) - 50) / 25 }])),
  ...more,
});
const many = (count: number, points: number, name = 'w') => Array.from({ length: count }, (_, i) => word(`${name}${i}`, { meaning: points }));

beforeEach(() => setSpeakingOff([]));

describe('points between 50 and 100 count toward the level (LYR-593)', () => {
  it('counts a word by its points', () => {
    for (const [points, words] of [[0, 0], [25, 10], [50, 20], [75, 30], [100, 40]]) {
      expect(cefrProgress(many(40, points), 'French').mastered).toBe(words);
    }
    const mixed = cefrProgress([...many(3, 100, 'a'), ...many(3, 25, 'b'), ...many(3, 75, 'c')], 'French');
    expect(mixed.parts).toEqual({ whole: 3, partial: 3 });
    expect(mixed.mastered).toBe(6);
  });

  it('moves the level with any points', () => {
    // French reaches A0.1 at 50 words, rounded from 49.5
    const at = (more: any[]) => cefrProgress([...many(49, 100), ...more], 'French');
    expect(at(many(1, 25, 'x')).step.label).toBe('A0');
    expect(at(many(2, 25, 'x')).step.label).toBe('A0.1');
    expect(newSteps('French', [{ skill: 'meaning', before: at(many(1, 25, 'x')), after: at(many(2, 25, 'x')) }], {})!.rows[0].passed).toEqual(['A0.1']);
  });

  it('counts part words in the average and toward A1', () => {
    expect(cefrSkills(many(40, 25), 'French').average.parts).toEqual({ whole: 0, partial: 2.5 });
    // A1 is 500 words
    expect(languagesBelowA1(many(1998, 25)).has('french')).toBe(false);
    expect(languagesBelowA1(many(1996, 25)).has('french')).toBe(true);
  });
});
