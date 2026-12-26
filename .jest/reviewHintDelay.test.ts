import { readFileSync } from 'fs';
import { join } from 'path';

const read = (path: string) => readFileSync(join(__dirname, '../src/components', path), 'utf8');

// LYR-391: the Review quiz's hints show only after 10 seconds, with an animation
describe('review quiz hint delay', () => {
  it('waits 10 seconds, then opens up', () => {
    const reveal = read('DelayedReveal.tsx');
    expect(reveal).toContain('HINT_DELAY_MS = 10_000');
  });

  // LYR-427: no empty space is kept for the hints; "I don't remember" is pushed down as they open
  it('takes no room until then, its parent\'s gap included', () => {
    expect(read('DelayedReveal.tsx')).toContain('<PullDown down={!shown} gap={gap} duration={450}>');
    expect(read('PullDown.tsx')).toContain('maxHeight: open.value >= 1 ? 1000 : open.value * height.value');
    expect(read('PullDown.tsx')).toContain('marginTop: (open.value - 1) * gap');
    expect(read('WordQuiz.tsx')).toContain('gap: QUIZ_GAP');
  });

  it('delays both kinds of hint section, but not one with a hint already taken', () => {
    const review = read('ReviewSession.tsx');
    expect(review).toContain('useDelayed(HINT_DELAY_MS, hints > 0 || sayHints.length > 0 || pickSwitched)');
    expect(review.match(/<DelayedReveal shown=\{hintsReady\} gap=\{QUIZ_GAP\}>/g)?.length).toBe(2);
  });
});
