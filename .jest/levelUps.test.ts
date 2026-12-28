import { readFileSync } from 'fs';
import { join } from 'path';
import { fillsScreen } from '../src/services/levelUps';
import { findLevelUps, leadRow, levelUpText, reviewLevelUps, withoutUp, withReview, type LevelUp } from '../src/utils/levelUps';
import { mixColors } from '../src/utils/mixColors';
import { setSpeakingOff, SKILLS, type Skill } from '../src/utils/skills';

const app = vi.hoisted(() => ({ state: 'active' }));
vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: any) => o.android ?? o.default },
  AppState: { get currentState() { return app.state; }, addEventListener: () => ({ remove() {} }) },
}));

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

/** A French word with these points in each skill */
const word = (id: string, points: Partial<Record<Skill, number>>, language = 'French'): any => ({
  id, word: id, language, pronunciation: '/x/', contexts: [{ context: `a ${id} b`, definition: 'thing' }], audio: [{ url: 'x' }], lastLookedUp: 0, savedAt: 1,
  skillCarry: Object.fromEntries(SKILLS.map((s) => [s, { easy: Math.min(2, (points[s] ?? 0) / 25), hard: Math.max(0, (points[s] ?? 0) - 50) / 25 }])),
});
/** French needs 500 words for A1 and 1,200 for A2 */
const known = (count: number, skills: Skill[]) => Array.from({ length: count }, (_, i) => word(`w${i}`, Object.fromEntries(skills.map((s) => [s, 100]))));
const swap = (words: any[], next: any) => words.map((w) => (w.id === next.id ? next : w));

/** What a review that took Meaning from 499 to 500 words gives Review done */
const gainsToA1 = (): any[] => [{ language: 'French', points: 1, words: 1, skills: [{ skill: 'meaning', before: { level: 'A0', fraction: 0.9, known: 499 }, after: { level: 'A1', fraction: 0, known: 500 }, points: 1, words: 1 }], average: { skill: 'average', before: { level: 'A0', fraction: 0 }, after: { level: 'A0', fraction: 0 }, points: 0, words: 0 } }];

beforeEach(() => setSpeakingOff([]));

describe('a new CEFR level (LYR-580)', () => {
  const almost = [...known(499, ['meaning']), word('aube', { meaning: 25 })];
  const there = swap(almost, word('aube', { meaning: 50 }));

  it('is reached by the skill whose words pass the level, once', () => {
    const { ups, reached } = findLevelUps(almost, there, {});
    expect(ups).toHaveLength(1);
    expect(ups[0].rows).toEqual([{ skill: 'meaning', from: 'A0', level: 'A1', had: 499, words: 500 }]);
    expect(reached).toEqual({ 'french|meaning': 1 });
    // Slipped under it and back
    expect(findLevelUps(almost, there, reached).ups).toEqual([]);
  });

  it('is written down when the words fall under one reached long ago, so climbing back is not new', () => {
    const { ups, reached } = findLevelUps(there, almost, {});
    expect(ups).toEqual([]);
    expect(reached).toEqual({ 'french|meaning': 1 });
  });

  it('takes the average along when the last skill gets there with it', () => {
    const before = [...known(499, SKILLS), word('aube', { meaning: 100, listening: 100, writing: 100 })];
    const after = swap(before, word('aube', { meaning: 100, listening: 100, writing: 100, speaking: 100 }));
    const [up] = findLevelUps(before, after, { 'french|meaning': 1 }).ups;
    expect(up.rows.map((r) => r.skill)).toContain('speaking');
    // 499.75 words round to 500, so the average was there already
    expect(up.rows.map((r) => r.skill)).not.toContain('average');
    const less = [...known(498, SKILLS), word('aube', { meaning: 100, listening: 100, writing: 100, speaking: 100 }), word('nuit', {})];
    const more = swap(less, word('nuit', { meaning: 100, listening: 100 }));
    expect(findLevelUps(less, more, {}).ups[0].rows.map((r) => r.skill)).toEqual(['meaning', 'listening', 'average']);
  });

  it('leaves out languages that are skipped, and words that moved no level', () => {
    expect(findLevelUps(almost, there, {}, { skip: () => true })).toEqual({ ups: [], reached: {}, moves: [] });
    const nudged = swap(almost, word('aube', { meaning: 25, listening: 25 }));
    expect(findLevelUps(almost, nudged, {}).ups).toEqual([]);
  });

  it('can be reached again once its answer is not counted', () => {
    const { ups, reached } = findLevelUps(almost, there, { 'german|meaning': 2 });
    expect(withoutUp(reached, ups[0])).toEqual({ 'german|meaning': 2 });
  });
});

const up = (rows: [Skill | 'average', string, number][], language = 'French'): LevelUp => ({
  language,
  rows: rows.map(([skill, level, words]) => ({ skill, from: 'A0', level: level as any, had: words - 1, words })),
});

