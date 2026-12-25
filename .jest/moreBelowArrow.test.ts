import { readFileSync } from 'fs';
import { join } from 'path';
import { hasMoreBelow, isStillBelow } from '../src/utils/moreBelow';

const read = (path: string) => readFileSync(join(__dirname, '../src/components', path), 'utf8');

// LYR-399: a floating down arrow above Look up and Next while the answered quiz goes on below
describe('more below arrow', () => {
  it('shows only while something is left to scroll to', () => {
    expect(hasMoreBelow(0, 500, 900)).toBe(true);
    expect(hasMoreBelow(400, 500, 900)).toBe(false);
    expect(hasMoreBelow(0, 500, 500)).toBe(false);
    expect(hasMoreBelow(0, 500, 506)).toBe(false);
    expect(hasMoreBelow(0, 0, 900)).toBe(false);
  });

  it('is not fooled by an offset left over from longer content', () => {
    expect(hasMoreBelow(800, 500, 600)).toBe(false);
  });

  it('floats up and down, and shows on the answered review quiz', () => {
    expect(read('MoreBelowScroll.tsx')).toContain('withRepeat(withTiming(');
    expect(read('ReviewSession.tsx')).toMatch(/<MoreBelowScroll arrow=\{nextShown\}/);
  });
});

// LYR-400: the arrow widens into a "Say it +25" pill while the bonus Speaking quiz is below
describe('Speaking quiz pill', () => {
  it('counts the quiz as below until enough of it shows', () => {
    expect(isStillBelow(900, 700)).toBe(true);
    expect(isStillBelow(680, 700)).toBe(true);
    expect(isStillBelow(600, 700)).toBe(false);
    expect(isStillBelow(100, 700)).toBe(false);
  });

  it('is told by the say-it row where it is, and names its points', () => {
    expect(read('SayItRow.tsx')).toMatch(/const below = useBonusBelow\(points\)/);
    expect(read('SayItRow.tsx')).toContain('<View {...below} style={styles.box}>');
    expect(read('MoreBelowScroll.tsx')).toContain('>Say it</Text>');
  });
});
