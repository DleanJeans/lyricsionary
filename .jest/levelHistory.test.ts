import { readFileSync } from 'fs';
import { join } from 'path';
import { mergeRecord, SYNCED_KEYS } from '../src/services/sync/records';
import { countSkills, dragRange, gainBars, graphScale, lastDays, levelSeries, rebuildLevelHistory, recordLevelDay, restateLevelHistory, spanLabel } from '../src/utils/levelHistory';
import { compactLevelGains, hasKnown, knownGained, reviewLevelGains } from '../src/utils/reviewLevels';
import { afterTypeAnswer, setSpeakingOff } from '../src/utils/skills';

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const NOW = at(20);
const word = (id: string, more: object = {}): any => ({ id, word: id, language: 'French', pronunciation: 'x', contexts: [{ context: 'a b', definition: 'm' }], audio: [{}], savedAt: at(1), ...more });
const answered = (w: any, day: number, ...types: string[]) =>
  types.reduce((acc, type) => ({ ...acc, ...afterTypeAnswer(acc, type, true, false, at(day)), history: [...(acc.history ?? []), { at: at(day), kind: 'meaning', type, correct: true }] }), w);
const MEANING = ['meaning', 'lyric'];

beforeEach(() => setSpeakingOff([]));

describe('growth history (LYR-432)', () => {
  it('rebuilds the days before it was kept from the words\u2019 answers', () => {
    const words = [answered(word('a'), 5, ...MEANING), answered(word('b'), 9, ...MEANING), word('c')];
    const history = rebuildLevelHistory(words, [], NOW);
    const now = countSkills(words, [], 'French');
    expect(now.meaning).toBeGreaterThan(0);
    expect(history['2026-12-05'].french.meaning).toBe(now.meaning / 2);
    expect(history['2026-12-09'].french.meaning).toBe(now.meaning);
    expect(history['2026-12-01']).toBeUndefined();
  });

  it('counts the kept days again after the rule changed, so it isn\u2019t a day\u2019s gain (LYR-593)', () => {
    const words = [answered(word('a'), 5, 'meaning'), answered(word('b'), 9, 'meaning')];
    const rebuilt = rebuildLevelHistory(words, [], NOW);
    expect(rebuilt['2026-12-09'].french.meaning).toBe(0.5);
    // Kept when a quarter of a word counted for nothing, with a word deleted since on the 12th
    const kept = { '2026-12-05': { french: { meaning: 0 } }, '2026-12-12': { french: { meaning: 1 } } };
    const restated = restateLevelHistory(kept, rebuilt);
    expect(restated['2026-12-05'].french.meaning).toBe(0.25);
    expect(restated['2026-12-09'].french.meaning).toBe(0.5);
    expect(restated['2026-12-12'].french.meaning).toBe(1);
    expect(restateLevelHistory(restated, rebuilt)).toEqual(restated);
  });

  it('keeps a day only when it changed, on the streak day from 4 AM', () => {
    const words = [answered(word('a'), 5, ...MEANING)];
    const first = recordLevelDay({}, words, [], at(6, 2));
    expect(Object.keys(first)).toEqual(['2026-12-05']);
    expect(recordLevelDay(first, words, [], NOW)).toBe(first);
    const grown = recordLevelDay(first, [...words, answered(word('b'), 20, ...MEANING)], [], NOW);
    expect(grown['2026-12-20'].french.meaning).toBe(first['2026-12-05'].french.meaning! * 2);
  });

  it('doesn\u2019t show a vocabulary test as growth, nor saving one of its words', () => {
    const batches = [{ id: 't', language: 'french', at: at(10), words: ['x', 'y'], source: 'Vocabulary test' }];
    const history = { '2026-12-05': { french: { meaning: 3 } } };
    const series = levelSeries(history, 'French', 'meaning', { current: { meaning: 3 }, total: 5, now: NOW });
    expect(new Set(series.points)).toEqual(new Set([5]));
    const known = answered(word('x'), 12, 'meaning', 'lyric');
    expect(countSkills([known], batches, 'French').meaning).toBe(0);
    expect(countSkills([known], batches, 'French').writing).toBe(countSkills([known], [], 'French').writing);
  });

  it('carries a day forward, ends on the words now, and stops at a past review\u2019s day', () => {
    const history = { '2026-12-05': { french: { meaning: 2 } }, '2026-12-10': { french: { meaning: 4 }, german: { meaning: 1 } } };
    const current = { meaning: 6 };
    const live = levelSeries(history, 'French', 'meaning', { current, total: 6, now: NOW });
    expect(live.days[0]).toBe('2026-12-05');
    expect(live.days.at(-1)).toBe('2026-12-20');
    expect(live.points.slice(0, 6)).toEqual([2, 2, 2, 2, 2, 4]);
    expect(live.points.at(-1)).toBe(6);
    const past = levelSeries(history, 'French', 'meaning', { current, total: 6, now: NOW, until: at(12) });
    expect(past.days.at(-1)).toBe('2026-12-12');
    expect(past.points.at(-1)).toBe(4);
    // Every language starts on the same day, so one range fits all of them
    expect(levelSeries(history, 'German', 'meaning', { current: { meaning: 1 }, total: 1, now: NOW }).days).toEqual(live.days);
  });

  it('gives a new language at least a week', () => {
    const { days, points } = levelSeries({}, 'French', 'average', { current: {}, total: 0, now: NOW });
    expect(days).toHaveLength(7);
    expect(points.every((p) => p === 0)).toBe(true);
  });

  it('syncs, keeping the larger count of two devices for each day', () => {
    expect(SYNCED_KEYS).toContain('level_history');
    const record = (data: object) => ({ kind: 'key' as const, id: 'level_history', data: JSON.stringify(data) });
    const merged = mergeRecord(record({ a: { french: { meaning: 2 } } }), record({ a: { french: { meaning: 3 } }, b: { german: { meaning: 1 } } }));
    expect(JSON.parse(merged.data!)).toEqual({ a: { french: { meaning: 3 } }, b: { german: { meaning: 1 } } });
  });
});

