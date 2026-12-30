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
    expect(src).toContain('footerGap={!dockTouching}');
    expect(src).toContain('columnGap={REVIEW_CARD_GAP}');
    expect(src.match(/gap: REVIEW_CARD_GAP/g)?.length).toBe(2);
  });
});

// LYR-163: the skills strip is docked last, under Check or Look up / Next, and stays shown through the answer
describe('review skills strip dock', () => {
  const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

  it('sits under Check, so it stays put whether the quiz has a Check button or not', () => {
    const strip = src.indexOf('<ReviewSkillsStrip entry=');
    expect(strip).toBeGreaterThan(src.indexOf('<PickCheckButton pick={pickCheck!}'));
    expect(src).toMatch(/style=\{\[styles\.skillsDock, checkShown && styles\.skillsDockUnderButtons, bottomPad\]\}>[\s\S]{0,200}<View style=\{checkShown && styles\.skillsDockSpace\}>[\s\S]{0,500}<ReviewSkillsStrip/);
  });

  it('is never hidden and popped back in', async () => {
    expect(src).not.toMatch(/RevealOnTurn/);
    const reveal = await import('../src/components/Reveal');
    expect('RevealOnTurn' in reveal).toBe(false);
  });
});

// LYR-638: Look up and Next aren't docked, they scroll with the answered quiz. Check stays docked, so it's never under the fold
describe('review answer buttons', () => {
  const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
  const scrolled = src.slice(src.indexOf('<MoreBelowScroll arrow='), src.indexOf('</MoreBelowScroll>'));
  const split = scrolled.indexOf('usePanelHeld={');
  const docked = scrolled.slice(0, split);
  const content = scrolled.slice(split);

  it('end the scrolling quiz, after the question', () => {
    expect(content.indexOf('<QuizResumedContext.Provider')).toBeLessThan(content.indexOf('ref={actionsRef}'));
    expect(content).toContain('<Text style={styles.outlineText}>Look up</Text>');
    expect(content).toContain('onPress={goNext}');
    expect(docked).not.toContain('onPress={goNext}');
    expect(docked).toContain('<PickCheckButton pick={pickCheck!}');
  });

  it('get the more below arrow while they are under the fold', () => {
    expect(content).toMatch(/ref=\{actionsRef\}[\s\S]{0,200}<BelowMark \/>/);
  });

  it('slides Look up in from off the left edge', () => {
    expect(content).toMatch(/entering=\{SlideInLeft[^}]*\}>\s*<BusyTouchable[^>]*\n\s*style=\{\[styles\.button, styles\.outlineButton, styles\.actionButton\]\}/);
    expect(content.indexOf('SlideInLeft')).toBeLessThan(content.indexOf('styles.mainAction'));
  });
});
