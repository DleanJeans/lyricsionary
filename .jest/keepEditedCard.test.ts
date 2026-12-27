import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { keptScroll } from '../src/utils/cardAnchor';

describe('LYR-564 the edited card stays put while Meanings rows come and go', () => {
  it('scrolls by as much as what is above grew or shrank', () => {
    expect(keptScroll(300, 0, 46, 800)).toEqual({ spacer: 0, scrollY: 346, minHeight: 1146 });
    expect(keptScroll(300, 0, -46, 800)).toEqual({ spacer: 0, scrollY: 254, minHeight: 1054 });
  });

  it('adds blank room on top when there is less scrolled than it shrank, and gives it back', () => {
    expect(keptScroll(10, 0, -46, 800)).toEqual({ spacer: 36, scrollY: 0, minHeight: 800 });
    expect(keptScroll(0, 36, 46, 800)).toEqual({ spacer: 0, scrollY: 10, minHeight: 810 });
  });

  it('is asked for by every edit in a card, and animates the rows', () => {
    const screen = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen.match(/cardAnchor\.keep\(\);/g)).toHaveLength(3);
    expect(screen).toContain('cardAnchor.aboveChanged(');
    expect(readFileSync('src/components/WordMeanings.tsx', 'utf8')).toContain('<Animated.View key={row} {...ANIMATE}>');
  });
});
