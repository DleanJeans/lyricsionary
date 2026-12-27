import { BARLESS_ROUTES } from '../src/utils/floatingTabBar';
// @ts-nocheck
import fs from 'fs';
import path from 'path';
import { settingsBackTarget } from '../src/utils/settingsNav';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// LYR-31: the sidebar (phone drawer and wide sidebar) shows the same on both; settings
// moved to a Settings screen opened from a cog beside the account, except the Songs settings (LYR-368)
describe('sidebar', () => {
  const drawer = read('src/navigation/DrawerContent.tsx');
  const tabBar = read('src/navigation/CustomTabBar.tsx');
  const wide = tabBar.slice(tabBar.indexOf('if (isWide)'), tabBar.indexOf('Narrow: bottom bar'));

  it.each([
    ['phone', drawer],
    ['wide', wide],
  ])('%s shows the shared progress, the account with the cog, and Updates and Restart', (_, src) => {
    expect(src).toMatch(/<ProgressPanel\s/);
    expect(src).toMatch(/<SidebarAccountRow\s+onOpenSettings=\{(openSettings|\(tab\) => \{\s+openSettings\(tab\);)/);
    expect(src).toMatch(/<VersionInfo[^>]*\/>/);
  });

  it.each([
    ['phone', drawer],
    ['wide', wide],
  ])('%s leaves settings to the Settings screen', (_, src) => {
    for (const part of ['SpotifyConnect', 'DataTransfer', 'AccountCard', 'PerfLogPanel', 'BrowserExtension']) {
      expect(src).not.toContain(`<${part}`);
    }
  });

  it('progress has the streaks, stats, time and word of the day', () => {
    const panel = read('src/components/ProgressPanel.tsx');
    for (const part of ['SidebarStreaks', 'ProgressStats', 'UsageTime', 'WordOfTheDay']) expect(panel).toContain(`<${part}`);
  });

  it('progress has no notification switches; they are in Settings', () => {
    expect(read('src/components/ProgressStats.tsx')).not.toMatch(/Switch|sendTestWordQuiz/);
  });

  it('the phone drawer closes once the cog has opened Settings', () => {
    expect(drawer).toMatch(/openSettings\(tab\);\s+props\.navigation\.closeDrawer\(\);/);
  });

  it('the selected screen is an even rounded fill, with no bar that tapers around its corners (LYR-328)', () => {
    const style = (name: string) => tabBar.match(new RegExp(`\\n  ${name}: \\{([^}]*)\\}`))![1];
    expect(style('sideItemActive')).toContain('backgroundColor: Tint.selected');
    for (const name of ['sideItem', 'sideItemActive']) expect(style(name)).not.toMatch(/border(Left|Right|Start|End)/);
  });

  it('the bottom bar hides on Settings, which has its own back', () => {
    expect(tabBar).toContain('BARLESS_ROUTES.includes(');
    expect(BARLESS_ROUTES).toContain('Settings');
  });
});

describe('Settings screen', () => {
  const settings = read('src/screens/SettingsScreen.tsx');

  it('has every setting the sidebar used to', () => {
    for (const part of ['AccountCard', 'NotificationSettings', 'DataTransfer', 'VersionInfo', 'PerfLogPanel', 'NativeLanguages', 'DriveBooksSettings', 'AnkiExport', 'AutoUpdateRow', 'PushTokenRow']) {
      expect(settings).toContain(`<${part}`);
    }
  });

  it('is a hidden tab', () => {
    expect(read('src/navigation/AppNavigator.tsx')).toMatch(/name="Settings" component=\{SettingsScreen\} options=\{\{ tabBarButton: \(\) => null \}\}/);
  });

  it('goes back to the tab it was opened from, else Learn', () => {
    const back = (from?: string) => settingsBackTarget(from, { name: 'Learn' }).name;
    expect(back('Words')).toBe('Words');
    expect(back('Editor')).toBe('Editor');
    expect(back('Books')).toBe('Books');
    expect(back('WordLookup')).toBe('Learn');
    expect(back('Settings')).toBe('Learn');
    expect(back(undefined)).toBe('Learn');
  });
});

describe('update buttons', () => {
  const src = read('src/components/VersionInfo.tsx');
  it('read Check updates on phone and web alike, each with an icon (LYR-253)', () => {
    expect(src).toContain('>Check updates<');
    expect(src).not.toContain('Check for updates<');
  });
  it('keep the download cloud for a ready update only (LYR-447)', () => {
    const [ready, idle] = src.split('if (updateReady) {')[1].split('\n  return (');
    expect(ready).toContain('name="cloud-download-outline"');
    expect(idle).not.toContain('cloud-download-outline');
    expect(idle).toContain('name="sync-outline"');
    expect(idle).toContain('name="power-outline"');
    expect(src).not.toContain('reload-outline');
  });
  it('restart reads Reload on web and Restart on phone', () => {
    expect(src).toMatch(/RESTART_LABEL = Platform\.OS === 'web' \? 'Reload' : 'Restart'/);
  });
  it('are docked below the scroll on the phone drawer, clear of the navigation bar (LYR-253)', () => {
    const drawer = read('src/navigation/DrawerContent.tsx');
    expect(drawer.indexOf('<VersionInfo />')).toBeGreaterThan(drawer.indexOf('</ScrollView>'));
    expect(drawer).toContain('paddingBottom: 12 + insets.bottom');
  });
});

describe("the phone's sidebar as the app starts (LYR-497, LYR-534)", () => {
  it('is drawn at once, with no spinner over it', () => {
    const drawer = read('src/navigation/DrawerContent.tsx');
    expect(drawer).toContain('<ProgressPanel');
    expect(drawer).not.toContain('TimedSpinner');
  });

  it.each(['SidebarStreaks', 'WordOfTheDay', 'QuickQuiz', 'ProgressPanel'])('%s counts nothing until the sidebar is opened', (part) => {
    expect(read(`src/components/${part}.tsx`)).toContain('const ready = useReadyToCount();');
  });

  it('waits while hidden', () => {
    expect(read('src/hooks/useReadyToCount.ts')).toContain('if (ready || hidden) return;');
  });
});
