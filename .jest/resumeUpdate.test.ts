import { canReloadNow, RESUME_CHECK_GAP_MS, shouldCheckOnResume } from '../src/utils/resumeUpdate';

// LYR-173: update check when the app comes back to the front
describe('update on resume', () => {
  it('checks only when on and not just checked', () => {
    expect(shouldCheckOnResume({ enabled: true, lastCheckAt: 0, now: RESUME_CHECK_GAP_MS })).toBe(true);
    expect(shouldCheckOnResume({ enabled: true, lastCheckAt: 0, now: RESUME_CHECK_GAP_MS - 1 })).toBe(false);
    expect(shouldCheckOnResume({ enabled: false, lastCheckAt: 0, now: 1e9 })).toBe(false);
  });
  it('does not restart in a review or while typing', () => {
    expect(canReloadNow({ reviewRunning: false, typing: false })).toBe(true);
    expect(canReloadNow({ reviewRunning: true, typing: false })).toBe(false);
    expect(canReloadNow({ reviewRunning: false, typing: true })).toBe(false);
  });
});
