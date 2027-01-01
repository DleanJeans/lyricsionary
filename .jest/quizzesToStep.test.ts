import { cefrProgress, cefrSkills, quizzesLeftLabel } from '../src/utils/cefr';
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

const word = (id: string, points: Partial<Record<Skill, number>>, meanings = ['thing'], more = {}): any => ({
  id, word: id, language: 'French', pronunciation: '/x/', contexts: meanings.map((definition) => ({ context: `a ${id} b`, definition })), audio: [{ url: 'x' }],
  skillCarry: Object.fromEntries(SKILLS.map((s) => [s, { easy: Math.min(2, (points[s] ?? 0) / 25), hard: Math.max(0, (points[s] ?? 0) - 50) / 25 }])),
  ...more,
});
const all = { meaning: 100, listening: 100, writing: 100, speaking: 100 };
const many = (count: number, points: Partial<Record<Skill, number>>) => Array.from({ length: count }, (_, i) => word(`w${i}`, points));

beforeEach(() => setSpeakingOff([]));

describe('quizzes to the next step (LYR-660)', () => {
  // French steps are 50 words apart in A0
  it('takes 16 a word for the average and 4 in one skill, at 25 points a quiz', () => {
    const { average, skills } = cefrSkills(many(10, all), 'French');
    expect(average).toMatchObject({ mastered: 10, step: { goal: 50 }, quizzesLeft: 39.5 * 16 });
    expect(skills.map((p) => p.quizzesLeft)).toEqual([158, 158, 158, 158]);
    expect(quizzesLeftLabel(average)).toBe('≈632 quizzes');
  });

  it('takes 12 a word where Speaking is off', () => {
    setSpeakingOff(['French']);
    expect(cefrSkills(many(10, all), 'French').average.quizzesLeft).toBe(39.5 * 12);
  });

  it('goes down by 2 when one skill of one word gets to 50 points', () => {
    const words = many(10, all);
    const left = (more: any[]) => cefrSkills([...words, ...more], 'French').average.quizzesLeft!;
    expect(left([word('new', {})]) - left([word('new', { writing: 50 })])).toBe(2);
  });

  it('adds 4 for each extra meaning, by how many the saved words have, in Meaning and the average only', () => {
    const words = [word('a', {}, ['x', 'y', 'z']), word('b', {})];
    const { average, skills } = cefrSkills(words, 'French');
    expect(average.quizzesLeft).toBe(49.5 * 4 * 5);
    expect(skills.map((p) => p.quizzesLeft)).toEqual([49.5 * 4 * 2, 198, 198, 198]);
  });

  it("doesn't count a form's meanings, or the same meaning saved twice", () => {
    const words = [word('a', {}, ['x', 'x']), word('b', {}, ['x', 'y'], { baseId: 'a' })];
    expect(cefrProgress(words, 'French').extraMeanings).toBe(0);
  });

  it('is never 0 just before a step, and nothing at C2', () => {
    const last = cefrProgress([...many(49, all), word('new', { meaning: 25 })], 'French');
    expect(quizzesLeftLabel(last)).toBe('≈1 quiz');
    const top = cefrProgress([], 'French', 'meaning', { french: Array.from({ length: 16000 }, (_, i) => `w${i}`) } as any);
    expect(top).toMatchObject({ level: 'C2', quizzesLeft: null });
    expect(quizzesLeftLabel(top)).toBeNull();
  });

  it('is told with a step just reached', () => {
    const at = (count: number) => cefrProgress(many(count, all), 'French');
    expect(newSteps('French', [{ skill: 'meaning', before: at(49), after: at(50) }], {})!.rows[0].next).toBe('50 to A0.2 · ≈198 quizzes');
  });
});
