import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { daysBetween, startOfDay } from '../src/utils/days';
import { editDistance } from '../src/utils/editDistance';
import { createListeners } from '../src/utils/listeners';
import { shuffle } from '../src/utils/shuffle';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
const sources = files(join(__dirname, '../src')).map((path) => ({ path: path.split('/src/')[1], code: readFileSync(path, 'utf8') }));
const filesWith = (pattern: RegExp) => sources.filter((s) => pattern.test(s.code)).map((s) => s.path);

describe('shared helpers (LYR-347)', () => {
  it('counts edits, for text and for sounds', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance(['a', 'b'], ['a'])).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
  });

  it('shuffles a copy and keeps every item', () => {
    const items = [1, 2, 3, 4];
    expect(shuffle(items, () => 0)).toEqual([2, 3, 4, 1]);
    expect(items).toEqual([1, 2, 3, 4]);
    expect(shuffle(items).sort()).toEqual(items);
  });

  it('counts calendar days, not 24 hours', () => {
    const lateMonday = new Date(2026, 0, 5, 23, 50).getTime();
    const earlyTuesday = new Date(2026, 0, 6, 0, 10).getTime();
    expect(daysBetween(lateMonday, earlyTuesday)).toBe(1);
    expect(daysBetween(earlyTuesday, lateMonday)).toBe(-1);
    expect(startOfDay(lateMonday)).toBe(new Date(2026, 0, 5).getTime());
  });

  it('tells listeners until they unsubscribe', () => {
    const { subscribe, notify } = createListeners<number>();
    const heard: number[] = [];
    const stop = subscribe((n) => heard.push(n));
    notify(1);
    stop();
    notify(2);
    expect(heard).toEqual([1]);
  });

  it('has one copy of each helper', () => {
    expect(filesWith(/random\(\) \* \(i \+ 1\)|random\(\) - 0\.5/)).toEqual(['utils/shuffle.ts']);
    expect(filesWith(/indexedDB\.open\(/)).toEqual(['services/webStore.ts']);
    expect(filesWith(/function formatBytes/)).toEqual(['utils/storageUsage.ts']);
    expect(filesWith(/row\[j - 1\] \+ \(/)).toEqual(['utils/editDistance.ts']);
    expect(filesWith(/setHours\(0, 0, 0, 0\)/)).toEqual(['utils/days.ts']);
  });
});
