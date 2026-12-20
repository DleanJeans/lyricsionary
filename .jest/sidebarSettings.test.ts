// @ts-nocheck
import fs from 'fs';
import path from 'path';
import { settingsBackTarget } from '../src/utils/settingsNav';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// LYR-31: the sidebar (phone drawer and wide sidebar) shows progress only, the same on both; settings
// moved to a Settings screen opened from a cog beside the account
describe('sidebar', () => {
  const drawer = read('src/navigation/DrawerContent.tsx');
  const tabBar = read('src/navigation/CustomTabBar.tsx');
  const wide = tabBar.slice(tabBar.indexOf('if (isWide)'), tabBar.indexOf('Narrow: bottom bar'));

  it.each([
    ['phone', drawer],
    ['wide', wide],
  ])('%s shows the shared progress, the account with the cog, and Updates and Restart', (_, src) => {
    expect(src).toMatch(/<ProgressPanel\s/);
    expect(src).toMatch(/<SidebarAccountRow\s+onOpenSettings=\{(openSettings|\(\) => \{\s+openSettings\(\);)/);
    expect(src).toMatch(/<VersionInfo \/>/);
  });

  it.each([
    ['phone', drawer],
    ['wide', wide],
  ])('%s leaves settings to the Settings screen', (_, src) => {
    for (const part of ['SpotifyConnect', 'DataTransfer', 'AccountCard', 'LevelButtonSkills', 'PerfLogPanel', 'BrowserExtension']) {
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
    expect(drawer).toMatch(/openSettings\(\);\s+props\.navigation\.closeDrawer\(\);/);
  });

  it('the bottom bar hides on Settings, which has its own back', () => {
    expect(tabBar).toMatch(/\['WordLookup', 'Settings', 'ReviewHistory'\]\.includes/);
  });
});

describe('Settings screen', () => {
  const settings = read('src/screens/SettingsScreen.tsx');

  it('has every setting the sidebar used to', () => {
    for (const part of ['AccountCard', 'LevelButtonSkills', 'NotificationSettings', 'SpotifyConnect', 'BrowserExtension', 'DataTransfer', 'VersionInfo', 'PerfLogPanel']) {
      expect(settings).toContain(`<${part}`);
    }
  });

  it('is a hidden tab', () => {
    expect(read('src/navigation/AppNavigator.tsx')).toMatch(/name="Settings" component=\{SettingsScreen\} options=\{\{ tabBarButton: \(\) => null \}\}/);
  });

  it('goes back to the tab it was opened from, else Learn', () => {
    expect(settingsBackTarget('Words')).toBe('Words');
    expect(settingsBackTarget('Editor')).toBe('Editor');
    expect(settingsBackTarget('WordLookup')).toBe('Learn');
    expect(settingsBackTarget('Settings')).toBe('Learn');
    expect(settingsBackTarget(undefined)).toBe('Learn');
  });
});

describe('update buttons', () => {
  const src = read('src/components/VersionInfo.tsx');
  it('read Check for updates on phone and web alike (LYR-173)', () => {
    expect(src).toContain('>Check for updates<');
    expect(src).not.toContain('>Updates<');
  });
  it('restart reads Reload on web', () => {
    expect(src).toMatch(/RESTART_LABEL = Platform\.OS === 'web' \? 'Reload' : 'Restart app'/);
  });
});
