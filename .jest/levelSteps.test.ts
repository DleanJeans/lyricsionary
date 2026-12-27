import { readFileSync } from 'fs';
import { join } from 'path';
import { cefrColor, cefrProgress, cefrScale, cefrStep, stepsBetween } from '../src/utils/cefr';
import { nearStep, newSteps, stepLabel, withoutSteps, withStepsReached } from '../src/utils/levelSteps';
import { setSpeakingOff, SKILLS, type Skill } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: any) => o.android ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
}));

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
const word = (id: string, points: Partial<Record<Skill, number>>, language = 'French'): any => ({
  id, word: id, language, pronunciation: '/x/', contexts: [{ context: `a ${id} b`, definition: 'thing' }], audio: [{ url: 'x' }], lastLookedUp: 0, savedAt: 1,
  skillCarry: Object.fromEntries(SKILLS.map((s) => [s, { easy: Math.min(2, (points[s] ?? 0) / 25), hard: Math.max(0, (points[s] ?? 0) - 50) / 25 }])),
});
const known = (count: number, skills: Skill[]) => Array.from({ length: count }, (_, i) => word(`w${i}`, Object.fromEntries(skills.map((s) => [s, 100]))));

beforeEach(() => setSpeakingOff([]));

describe('ten steps in each CEFR level (LYR-583)', () => {
  const german = cefrScale('German');
  const step = (words: number, scale = german) => cefrStep(scale, words);

  it('names the tenth reached, and a level just reached has no decimal', () => {
    expect([0, 64, 65, 133, 194, 195, 649, 650, 714, 715].map((w) => step(w).label)).toEqual(['A0', 'A0', 'A0.1', 'A0.2', 'A0.2', 'A0.3', 'A0.9', 'A1', 'A1', 'A1.1']);
    expect(step(133)).toMatchObject({ start: 130, goal: 195, goalLabel: 'A0.3' });
    expect(step(640)).toMatchObject({ goal: 650, goalLabel: 'A1' });
    expect(step(130).part).toBe(0);
  });

  it('starts a step at the first whole word past it, in every language and at every number of words', () => {
    for (const language of ['English', 'French', 'German', 'Greek', 'Russian', 'Japanese', 'Korean', 'Chinese']) {
      const scale = cefrScale(language);
      let last = cefrStep(scale, 0);
      for (let w = 1; w <= scale.words[5] + 5; w++) {
        const now = cefrStep(scale, w);
        // The goal shown is where the next step really comes
        if (w === last.goal && last.goalLabel) expect(now.label, `${language} ${w}`).toBe(last.goalLabel);
        else expect(now.label, `${language} ${w}`).toBe(last.label);
        expect(now.part).toBeGreaterThanOrEqual(0);
        last = now;
      }
      expect(last).toMatchObject({ label: 'C2', goalLabel: null, part: 1 });
    }
  });

  it('goes with the level and its color', () => {
    const p = cefrProgress(known(70, ['meaning']), 'French');
    expect(p).toMatchObject({ level: 'A0', mastered: 70, step: { label: 'A0.1', goal: 100, goalLabel: 'A0.2' } });
    expect(cefrColor('B2.4')).toBe(cefrColor('B2'));
    expect(cefrColor('A0.4')).toBe(cefrColor('A0'));
  });

  it('gives the graph the steps in view, without the levels', () => {
    expect(stepsBetween(german, 186, 265)).toEqual([{ words: 195, label: 'A0.3' }, { words: 260, label: 'A0.4' }]);
    expect(stepsBetween(german, 640, 660)).toEqual([]);
    expect(stepsBetween(german, 5490, 9000)).toEqual([]);
  });
});

describe('a step reached', () => {
  const at = (level: string, words: number): any => ({ level, fraction: 0, known: words });
  const move = (from: [string, number], to: [string, number], skill: Skill | 'average' = 'meaning') => ({ skill, before: at(...from), after: at(...to) });

  it('is new once, going up within a level', () => {
    const up = newSteps('German', [move(['A0', 190.5], ['A0', 197])], {});
    expect(up).toEqual({ language: 'German', rows: [{ skill: 'meaning', from: 'A0.2', passed: ['A0.3'], next: '63 to A0.4' }] });
    const reached = withStepsReached({}, 'German', [move(['A0', 190.5], ['A0', 197])]);
    expect(reached).toEqual({ 'german|meaning|step': 3 });
    expect(newSteps('German', [move(['A0', 190.5], ['A0', 197])], reached)).toBeNull();
    expect(withoutSteps(reached, up!)).toEqual({ 'german|meaning|step': 2 });
  });

  it('keeps every step passed at once', () => {
    expect(newSteps('German', [move(['A0', 60], ['A0', 200])], {})!.rows[0].passed).toEqual(['A0.1', 'A0.2', 'A0.3']);
    expect(newSteps('French', [move(['A2', 1586], ['A2', 1722])], {})!.rows[0]).toMatchObject({ from: 'A2.2', passed: ['A2.3', 'A2.4'] });
  });

  it('leaves a new level to its own celebration, and says nothing going down', () => {
    const levelled = [move(['A0', 648], ['A1', 651])];
    expect(newSteps('German', levelled, {})).toBeNull();
    expect(withStepsReached({}, 'German', levelled)).toEqual({ 'german|meaning|step': 10 });
    const down = [move(['A0', 196], ['A0', 192])];
    expect(newSteps('German', down, {})).toBeNull();
    // Climbing back isn't new
    expect(newSteps('German', [move(['A0', 192], ['A0', 196])], withStepsReached({}, 'German', down))).toBeNull();
  });

  it('shows only the level of a past review that kept no words', () => {
    expect(stepLabel('German', { level: 'A1', fraction: 0.5 })).toBe('A1');
    expect(stepLabel('German', at('A1', 780))).toBe('A1.2');
  });

  it('is only near for the words it takes, whole or half', () => {
    const words = known(49, ['meaning']);
    const stood = [cefrProgress(words, 'French')];
    const none = word('aube', {});
    expect(nearStep(stood, [none], [word('aube', { meaning: 50 })])).toBe(true);
    expect(nearStep(stood, [none], [word('aube', { meaning: 25 })])).toBe(false);
    expect(nearStep(stood, [none], [word('aube', { listening: 100 })])).toBe(false);
    expect(nearStep([cefrProgress(words.slice(5), 'French')], [none], [word('aube', { meaning: 100 })])).toBe(false);
    expect(nearStep([], [none], [word('aube', { meaning: 100 })])).toBe(false);
  });
});

