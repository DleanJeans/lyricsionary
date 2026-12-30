import { createNavigationContainerRef } from '@react-navigation/native';
import type { BookPlace, RootTabParamList } from '../types';
import { useSettingsTabAsk } from '../store/useSettingsTabAsk';
import type { SettingsTab } from '../utils/panelTabs';
import { setWordLookupScreen } from './embeddedLookup';

/** The app's navigation, for opening screens from outside one, e.g. the review shown when the app opens */
export const navigationRef = createNavigationContainerRef<any>();

/** Shows Look Up as a full screen. Only for openWordDetails (navigation/embeddedLookup.ts): call that instead, so
 * wide web opens it in the right panel (LYR-123) */
function showWordLookupScreen(params: NonNullable<RootTabParamList['WordLookup']>) {
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'WordLookup', params });
  else nav.navigate('WordLookup', params);
}
setWordLookupScreen(showWordLookupScreen, () => (navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined));

/** Opens a song in Learn at one of its lines, from anywhere */
export function openSongAtLine(songId: string, focus: { word?: string; line: string; occurrence?: number }) {
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'Learn', params: { songId, focus } });
  else nav.navigate('Learn', { songId, focus });
}

/** Opens a song in Learn as Songs does: in Song mode, a review left there ended */
export function openSong(songId: string) {
  openTab('Learn', { songId, focus: undefined, fillIn: false, openKey: Date.now() });
}

/** Opens a snippet at a saved word's sentence (LYR-488); Back comes back to this screen */
export function openSnippetAt(bookId: string, at: BookPlace) {
  const current = navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined;
  openTab('Read', { bookId, at, openKey: Date.now(), peek: true, from: current && { name: current.name, params: current.params } });
}

/** Opens a book in the reader, where it was left */
export function openBookInReader(bookId: string) {
  openTab('Read', { bookId, openKey: Date.now() });
}

function openTab(screen: string, params: object) {
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen, params });
  else nav.navigate(screen, params);
}

/** Opens Settings (from the sidebar's cog or avatar), remembering the screen to go back to; the phone's drawer closes
 * itself after. On `tab` when given, else on the tab used last */
export function openSettings(tab?: SettingsTab) {
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  const from = navigationRef.getCurrentRoute()?.name;
  const params = { from: from === 'Settings' ? undefined : from };
  if (tab) useSettingsTabAsk.setState({ ask: tab });
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'Settings', params });
  else nav.navigate('Settings', params);
}

/** Opens Review history (LYR-67), remembering the tab to go back to */
export function openReviewHistory() {
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  const from = navigationRef.getCurrentRoute()?.name;
  const params = { from: from === 'ReviewHistory' ? undefined : from, id: undefined };
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'ReviewHistory', params });
  else nav.navigate('ReviewHistory', params);
}

/** Opens the Changelog (LYR-644), remembering the screen to go back to */
export function openChangelog() {
  if (!navigationRef.isReady()) return;
  const from = navigationRef.getCurrentRoute()?.name;
  openTab('Changelog', { from: from === 'Changelog' ? undefined : from });
}

/** The name of the screen shown now, e.g. Words, to come back to later with returnToScreen */
export const currentScreenName = (): string | undefined =>
  navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;

/**
 * Goes back to a tab, if another is shown, and calls `then` once it's shown and settled. A review's
 * dialog lives in the tab that opened it, and one shown while that tab is hidden behind another never
 * appears yet still takes every touch.
 */
export function returnToScreen(name: string | undefined, then: () => void) {
  if (!name || !navigationRef.isReady() || currentScreenName() === name) {
    then();
    return;
  }
  const nav = navigationRef as any;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    unsubscribe?.();
    clearTimeout(fallback);
    // Give the tab a moment to come to the front before the dialog opens over it
    setTimeout(then, 250);
  };
  const unsubscribe: (() => void) | undefined = navigationRef.addListener('state', () => {
    if (currentScreenName() === name) finish();
  });
  const fallback = setTimeout(finish, 1500);
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: name });
  else nav.navigate(name);
}
