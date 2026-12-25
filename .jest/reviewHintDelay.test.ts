import { readFileSync } from 'fs';
import { join } from 'path';

const read = (path: string) => readFileSync(join(__dirname, '../src/components', path), 'utf8');

// LYR-391: the Review quiz's hints show only after 10 seconds, with an animation
describe('review quiz hint delay', () => {
  it('waits 10 seconds, then fades in', () => {
    const reveal = read('DelayedReveal.tsx');
    expect(reveal).toContain('HINT_DELAY_MS = 10_000');
    expect(reveal).toContain('entering={FadeInDown.duration(');
    // Its place is kept while unseen, so "I don't remember" doesn't move
    expect(reveal).toMatch(/opacity: 0 \}\} pointerEvents="none"/);
  });

  it('delays both kinds of hint section, but not one with a hint already taken', () => {
    const review = read('ReviewSession.tsx');
    expect(review).toContain('useDelayed(HINT_DELAY_MS, hints > 0 || sayHints.length > 0 || pickSwitched)');
    expect(review.match(/<DelayedReveal shown=\{hintsReady\}>/g)?.length).toBe(2);
  });
});