describe('after a single quiz', () => {
  let store: typeof import('../src/store/useStore').useStore;
  let ups: typeof import('../src/services/levelUps');
  let points: typeof import('../src/utils/earnedPoints');
  const shown = () => ups.useStepUp.getState().shown;
  /** 49 words in Meaning, and w0 still at nothing: a whole one takes it to A0.1 */
  const start = (count = 50) => store.setState({ words: [...known(count, ['meaning']).slice(1), word('w0', {})], knownLists: {}, excludedLanguages: [] });
  const answer = (id = 'w0') => points.pointsEarned({ before: [store.getState().words.find((w) => w.id === id)!], after: [word(id, { meaning: 100 })] });

  beforeEach(async () => {
    vi.resetModules();
    await (await import('@react-native-async-storage/async-storage')).default.clear();
    store = (await import('../src/store/useStore')).useStore;
    ups = await import('../src/services/levelUps');
    points = await import('../src/utils/earnedPoints');
    vi.useFakeTimers();
    start();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is there with the answer once the language was counted ahead', async () => {
    void ups.loadReachedLevels();
    ups.countAhead('French');
    await vi.advanceTimersByTimeAsync(700);
    answer();
    expect(shown()).toMatchObject({ ids: ['w0'], up: { language: 'French', rows: [{ skill: 'meaning', from: 'A0', passed: ['A0.1'] }] } });
    expect(ups.useLevelUps.getState().current).toBeNull();
  });

  it('comes a little later when it was not, once, and stays through the answer\'s save', async () => {
    answer();
    expect(shown()).toBeNull();
    await vi.advanceTimersByTimeAsync(600);
    const first = shown();
    expect(first).not.toBeNull();
    void store.getState().guessMeaning('w0', 100, undefined);
    await vi.advanceTimersByTimeAsync(600);
    expect(shown()).toBe(first);
    expect(ups.reachedLevels()).toEqual({ 'french|meaning|step': 1 });
  });

  it('goes with Don\'t count, and can be reached again', async () => {
    answer();
    await vi.advanceTimersByTimeAsync(600);
    points.answerUndone('w0');
    expect(shown()).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    answer();
    await vi.advanceTimersByTimeAsync(600);
    expect(shown()).not.toBeNull();
  });

  it('shows no step beside a new level', async () => {
    start(500);
    answer();
    await vi.advanceTimersByTimeAsync(1500);
    expect(ups.useLevelUps.getState().current).toMatchObject({ rows: [{ level: 'A1' }] });
    expect(shown()).toBeNull();
    expect(ups.reachedLevels()['french|meaning|step']).toBe(10);
  });

  it('waits for Review done during a review, which pops it once', async () => {
    const end = points.holdLevelsForReview({ languages: new Set(['french']), shown: () => true });
    answer();
    await vi.advanceTimersByTimeAsync(1000);
    expect(shown()).toBeNull();
    const row = (skill: string, before: number, after: number) => ({ skill, before: { level: 'A0', fraction: 0, known: before }, after: { level: 'A0', fraction: 0, known: after }, points: 1, words: 1 });
    const gains: any[] = [{ language: 'French', points: 1, words: 1, skills: [row('meaning', 49, 50)], average: row('average', 12, 13) }];
    expect(ups.stepsOfReview(gains, ups.reachedLevels())).toMatchObject([{ language: 'French', rows: [{ skill: 'meaning', passed: ['A0.1'] }] }]);
    ups.reviewReached(gains);
    expect(ups.stepsOfReview(gains, ups.reachedLevels())).toEqual([]);
    end();
  });
});

describe('where steps show', () => {
  it('in the app\'s own levels, not a single word\'s or the vocabulary test\'s', () => {
    expect(read('src/components/CefrLevel.tsx')).toContain('<CefrPill level={p.step.label} small step />');
    expect(read('src/screens/WordsScreen.tsx')).toContain('<CefrPill level={cefr.step.label} small step />');
    expect(read('src/features/cefrlex/views.tsx')).not.toContain('step');
    expect(read('src/components/VocabTest.tsx')).not.toContain('cefrStep');
  });

  it('keeps the rolling number on one line, which Android broke after the point', () => {
    expect(read('src/components/LevelStep.tsx')).toMatch(/number: \{ position: 'absolute', left: 0, top: 0, width: 80 \}/);
  });

  it('under the points of every quiz that lists them', () => {
    for (const file of ['WordQuiz', 'QuickQuiz', 'WriteMode', 'SayLine']) expect(read(`src/components/${file}.tsx`), file).toContain('<LevelStepRow');
  });
});
