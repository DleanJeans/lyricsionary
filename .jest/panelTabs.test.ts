// @ts-nocheck
import fs from 'fs';
import path from 'path';
import { isSettingsTab, isSidebarTab, SETTINGS_TAB_KEY, SETTINGS_TABS, settingsTabsAsPills, SIDEBAR_TAB_KEY, SIDEBAR_TABS } from '../src/utils/panelTabs';
import { KEY_PREFIX, SYNCED_KEYS } from '../src/services/sync/records';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// LYR-306: the sidebar's progress and Settings in tabs instead of one long scroll each
describe('sidebar tabs', () => {
  const panel = read('src/components/ProgressPanel.tsx');
  const pane = (tab: string) => panel.slice(panel.indexOf(`shown={tab === '${tab}'}`)).split('</TabPane>')[0];

  it('are Today, Progress and Songs', () => {
    expect(SIDEBAR_TABS.map((t) => t.label)).toEqual(['Today', 'Progress', 'Songs']);
  });

  it('Today has the streaks and word of the day, Progress the stats and time', () => {
    expect(pane('today')).toMatch(/<SidebarStreaks \/>[\s\S]*<WordOfTheDay /);
    expect(pane('progress')).toMatch(/<ProgressStats onLeave=\{onLeave\} \/>[\s\S]*<UsageTime \/>/);
  });

  it('Songs has what plays songs, its switches and the browser extension (LYR-368, LYR-164)', () => {
    expect(pane('songs')).toContain('<SongsSettings />');
    const songs = read('src/components/SongsSettings.tsx');
    expect(songs).toMatch(/<MusicSourcePicker \/>[\s\S]*<MusicToggles \/>/);
    expect(read('src/components/MusicSourcePicker.tsx')).toContain("{id === 'spotify' && <SpotifyConnect />}");
    expect(songs).toContain('<BrowserExtension />');
  });

  it('Songs has an orange warning while the picked source cannot play (LYR-368)', () => {
    expect(panel).toContain("key === 'songs' && !connected && { warning: true");
    expect(read('src/components/TabSwitch.tsx')).toContain('{o.warning ? <Ionicons name="warning" size={12} color={Colors.orange} />');
  });

  it('stay above what scrolls, under the account on the phone', () => {
    expect(panel.indexOf('<SidebarTabs')).toBeLessThan(panel.indexOf('<ScrollView'));
    const drawer = read('src/navigation/DrawerContent.tsx');
    expect(drawer).not.toContain('<ScrollView');
    expect(drawer.indexOf('<SidebarAccountRow')).toBeLessThan(drawer.indexOf('<ProgressPanel'));
  });

  it('leave the collapsed web sidebar without progress', () => {
    expect(read('src/navigation/CustomTabBar.tsx')).toMatch(/\{collapsed \? \(\s*<View style=\{styles\.sideScroll\} \/>\s*\) : \(\s*<View style=\{styles\.progress\}>\s*<ProgressPanel/);
  });
});

describe('Settings tabs', () => {
  const settings = read('src/screens/SettingsScreen.tsx');
  const pane = (tab: string) => settings.slice(settings.indexOf(`<Pane shown={tab === '${tab}'}>`)).split('</Pane>')[0];

  it.each([
    ['general', ['AccountCard', 'AutoUpdateRow', 'VersionInfo']],
    ['learning', ['NativeLanguages', 'NotificationSettings']],
    ['books', ['DriveBooksSettings']],
    ['anki', ['AnkiExport']],
    ['data', ['DataTransfer']],
    ['dev', ['LoadTimerPanel', 'PerfLogPanel', 'PushTokenRow']],
  ])('%s has its settings', (tab, parts) => {
    for (const part of parts) expect(pane(tab)).toContain(`<${part}`);
  });

  it('each have a pane', () => {
    for (const { key } of SETTINGS_TABS) expect(settings).toContain(`<Pane shown={tab === '${key}'}>`);
  });

  it('show as pills where the five names fit beside their icons, else with the icon above', () => {
    expect(settingsTabsAsPills(328)).toBe(false);
    expect(settingsTabsAsPills(516)).toBe(false);
    expect(settingsTabsAsPills(1188)).toBe(true);
  });

  it('open on General from the name, and on the tab used last from the cog', () => {
    const row = read('src/components/SidebarAccountRow.tsx');
    expect(row).toContain("onPress={() => onOpenSettings('general')}");
    expect(row).toContain('style={[styles.cog, dense && styles.cogDense]} onPress={() => onOpenSettings()}');
    expect(settings).toMatch(/setTab\(ask\);\s+useSettingsTabAsk\.setState\(\{ ask: null \}\);/);
    expect(read('src/navigation/navigationRef.ts')).toContain('if (tab) useSettingsTabAsk.setState({ ask: tab });');
  });
});

describe('the tab used last', () => {
  it('drops a saved tab that no longer exists', () => {
    expect(isSidebarTab('progress')).toBe(true);
    expect(isSidebarTab('streaks')).toBe(false);
    expect(isSettingsTab('data')).toBe(true);
    // Saved before the Songs tab moved to the sidebar: Settings opens on General
    expect(isSettingsTab('songs')).toBe(false);
    expect(isSettingsTab(null)).toBe(false);
  });

  it("is this device's own, not synced", () => {
    const synced = SYNCED_KEYS.map((k) => KEY_PREFIX + k);
    expect(synced).not.toContain(SIDEBAR_TAB_KEY);
    expect(synced).not.toContain(SETTINGS_TAB_KEY);
  });
});
