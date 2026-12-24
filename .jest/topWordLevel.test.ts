import { readFileSync } from 'node:fs';
import { topWordLevel } from '../src/utils/topModes';

describe('Top row level (LYR-313)', () => {
  it('colors a known-list word Known, like Word Details at 100%', () => {
    expect(topWordLevel(undefined, true)).toBe('Known');
    expect(topWordLevel(undefined, false)).toBeUndefined();
    expect(topWordLevel({ masteryLevel: 'Recalled' }, false)).toBe('Recalled');
    expect(topWordLevel({}, false)).toBe('Seen');
  });

  it('is what Seen, Unsaved and Common rows use', () => {
    const src = readFileSync('src/screens/WordsScreen.tsx', 'utf8');
    expect(src.match(/topWordLevel\(/g)).toHaveLength(3);
  });
});
