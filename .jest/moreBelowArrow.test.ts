import { readFileSync } from 'fs';
import { join } from 'path';
import { followTo, fullyInView, hasMoreBelow, isStillBelow, pointsBelow } from '../src/utils/moreBelow';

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
    expect(read('ReviewSession.tsx')).toMatch(/<MoreBelowScroll arrow=\{nextShown \|\| \(finished && !onDone\)\}/);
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
    expect(read('ReviewSession.tsx').match(/<BelowMark \/>/g)).toHaveLength(4);
    expect(read('WordQuiz.tsx').match(/<BelowMark \/>/g)).toHaveLength(2);
    expect(read('SayMore.tsx').match(/<BelowMark \/>/g)).toHaveLength(2);
    expect(read('SayItRow.tsx')).toContain('<BelowMark />');
    expect(read('LineTypingQuiz.tsx')).toContain('<BelowMark />');
  });
});

// LYR-412: the bottom cards shrink while the mic listens and expand after, and the scroll follows them
describe('following the bottom cards', () => {
  it('goes back to the bottom when it was there', () => {
    // Listening: 45 px shorter, so the scroll was pulled back to 45; then what was heard makes them 55 px taller
    expect(followTo({ top: 194, height: 157 }, true, at(45, 251, 351))).toBe(100);
  });

  it('shows the cards down to their bottom edge when it was not', () => {
    expect(followTo({ top: 300, height: 100 }, false, at(100, 250, 600))).toBe(150);
  });

  it('stays put when they already show', () => {
    expect(followTo({ top: 300, height: 100 }, false, at(200, 250, 600))).toBeNull();
    expect(followTo({ top: 100, height: 100 }, true, at(0, 250, 200))).toBeNull();
  });

  it('never scrolls the top of tall cards off screen', () => {
    expect(followTo({ top: 200, height: 500 }, true, at(150, 250, 700))).toBe(192);
  });

  it('follows the bonus Speaking quiz and what comes after it', () => {
    expect(read('ReviewSession.tsx')).toMatch(/bottom: correct && sayIt && \(sayIt\.said \|\| !noSayBonus\) \? \(\s*<FollowedCards[^>]*>[\s\S]*<SayItRow[\s\S]*<SayMore[\s\S]*<\/FollowedCards>/);
  });
});

// LYR-418: Next scrolls to the bottom first while the arrow shows, and moves on at the second tap
describe('Next with more below', () => {
  const session = read('ReviewSession.tsx');

  it('goes by the arrow itself, so the two never disagree', () => {
    expect(read('MoreBelowScroll.tsx')).toMatch(/if \(pointing\) scroll\.current\?\.scrollToEnd/);
    expect(read('MoreBelowScroll.tsx')).toContain('{pointing ? <FloatingArrow');
  });

  it('takes one extra tap at most for a result, by button or Enter', () => {
    expect(session).toContain('if (shownBelowAt.current !== index && below.current?.toBottomIfMore()) shownBelowAt.current = index;');
    expect(session).toContain('onPress={goNext}');
    expect(session).toContain('next: goNext }');
  });
});

// LYR-427: a speaking quiz opened scrolled to the end of the result before it, its line out of sight
describe('the next quiz starts at its top', () => {
  it('scrolls back up when another quiz takes its place', () => {
    const session = read('ReviewSession.tsx');
    expect(session).toContain('const shownQuiz = `${index} ${item?.entry.id} ${finished}`;');
    expect(session).toContain('useLayoutEffect(() => below.current?.toTop(), [shownQuiz]);');
    expect(read('MoreBelowScroll.tsx')).toContain('scroll.current?.scrollTo({ y: 0, animated: false });');
  });
});

// LYR-429: Review done's buttons come after the words and scroll with them, with the same floating arrow
describe('Review done buttons', () => {
  const session = read('ReviewSession.tsx');
  const scrolled = session.slice(session.indexOf('<MoreBelowScroll arrow='), session.indexOf('</MoreBelowScroll>'));

  it('are inside the scroll view, after the words, not docked under it', () => {
    expect(scrolled.indexOf('<ReviewDoneView')).toBeGreaterThan(-1);
    expect(scrolled.indexOf('<ReviewDoneView')).toBeLessThan(scrolled.indexOf('styles.finishedActions'));
    for (const label of ['moreWordsLabel(moreCount)', 'Back to setup</Text>', 'Line by line</Text>', '>Done</Text>']) {
      expect(scrolled).toContain(label);
    }
    expect(session).not.toContain('finishedDock');
  });

  it('keep the arrow up until their last row shows', () => {
    expect(scrolled).toMatch(/<View style=\{styles\.dockRow\}>\s*<BelowMark \/>/);
  });
});

// The row LYR-439 gave the arrow showed as a solid bar above the nav bar on Review done, cutting off the cards
describe('the arrow on Review done', () => {
  it('floats over the scroll, with no row of its own under it', () => {
    expect(read('MoreBelowScroll.tsx')).not.toMatch(/arrowRow|ARROW_ROW/);
    expect(read('ReviewSession.tsx')).not.toContain('arrowRow');
  });
});

// LYR-630: the level up badge popped at the bottom edge, behind the arrow
describe('level up once Level progress is fully in view', () => {
  const area = { top: 100, bottom: 700 };
  const pill = (y: number) => ({ y, height: 24 });

  it('waits while the card runs past the bottom', () => {
    expect(fullyInView({ y: 600, height: 400 }, pill(660), area)).toBe(false);
    expect(fullyInView({ y: 320, height: 400 }, pill(380), area)).toBe(false);
    expect(fullyInView({ y: 300, height: 400 }, pill(360), area)).toBe(true);
  });

  it('waits while its top is scrolled off', () => {
    expect(fullyInView({ y: 60, height: 400 }, pill(120), area)).toBe(false);
  });

  it('takes a card taller than the view once it fills it, its badge showing', () => {
    expect(fullyInView({ y: 400, height: 900 }, pill(460), area)).toBe(false);
    expect(fullyInView({ y: 150, height: 900 }, pill(210), area)).toBe(true);
    expect(fullyInView({ y: -200, height: 900 }, pill(300), area)).toBe(true);
    expect(fullyInView({ y: -200, height: 900 }, pill(40), area)).toBe(false);
    expect(fullyInView({ y: -200, height: 900 }, pill(690), area)).toBe(false);
  });

  it('is what Review done goes by, above the arrow', () => {
    expect(read('ReviewLevelGraphs.tsx')).toContain('fullyInView(box, pill, area)');
    expect(read('ReviewLevelGraphs.tsx')).toContain('useShownArea()');
    expect(read('MoreBelowScroll.tsx')).toContain('pointingNow.current ? ARROW_ROOM : 0');
  });
});
