import { readFileSync } from 'fs';
import { join } from 'path';
import { filterDoneCards, liveDoneCards, pastDoneCards, reviewDoneLines, reviewPoints, signedPoints } from '../src/utils/reviewDone';
import { beginReviewLog, endReviewLog, loadReviewLogs, logReviewAnswer, resetReviewLogs, saveReviewResult, type ReviewLog } from '../src/utils/reviewLog';
import { compactLevelGains, levelGainsFromPoints } from '../src/utils/reviewLevels';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));

const entry = (id: string, extra: any = {}) => ({ id, word: id, language: 'fr', pronunciation: '', contexts: [], lastLookedUp: 0, ...extra }) as any;
const ctx = (line: string, songId: string, occurrence = 1) => ({ context: line, songId, occurrence });

describe('Review done for past reviews (LYR-122)', () => {
  it('keeps each word its line, translation and song, also every scored word of a typed line', () => {
    const veux = entry('veux', { contexts: [ctx('Je ne veux plus', 's1', 2)] });
    const items: any[] = [
      { entry: veux, line: 'Je ne veux plus', wordAt: { start: 6, end: 10 }, hint: 'I no longer want', target: { answer: 'want' } },
      { entry: entry('te'), line: 'per te', lineTyping: { songId: 's2', translation: 'for you', graded: [{ entry: entry('te'), spots: [{ start: 4, end: 6 }] }, { entry: entry('per'), spots: [{ start: 0, end: 3 }] }] } },
      { entry: entry('solo') },
    ];
    const lines = reviewDoneLines(items);
    expect(lines.get('veux')).toEqual({ line: 'Je ne veux plus', wordAt: { start: 6, end: 10 }, translation: 'I no longer want', songId: 's1', occurrence: 2 });
    expect(lines.get('per')).toEqual({ line: 'per te', wordAt: { start: 0, end: 3 }, translation: 'for you', songId: 's2' });
    expect(lines.get('te')?.songId).toBe('s2');
    expect(lines.has('solo')).toBe(false);
  });

  it('builds live cards from the first tries, with points and quiz type from the log', () => {
    const items: any[] = [{ entry: entry('a', { contexts: [ctx('x a', 's')] }), line: 'x a', typeId: 'lyric' }, { entry: entry('b'), typeId: 'meaning' }];
    const cards = liveDoneCards(items, [true, false], [{ wordId: 'a', word: 'a', language: 'fr', correct: true, at: 1, points: 34, type: 'lyric-typed' }]);
    expect(cards.map((c) => [c.wordId, c.correct, c.points, c.type])).toEqual([['a', true, 34, 'lyric-typed'], ['b', false, undefined, 'meaning']]);
    expect(cards[0].target).toEqual({ songId: 's', word: 'a', line: 'x a', occurrence: 1 });
    expect(filterDoneCards(cards, 'wrong').map((c) => c.wordId)).toEqual(['b']);
    expect(filterDoneCards(cards, 'right').map((c) => c.wordId)).toEqual(['a']);
  });

  it('opens a past card at its song only when its line was kept', () => {
    const review: ReviewLog = {
      id: 'r', startedAt: 1, endedAt: 2,
      items: [
        { wordId: 'a', word: 'a', language: 'fr', correct: true, at: 1, line: 'x a', songId: 's', occurrence: 1, points: 30 },
        { wordId: 'b', word: 'b', language: 'fr', correct: false, at: 2, points: 0 },
      ],
    };
    const [a, b] = pastDoneCards(review);
    expect(a.target).toEqual({ songId: 's', word: 'a', line: 'x a', occurrence: 1 });
    expect(b.target).toBeNull();
    expect(reviewPoints(review.items)).toBe(30);
    expect(reviewPoints([{}, {}])).toBeUndefined();
    expect(signedPoints(131)).toBe('+131');
  });

  it("saves Review done's result with the round that just ended", async () => {
    resetReviewLogs([]);
    beginReviewLog();
    await logReviewAnswer({ wordId: 'a', word: 'a', language: 'fr', correct: true, at: 10 });
    endReviewLog();
    const id = saveReviewResult({ leveledUp: 1, retries: { right: 1, total: 2 } }, new Map([['a', { line: 'x a', songId: 's', translation: '' }]]));
    const [saved] = await loadReviewLogs();
    expect(id).toBe(saved.id);
    expect(saved.result).toEqual({ leveledUp: 1, retries: { right: 1, total: 2 } });
    expect(saved.items[0]).toMatchObject({ line: 'x a', songId: 's' });
    expect(saved.items[0]).not.toHaveProperty('translation');
    // A new round forgets it, so its result can't land on the old log
    beginReviewLog();
    expect(saveReviewResult({}, new Map())).toBeUndefined();
    endReviewLog();
  });

  it('keeps level rows small: only level, fraction and words of each', () => {
    const p = (level: string, fraction: number) => ({ level, fraction, mastered: 9, parts: { whole: 8, partial: 1 }, next: 'A2', from: 0, to: 10, language: 'fr', skill: 'meaning', scale: {} }) as any;
    const [g] = compactLevelGains([{ language: 'fr', points: 50, words: 0.5, skills: [{ skill: 'meaning', before: p('A1', 0.12345), after: p('A1', 0.2), points: 50, words: 0.5 }], average: { skill: 'average', before: p('A0', 0), after: p('A0', 0.1), points: 0, words: 0 } }]);
    expect(g.skills[0].before).toEqual({ level: 'A1', fraction: 0.123, known: 9 });
    expect(g.average.after).toEqual({ level: 'A0', fraction: 0.1, known: 9 });
  });

  it("works out words gained per skill from an older review's points, shared across a quiz's skills", () => {
    const [fr] = levelGainsFromPoints([
      { language: 'fr', type: 'meaning-listen', points: 50 },
      { language: 'fr', type: 'meaning', points: 25 },
      { language: 'fr', type: 'meaning', points: undefined },
    ]);
    expect(fr.skills.map((s) => [s.skill, s.points])).toEqual([['meaning', 50], ['listening', 25]]);
    expect(fr.skills[0].words).toBe(0.5);
  });

  it('opens a past review from Review history as the Review done view, and the live screen uses it too', () => {
    const history = readFileSync(join(__dirname, '../src/screens/ReviewHistoryScreen.tsx'), 'utf8');
    const session = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(history).toContain('<ReviewDoneView');
    expect(history).toContain('levelsWordsOnly={!kept}');
    expect(session).toContain('<ReviewDoneView');
    expect(session).toContain('saveReviewResult(');
    expect(session).not.toContain('function ResultBox');
  });

  it('shows no points on a card that earned none', () => {
    const view = readFileSync(join(__dirname, '../src/components/ReviewDoneView.tsx'), 'utf8');
    expect(view).toContain("const points = card.points ? signedPoints(card.points) : '';");
  });
});
