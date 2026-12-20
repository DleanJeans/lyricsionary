import { canReloadNow, fitFontSize, RESUME_CHECK_GAP_MS, shouldCheckOnResume } from '../src/utils/resumeUpdate';

// LYR-173: update check when the app comes back to the front
describe('update on resume', () => {
  it('checks only when not just checked', () => {
    expect(shouldCheckOnResume({ lastCheckAt: 0, now: RESUME_CHECK_GAP_MS })).toBe(true);
    expect(shouldCheckOnResume({ lastCheckAt: 0, now: RESUME_CHECK_GAP_MS - 1 })).toBe(false);
  });
  it('shrinks a label to fit one line, never below the minimum', () => {
    expect(fitFontSize(300, 'Check for updates')).toBe(13);
    expect(fitFontSize(80, 'Check for updates')).toBeLessThan(13);
    expect(fitFontSize(20, 'Check for updates')).toBe(9);
    expect(fitFontSize(0, 'Check for updates')).toBe(13);
  });
  it('does not restart in a review or while typing', () => {
    expect(canReloadNow({ reviewRunning: false, typing: false })).toBe(true);
    expect(canReloadNow({ reviewRunning: true, typing: false })).toBe(false);
    expect(canReloadNow({ reviewRunning: false, typing: true })).toBe(false);
  });
});