describe('growth range and axis', () => {
  it('drags each handle, or the window, within the days there are', () => {
    const start = lastDays(50, 21);
    expect(start).toEqual({ from: 28, to: 49 });
    expect(dragRange(start, 'from', -10, 50)).toEqual({ from: 18, to: 49 });
    expect(dragRange(start, 'from', 40, 50)).toEqual({ from: 46, to: 49 });
    expect(dragRange(start, 'to', 5, 50)).toEqual(start);
    expect(dragRange(start, 'to', -9, 50)).toEqual({ from: 28, to: 40 });
    expect(dragRange(start, 'window', -100, 50)).toEqual({ from: 0, to: 21 });
  });

  it('names the span', () => {
    expect([7, 14, 30, 31, 1].map(spanLabel)).toEqual(['1 week', '2 weeks', '1 month', '31 days', '1 day']);
  });

  it('fits the axis to the words in view, with at least two marks', () => {
    const { lo, hi, ticks } = graphScale([13628, 13646], 2);
    expect(lo).toBeGreaterThan(13600);
    expect(hi).toBeLessThan(13660);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(graphScale([5, 5], 2).ticks.length).toBeGreaterThanOrEqual(2);
  });

  it('sums a long history into a few bars', () => {
    const bars = gainBars([Array.from({ length: 400 }, (_, i) => i)]);
    expect(bars).toHaveLength(60);
    expect(Math.max(...bars)).toBe(1);
  });
});

describe('Review done graphs', () => {
  it('keeps the words before and after with a past review, so it opens as the same graph', () => {
    const before = [word('a')];
    const after = [{ ...answered(before[0], 20, ...MEANING) }];
    const live = reviewLevelGains(before, after, [{ language: 'French', typeId: 'meaning' }]);
    const kept = JSON.parse(JSON.stringify(compactLevelGains(live)));
    expect(hasKnown(live)).toBe(true);
    expect(hasKnown(kept)).toBe(true);
    expect(knownGained(kept[0].skills[0])).toBeGreaterThan(0);
    expect(knownGained(kept[0].skills[0])).toBeCloseTo(knownGained(live[0].skills[0]));
    delete kept[0].average.before.known;
    expect(hasKnown(kept)).toBe(false);
  });

  it('leaves the sidebar\u2019s Progress tab with its bars', () => {
    const stats = readFileSync(join(__dirname, '../src/components/ProgressStats.tsx'), 'utf8');
    expect(stats).toContain('<CefrLanguageRows');
    expect(stats).not.toMatch(/LevelGraph|DayRangeBar/);
  });
});
