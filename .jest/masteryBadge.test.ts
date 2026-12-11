import { masteryBadgeLabel } from '../src/utils/masteryBadge';

describe('masteryBadgeLabel', () => {
  it('says NEW for an unsaved word', () => {
    expect(masteryBadgeLabel(true, undefined, 'Seen')).toBe('NEW');
  });
  it('shows a saved word as a percent', () => {
    expect(masteryBadgeLabel(false, 40, 'Seen')).toBe('40%');
    expect(masteryBadgeLabel(false, 0, 'Seen')).toBe('0%');
  });
  it('falls back to the level name with no score', () => {
    expect(masteryBadgeLabel(false, undefined, 'Seen')).toBe('SEEN');
  });
});