describe('what it says', () => {
  it('names the language with its flag in the banner', () => {
    expect(levelUpText(up([['listening', 'A1', 500]]))).toEqual({
      language: '🇫🇷 French',
      title: 'Listening reached A1',
      detail: '🇫🇷 French · 500 words · 70 to A1.1',
      opening: '🇫🇷 French · Listening',
    });
    expect(levelUpText(up([['meaning', 'A1', 500], ['listening', 'A1', 503]])).detail).toContain('🇫🇷 French');
  });

  it('names several skills, the average before them, and skills at different levels', () => {
    expect(levelUpText(up([['meaning', 'A1', 500], ['listening', 'A1', 500], ['writing', 'A1', 500]])).title).toBe('Meaning, Listening and Writing reached A1');
    const both = up([['meaning', 'A1', 501], ['average', 'A1', 500]]);
    expect(levelUpText(both).title).toBe('French is now A1');
    expect(leadRow(both).skill).toBe('average');
    const mixed = up([['meaning', 'A2', 1200], ['writing', 'A1', 500]]);
    expect(levelUpText(mixed)).toMatchObject({ title: 'Meaning reached A2', detail: '🇫🇷 French · Writing reached A1' });
    expect(levelUpText(up([['meaning', 'C2', 16000]])).detail).toContain('Top level');
  });

  it('fills the screen for the average only', () => {
    expect(fillsScreen(up([['meaning', 'A1', 500]]))).toBe(false);
    expect(fillsScreen(up([['meaning', 'A1', 501], ['average', 'A1', 500]]))).toBe(true);
  });
});

describe('after a review', () => {
  const at = (level: string, fraction: number, knownWords: number): any => ({ level, fraction, known: knownWords });
  const gains: any[] = [{
    language: 'French', points: 100, words: 1,
    skills: [{ skill: 'listening', before: at('A0', 0.99, 499), after: at('A1', 0, 503.5), points: 100, words: 1 }],
    average: { skill: 'average', before: at('A1', 0.1, 550), after: at('A1', 0.1, 551), points: 0, words: 0 },
  }];

  it('finds what Review done celebrates, and not what was celebrated before', () => {
    expect(reviewLevelUps(gains, {})[0].rows).toEqual([{ skill: 'listening', from: 'A0', level: 'A1', had: 499, words: 504 }]);
    expect(reviewLevelUps(gains, withReview({}, gains))).toEqual([]);
    expect(reviewLevelUps(gains, {}, () => true)).toEqual([]);
  });

  it('opens the graph on what got there, and keeps past reviews as they are', () => {
    const graphs = read('src/components/ReviewLevelGraphs.tsx');
    expect(graphs).toMatch(/\(up && leadRow\(up\)\.skill\) \?\?/);
    expect(graphs).toContain('live && before ? levelUpsOfReview(gains, before) : []');
  });
});

