import { learnModeIcon } from '../src/utils/learnModeIcon';

describe('learnModeIcon', () => {
  it('locks the Song tab while a review keeps it off', () => {
    expect(learnModeIcon('song', 'musical-notes-outline', true, false)).toBe('lock-closed-outline');
  });
  it('keeps the icon when the tab is on, or off only because no song is open', () => {
    expect(learnModeIcon('song', 'musical-notes-outline', false, false)).toBe('musical-notes-outline');
    expect(learnModeIcon('song', 'musical-notes-outline', true, true)).toBe('musical-notes-outline');
  });
  it('never locks the other tabs', () => {
    expect(learnModeIcon('quiz', 'school-outline', true, false)).toBe('school-outline');
  });
});
