import { readFileSync } from 'fs';
import { join } from 'path';
vi.mock('react-native-reanimated', () => ({ default: {}, Easing: {}, useAnimatedStyle: vi.fn(), useSharedValue: vi.fn(), withDelay: vi.fn(), withTiming: vi.fn() }));

import { REVIEW_CARD_GAP, SKILLS_DOCK_GAP } from '../src/utils/reviewSkillRows';

// LYR-153: the space between the skills strip and Look up / Next was 4 px, now 12 px
describe('review skills strip gap above the buttons', () => {
  it('is 12 px', () => {
    expect(SKILLS_DOCK_GAP).toBe(12);
    expect(REVIEW_CARD_GAP).toBe(10);
  });

  it('comes from the card gap plus the dock margin', () => {
    const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).toContain('marginBottom: SKILLS_DOCK_GAP - REVIEW_CARD_GAP');
    // No space above it: the quiz scrolling above is cut off right at its top edge
    expect(src).toContain('marginTop: -REVIEW_CARD_GAP');
    expect(src.match(/gap: REVIEW_CARD_GAP/g)?.length).toBe(2);
  });
});

// LYR-153: the skills strip hides when the answer comes in and pops in with the rest of the result
describe('review skills strip reveal', () => {
  it('pops in only when the answer turns on', async () => {
    const { revealsOnTurn, REVEAL } = await import('../src/components/Reveal');
    expect(revealsOnTurn(false, true)).toBe(true);
    expect(revealsOnTurn(true, true)).toBe(false);
    expect(revealsOnTurn(false, false)).toBe(false);
    expect(REVEAL.skills).toBeLessThan(REVEAL.actions);
  });

  it('wraps the strip in RevealOnTurn keyed to the answer', () => {
    const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).toMatch(/<RevealOnTurn[^>]*on=\{answered\}[^>]*delay=\{REVEAL\.skills\}[^>]*style=\{\[styles\.skillsDock, !buildingShown && styles\.skillsDockTouching\]\}>\s*<ReviewSkillsStrip/);
  });
});
