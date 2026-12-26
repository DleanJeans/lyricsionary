import { readFileSync } from 'fs';
import { join } from 'path';
import { hasMoreBelow, isStillBelow, pointsBelow } from '../src/utils/moreBelow';

const at = (offset: number, viewport: number, content: number) => ({ offset, viewport, content });
const read = (path: string) => readFileSync(join(__dirname, '../src/components', path), 'utf8');

// LYR-399: a floating down arrow above Look up and Next while the answered quiz goes on below
describe('more below arrow', () => {
  it('shows only while something is left to scroll to', () => {
    expect(hasMoreBelow(at(0, 500, 900))).toBe(true);
    expect(hasMoreBelow(at(400, 500, 900))).toBe(false);
    expect(hasMoreBelow(at(0, 500, 500))).toBe(false);
    expect(hasMoreBelow(at(0, 500, 506))).toBe(false);
    expect(hasMoreBelow(at(0, 0, 900))).toBe(false);
  });

  it('is not fooled by an offset left over from longer content', () => {
    expect(hasMoreBelow(at(800, 500, 600))).toBe(false);
  });

  it('floats up and down, and shows on the answered review quiz', () => {
    expect(read('MoreBelowScroll.tsx')).toContain('withRepeat(withTiming(');
    expect(read('ReviewSession.tsx')).toMatch(/<MoreBelowScroll arrow=\{nextShown\}/);
  });
});

// LYR-400: the arrow widens into a "Say it +25" pill while the bonus Speaking quiz is below
describe('Speaking quiz pill', () => {
  it('counts the quiz as below until some of it shows', () => {
    expect(isStillBelow(900, at(0, 700, 1200))).toBe(true);
    expect(isStillBelow(695, at(0, 700, 1200))).toBe(true);
    expect(isStillBelow(680, at(0, 700, 1200))).toBe(false);
    expect(isStillBelow(900, at(300, 700, 1200))).toBe(false);
  });

  it('is told by the say-it row where it is, and names its points', () => {
    expect(read('SayItRow.tsx')).toMatch(/const below = useBelowMark\(points\)/);
    expect(read('SayItRow.tsx')).toContain('<View {...below} style={styles.box}>');
    expect(read('MoreBelowScroll.tsx')).toContain('>Say it</Text>');
  });
});

// LYR-409: no arrow once every element is on screen, even if the last one shows only in part
describe('arrow and elements shown in part', () => {
  it('hides while the last element is cut off by the bottom edge', () => {
    expect(pointsBelow([0, 200, 400], at(0, 500, 700))).toBe(false);
  });

  it('shows while an element is wholly off screen, until scrolled to', () => {
    expect(pointsBelow([0, 200, 600], at(0, 500, 700))).toBe(true);
    expect(pointsBelow([0, 200, 600], at(150, 500, 700))).toBe(false);
  });

  it('counts an element showing only its edge as off screen', () => {
    expect(pointsBelow([490], at(0, 500, 700))).toBe(true);
  });

  it('goes by the content left when no element is marked', () => {
    expect(pointsBelow([], at(0, 500, 700))).toBe(true);
    expect(pointsBelow([], at(200, 500, 700))).toBe(false);
  });

  it('knows every element a review answer can end on', () => {
    expect(read('ReviewSession.tsx').match(/<BelowMark \/>/g)).toHaveLength(2);
    expect(read('WordQuiz.tsx').match(/<BelowMark \/>/g)).toHaveLength(2);
    expect(read('SayMore.tsx').match(/<BelowMark \/>/g)).toHaveLength(2);
    expect(read('SayItRow.tsx')).toContain('<BelowMark />');
    expect(read('LineTypingQuiz.tsx')).toContain('<BelowMark />');
  });
});