describe('after a single quiz', () => {
  // Fresh for each: what was reached is remembered while the app runs
  let store: typeof import('../src/store/useStore').useStore;
  let ups: typeof import('../src/services/levelUps');
  let points: typeof import('../src/utils/earnedPoints');
  const shown = () => ups.useLevelUps.getState().current;
  const guess = () => store.getState().guessMeaning('w0', 100, undefined);
  /** 499 words in the skill, and w0 still at nothing: a whole one takes it to 500 */
  const start = (skill: Skill) => store.setState({ words: [...known(500, [skill]).slice(1), word('w0', {})], knownLists: {}, excludedLanguages: [] });
  const w0 = () => store.getState().words.find((w) => w.id === 'w0')!;

  beforeEach(async () => {
    vi.resetModules();
    await (await import('@react-native-async-storage/async-storage')).default.clear();
    store = (await import('../src/store/useStore')).useStore;
    ups = await import('../src/services/levelUps');
    points = await import('../src/utils/earnedPoints');
    vi.useFakeTimers();
    app.state = 'active';
    start('meaning');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows once the answer\'s bars are full', async () => {
    void guess();
    await vi.advanceTimersByTimeAsync(900);
    expect(shown()).toBeNull();
    await vi.advanceTimersByTimeAsync(300);
    expect(shown()).toMatchObject({ language: 'French', rows: [{ skill: 'meaning', level: 'A1' }] });
    ups.levelUpShown(shown()!);
    expect(shown()).toBeNull();
  });

  it('waits for a 100% celebration', async () => {
    points.holdLevelUps(Date.now() + 2500);
    void guess();
    await vi.advanceTimersByTimeAsync(2000);
    expect(shown()).toBeNull();
    await vi.advanceTimersByTimeAsync(700);
    expect(shown()).not.toBeNull();
  });

  it('shows with an answer that is saved later, only once, and goes with Don\'t count', async () => {
    const stored = w0();
    points.pointsEarned({ before: [stored], after: [word('w0', { meaning: 100 })] });
    await vi.advanceTimersByTimeAsync(1200);
    const first = shown();
    expect(first).not.toBeNull();
    void guess();
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toBe(first);
    expect(ups.useLevelUps.getState().queue).toEqual([]);
    points.answerUndone('w0');
    expect(shown()).toBeNull();
    expect(ups.reachedLevels()['french|meaning']).toBeUndefined();
  });

  it('is not shown when the answer is taken back at once', async () => {
    const stored = w0();
    points.pointsEarned({ before: [stored], after: [word('w0', { meaning: 100 })] });
    points.answerUndone('w0');
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toBeNull();
  });

  it('is never set off by hand, or for a language left out of the level', async () => {
    void store.getState().setWordSkill('w0', 'meaning', 100);
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toBeNull();
    start('meaning');
    store.setState({ excludedLanguages: ['french'] });
    void guess();
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toBeNull();
  });

  it('waits for Review done while a review is on screen, except from the Quick quiz', async () => {
    const end = points.holdLevelsForReview({ languages: new Set(['french']), shown: () => true });
    void guess();
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toBeNull();
    expect(ups.reachedLevels()['french|meaning']).toBeUndefined();
    // Left before Review done: it's shown after all
    end();
    await vi.advanceTimersByTimeAsync(3100);
    expect(shown()).not.toBeNull();
  });

  it('is not shown again after a review whose Review done had it', async () => {
    const end = points.holdLevelsForReview({ languages: new Set(['french']), shown: () => true });
    void guess();
    await vi.advanceTimersByTimeAsync(1500);
    end();
    const gains = gainsToA1();
    expect(ups.levelUpsOfReview(gains, ups.reachedLevels())).toHaveLength(1);
    ups.reviewReached(gains);
    await vi.advanceTimersByTimeAsync(4000);
    expect(shown()).toBeNull();
  });

  it('never shows a banner first when a slow phone takes long to get to Review done', async () => {
    const end = points.holdLevelsForReview({ languages: new Set(['french']), shown: () => true });
    void guess();
    await vi.advanceTimersByTimeAsync(1500);
    const counted = points.holdLevelsForReviewDone((key) => key === 'french');
    end();
    await vi.advanceTimersByTimeAsync(9000);
    expect(shown()).toBeNull();
    ups.reviewReached(gainsToA1());
    counted();
    expect(shown()).toBeNull();
  });

  it('is shown as a banner when Review done is left before it counted', async () => {
    const end = points.holdLevelsForReview({ languages: new Set(['french']), shown: () => true });
    void guess();
    await vi.advanceTimersByTimeAsync(1500);
    const counted = points.holdLevelsForReviewDone((key) => key === 'french');
    end();
    await vi.advanceTimersByTimeAsync(9000);
    counted();
    expect(shown()).toMatchObject({ rows: [{ skill: 'meaning', level: 'A1' }] });
  });

  it('shows from the Quick quiz beside a review', async () => {
    start('writing');
    const stored = w0();
    const end = points.holdLevelsForReview({ languages: new Set(['french']), shown: () => true });
    points.pointsEarned({ before: [stored], after: [word('w0', { writing: 100 })], apart: true });
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toMatchObject({ rows: [{ skill: 'writing' }] });
    end();
  });

  it('is kept for later when a notification\'s quiz is answered with the app away', async () => {
    app.state = 'background';
    start('speaking');
    const stored = w0();
    points.pointsEarned({ before: [stored], after: [word('w0', { speaking: 100 })] });
    await vi.advanceTimersByTimeAsync(1500);
    expect(shown()).toBeNull();
    expect(JSON.parse((await (await import('@react-native-async-storage/async-storage')).default.getItem(ups.WAITING_KEY))!)).toMatchObject([{ language: 'French', rows: [{ skill: 'speaking' }] }]);
  });

  it('shows one after another', () => {
    const [a, b] = [up([['meaning', 'A1', 500]]), up([['average', 'A1', 500]], 'German')];
    ups.showLevelUps([a, b]);
    expect(shown()).toBe(a);
    ups.levelUpShown(a);
    expect(shown()).toBe(b);
    ups.levelUpShown(b);
    expect(shown()).toBeNull();
  });
});

describe('where it is told', () => {
  it('by every way an answer earns points, never by what is set by hand', () => {
    const store = read('src/store/useStore.ts');
    const body = (name: string) => store.slice(store.lastIndexOf(`  ${name}: async`), store.indexOf('\n  },\n', store.lastIndexOf(`  ${name}: async`)));
    for (const name of ['recordQuizAnswer', 'guessMeaning', 'recordSayIt', 'recordWordSaid', 'recordLineAnswer', 'boostLineMeaning', 'boostLineSpeaking']) expect(body(name), name).toContain('pointsEarned(');
    for (const name of ['setWordSkill', 'updateWordEntries']) expect(body(name), name).not.toContain('pointsEarned(');
    expect(read('App.tsx')).toContain('<LevelUpHost />');
  });

  it('mixes colors for the badge and confetti', () => {
    expect(mixColors('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixColors('#d9ab26', '#ffffff', 0)).toBe('#d9ab26');
  });
});
