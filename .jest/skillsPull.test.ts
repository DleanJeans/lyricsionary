import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { asksPanelBack } from '../src/utils/moreBelow';

describe('pulling the skills panel down (LYR-394)', () => {
  const source = readFileSync('src/components/ReviewSkillsStrip.tsx', 'utf8');

  it('has an arrow on the quick answer line that turns up once pulled down', () => {
    expect(source).toMatch(/<QuickNote note=\{quick\}[^>]*>\s*<TouchableOpacity/);
    expect(source).toContain("name={down ? 'chevron-up' : 'chevron-down'}");
  });

  it('never stays down without the line that brings it back', () => {
    expect(source).toContain('const down = pulled && !!quick;');
  });
});

describe('skills panel out of the way of the bonus Speaking quiz (LYR-413)', () => {
  const session = readFileSync('src/components/ReviewSession.tsx', 'utf8');
  const scroll = readFileSync('src/components/MoreBelowScroll.tsx', 'utf8');

  it('goes down while there are cards to make room for, and not while it celebrates (LYR-430)', () => {
    expect(session).toMatch(/panel=\{skillsDocked \? \([\s\S]{0,900}<ReviewSkillsStrip/);
    expect(scroll).toContain('const moves = hasCards && !panelHeld && !asked && height > 0;');
  });
});

describe('a swipe up brings the panel back when nothing can scroll (LYR-575)', () => {
  const scroll = readFileSync('src/components/MoreBelowScroll.tsx', 'utf8');

  it('asks for it when the cards fit the view exactly, or are scrolled to the end', () => {
    expect(asksPanelBack(true, { offset: 0, viewport: 489, content: 489 })).toBe(true);
    expect(asksPanelBack(true, { offset: 60, viewport: 429, content: 489 })).toBe(true);
  });

  it('leaves a swipe that can scroll, and one with the panel already up, alone', () => {
    expect(asksPanelBack(true, { offset: 0, viewport: 331, content: 489 })).toBe(false);
    expect(asksPanelBack(false, { offset: 0, viewport: 489, content: 489 })).toBe(false);
  });

  it('keeps the panel up until the cards are tapped or replaced', () => {
    expect(scroll).toContain('!asked && height > 0');
    expect(scroll).toMatch(/cardsTapped: \(\) => \{\s*changedAt\.current = Date\.now\(\);\s*setAsked\(false\);/);
  });

  it('is watched for on each platform', () => {
    expect(scroll).toContain("Platform.OS === 'android' ? <GestureDetector gesture={swipe}>");
    expect(scroll).toContain("Platform.OS === 'ios' && y >");
    expect(scroll).toContain('onTouchMove: (e: GestureResponderEvent)');
  });

  it('follows the finger that pulls it back (LYR-621)', () => {
    expect(scroll).toContain('pulled(-e.translationY)');
    expect(scroll).toContain('pulled(touch.current.y - finger(e).pageY)');
  });
});
