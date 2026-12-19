import { readFileSync } from 'fs';
import { join } from 'path';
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
    expect(src.match(/gap: REVIEW_CARD_GAP/g)?.length).toBe(2);
  });
});
