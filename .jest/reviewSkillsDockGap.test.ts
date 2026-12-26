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

  it('is inside what slides down, so none is left under the buttons once the panel is hidden (LYR-413)', () => {
    const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).toContain('skillsDockUnderButtons: { marginTop: -REVIEW_CARD_GAP }');
    expect(src).toContain('skillsDockSpace: { paddingTop: SKILLS_DOCK_GAP }');
    // No space above it when nothing sits between: the quiz scrolling above is cut off right at its top edge
    expect(src).toContain('marginTop: -REVIEW_CARD_GAP');
    expect(src.match(/gap: REVIEW_CARD_GAP/g)?.length).toBe(2);
  });
});

// LYR-163: the skills strip is docked last, under Check or Look up / Next, and stays shown through the answer
describe('review skills strip dock', () => {
  const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

  it('sits under the buttons, so it stays put whether the quiz has a Check button or not', () => {
    const strip = src.indexOf('<ReviewSkillsStrip entry=');
    expect(strip).toBeGreaterThan(src.indexOf('<PickCheckButton pick={pickCheck!}'));
    expect(strip).toBeGreaterThan(src.indexOf('<Text style={styles.outlineText}>Look up</Text>'));
    expect(src).toMatch(/style=\{\[styles\.skillsDock, checkShown \|\| nextShown \? styles\.skillsDockUnderButtons : !buildingShown && styles\.skillsDockTouching, bottomPad\]\}>\s*<PanelPullDown [^>]*>[\s\S]{0,140}<View style=\{\(checkShown \|\| nextShown\) && styles\.skillsDockSpace\}>\s*<ReviewSkillsStrip/);
  });

  it('is never hidden and popped back in', async () => {
    expect(src).not.toMatch(/RevealOnTurn/);
    const reveal = await import('../src/components/Reveal');
    expect('RevealOnTurn' in reveal).toBe(false);
  });
});

// LYR-163: Check turns into Next in one row, and Look up slides in from the left, instead of the row popping in
describe('review answer buttons', () => {
  const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
  const row = src.slice(src.indexOf('{(checkShown || nextShown) && ('), src.indexOf('{skillsDocked && ('));

  it('keeps one row through the answer, Check and Next in the same animated slot', () => {
    expect(row).toMatch(/<Animated\.View layout=\{LinearTransition[^>]*style=\{styles\.mainAction\}>\s*\{nextShown \? \(/);
    expect(row).toContain('<PickCheckButton pick={pickCheck!}');
    expect(row).not.toMatch(/<Reveal /);
  });

  it('slides Look up in from off the left edge', () => {
    expect(row).toMatch(/entering=\{SlideInLeft[^}]*\}>\s*<BusyTouchable[^>]*\n\s*style=\{\[styles\.button, styles\.outlineButton, styles\.actionButton\]\}/);
    expect(row.indexOf('SlideInLeft')).toBeLessThan(row.indexOf('styles.mainAction'));
  });
});
