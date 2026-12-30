import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { keptScroll, pagePlace, staysPut, topIn } from '../src/utils/cardAnchor';

describe('LYR-564 the edited card stays put while Meanings rows come and go', () => {
  it('scrolls by as much as what is above grew or shrank', () => {
    expect(keptScroll(300, 0, 46, 800)).toEqual({ scrollY: 346, minHeight: 1146 });
    expect(keptScroll(300, 0, -46, 800)).toEqual({ scrollY: 254, minHeight: 1054 });
  });

  it('moves the card up rather than add blank room on top when there is less scrolled than it shrank (LYR-637)', () => {
    expect(keptScroll(10, 0, -46, 800)).toEqual({ scrollY: 0, minHeight: 800 });
    // Room a phone has scrolled past doesn't count as part of what is above
    expect(keptScroll(100, 36, 46, 800)).toEqual({ scrollY: 110, minHeight: 910 });
  });

  it('scrolls a phone only by what the blank room scrolled past above cannot take', () => {
    // Meanings went: the room grows, no scroll, all of it out of view
    expect(pagePlace({ scrollY: 0 }, 136)).toEqual({ spacer: 136, by: 0 });
    // They came back: the room shrinks
    expect(pagePlace({ scrollY: 48 }, 136)).toEqual({ spacer: 88, by: 0 });
    // More than there's room for: the page scrolls by the rest
    expect(pagePlace({ scrollY: 48 }, 0)).toEqual({ spacer: 0, by: 48 });
    // Never blank room in view: none when the page is at its top
    expect(pagePlace({ scrollY: 0 }, 0)).toEqual({ spacer: 0, by: 0 });
  });

  it('is asked for by every edit in a card, and animates the rows', () => {
    const screen = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen.match(/cardAnchor\.keep\(\);/g)).toHaveLength(3);
    expect(screen).toContain('ref={cardAnchor.cardsRef}');
    expect(readFileSync('src/components/WordMeanings.tsx', 'utf8')).toContain('<Animated.View key={row} {...ANIMATE}>');
  });

  it('holds the cards whenever what changed above them is out of view, edited or not', () => {
    expect(staysPut(300, 300)).toBe(true);
    expect(staysPut(300, 299)).toBe(false);
  });

  it('measures at once, and not what is not laid out', () => {
    const view = (top: number, width = 390) => ({ getBoundingClientRect: () => ({ top, width }) });
    expect(topIn(view(-20), view(-320))).toBe(300);
    expect(topIn(view(0, 0), view(-320))).toBeUndefined();
    expect(topIn(null, view(0))).toBeUndefined();
  });

  it('moves the page before the change is drawn, not when its onLayout comes', () => {
    const hook = readFileSync('src/hooks/useCardAnchor.ts', 'utf8');
    expect(hook).toContain('useLayoutEffect(() => settle(false));');
    // A phone gets a scroll late, so it moves the page itself as it draws, by as much as the mark moved
    expect(hook).toContain('maintainVisibleContentPosition: { minIndexForVisible: 0 }');
    const page = readFileSync('src/components/CardPage.tsx', 'utf8');
    expect(page.indexOf('styles.mark')).toBeLessThan(page.indexOf('ref={anchor.spacerRef}'));
    // Not as state, which waits for the whole Word Editor to be drawn again
    expect(hook).not.toContain('useState(');
    expect(hook).toContain('spacerRef.current?.setNativeProps({ style: { marginTop: room - now.drawn } })');
    // Meanings that go when another word opens are made up for as they're drawn, not after. On a view of their own: React
    // Native shows what React is about to set on one with setNativeProps early
    expect(page).toContain('anchor.padToDraw(pageKey, hasMeanings)');
    expect(page).toContain('<View ref={anchor.drawnRef} collapsable={false} style={{ height: room }} />');
    expect(hook).not.toContain('drawnRef.current?.setNativeProps');
  });
});
