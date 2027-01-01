import { readFileSync } from 'fs';
import { join } from 'path';
import { isNewerThanInstall, pickLatestApk } from '../src/utils/newApk';

const app = vi.hoisted(() => ({
  os: 'android',
  channel: 'preview',
  installedAt: new Date('2027-01-01T00:00:00Z'),
}));
vi.mock('react-native', () => ({
  Platform: { get OS() { return app.os; } },
  AppState: { addEventListener: () => ({ remove() {} }) },
}));
vi.mock('expo-updates', () => ({ get channel() { return app.channel; } }));

const release = (name: string, published_at: string) => ({ name, published_at, html_url: `https://github.com/r/${name}` });
const apk = release('lyricsionary-dev-preview-20270101-212236.zip', '2027-01-01T14:19:55Z');

describe('new APK (LYR-668)', () => {
  it('picks the newest APK release, not the extension or the emulator results', () => {
    const latest = pickLatestApk([
      release('Emulator test results', '2027-01-02T00:00:00Z'),
      release('Browser extension 0.8.0', '2027-01-02T00:00:00Z'),
      release('lyricsionary-dev-preview-20261227-041738.zip', '2026-12-26T21:26:09Z'),
      apk,
      { ...release('lyricsionary-dev-preview-draft.zip', '2027-01-03T00:00:00Z'), draft: true },
    ]);
    expect(latest?.name).toBe(apk.name);
  });

  it('is new only when published after the app was installed', () => {
    const latest = pickLatestApk([apk])!;
    expect(isNewerThanInstall(latest, new Date('2026-12-27T00:00:00Z'))).toBe(true);
    expect(isNewerThanInstall(latest, new Date('2027-01-02T00:00:00Z'))).toBe(false);
    expect(isNewerThanInstall(latest, null)).toBe(false);
  });

  it('asks GitHub only from the Android preview app, and not again right away', async () => {
    vi.stubGlobal('__DEV__', false);
    const ask = vi.fn(async () => ({ ok: true, json: async () => [apk] }));
    vi.stubGlobal('fetch', ask);
    vi.doMock('expo-application', () => ({ getLastUpdateTimeAsync: async () => app.installedAt }));
    const { checkNewApk, useApkStore } = await import('../src/store/useNewApk');

    app.os = 'ios';
    await checkNewApk(true);
    app.os = 'android';
    app.channel = 'development';
    await checkNewApk(true);
    expect(ask).not.toHaveBeenCalled();

    app.channel = 'preview';
    await checkNewApk();
    await checkNewApk();
    expect(ask).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    expect(useApkStore.getState().release?.name).toBe(apk.name);
  });

  it('shows on the cog, the Dev tab and in Dev', () => {
    const src = (f: string) => readFileSync(join(__dirname, '../src', f), 'utf8');
    expect(src('components/SidebarAccountRow.tsx')).toMatch(/newApk && <View style=\{styles\.newDot\}/);
    expect(src('screens/SettingsScreen.tsx')).toMatch(/newDot: t\.key === 'dev' && newApk/);
    expect(src('screens/SettingsScreen.tsx')).toMatch(/<NewApkLink shown=\{tab === 'dev'\} \/>/);
  });
});
