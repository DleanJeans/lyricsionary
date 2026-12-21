import {
  afterUpdateDownload,
  canReloadNow,
  downloadUpdateInBackground,
  fitFontSize,
  RESUME_CHECK_GAP_MS,
  shouldCheckOnResume,
} from '../src/utils/resumeUpdate';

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

// LYR-191: updates download in the background and are used on the next launch, never reloading mid-use
describe('apply updates on next launch', () => {
  const idle = { reviewRunning: false, typing: false };

  it('never reloads while on, even with auto reload on and nothing going on', () => {
    expect(afterUpdateDownload({ applyOnNextLaunch: true, autoReload: true, ...idle })).toBe('wait');
    expect(afterUpdateDownload({ applyOnNextLaunch: true, autoReload: false, ...idle })).toBe('wait');
  });

  it('off: the old auto reload decides, and only when nothing would be lost', () => {
    expect(afterUpdateDownload({ applyOnNextLaunch: false, autoReload: true, ...idle })).toBe('reload');
    expect(afterUpdateDownload({ applyOnNextLaunch: false, autoReload: false, ...idle })).toBe('wait');
    expect(afterUpdateDownload({ applyOnNextLaunch: false, autoReload: true, reviewRunning: true, typing: false })).toBe('wait');
    expect(afterUpdateDownload({ applyOnNextLaunch: false, autoReload: true, reviewRunning: false, typing: true })).toBe('wait');
  });

  it('at launch: a found update downloads and shows the update button, with no restart', async () => {
    const fetch = vi.fn(async () => {});
    const onReady = vi.fn();
    expect(await downloadUpdateInBackground({ check: async () => ({ isAvailable: true }), fetch, onReady })).toBe('downloaded');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('at launch: no update, or offline, leaves the button alone', async () => {
    const fetch = vi.fn(async () => {});
    const onReady = vi.fn();
    expect(await downloadUpdateInBackground({ check: async () => ({ isAvailable: false }), fetch, onReady })).toBe('none');
    expect(await downloadUpdateInBackground({ check: async () => { throw new Error('offline'); }, fetch, onReady })).toBe('failed');
    expect(
      await downloadUpdateInBackground({ check: async () => ({ isAvailable: true }), fetch: async () => { throw new Error('cut'); }, onReady })
    ).toBe('failed');
    expect(fetch).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe('check button label (LYR-194)', () => {
  it('the check button has no icon, so its label fits a narrow button at a readable size', () => {
    expect(fitFontSize(120, 'Check for updates', 13, 8)).toBeGreaterThanOrEqual(8);
  });
  it('VersionInfo draws no refresh icon on the check button', async () => {
    const fs = await import('fs');
    expect(fs.readFileSync('src/components/VersionInfo.tsx', 'utf8')).not.toContain('refresh-outline');
  });
});
