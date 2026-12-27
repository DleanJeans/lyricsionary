import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import * as SystemUI from 'expo-system-ui';
import { navigationRef } from '../navigation/navigationRef';
import { useStore } from '../store/useStore';
import { getHostedReview } from '../navigation/reviewHost';
import { flushWrites } from '../services/storageWrites';
import { flushPendingQuizSaves } from './pendingQuizSaves';
import { DARK_RELOAD } from './darkReload';

const KEY = '@lyricsionary_ota_resume';
const SCREENS = ['Editor', 'Web', 'Learn', 'Library', 'Songs', 'Words', 'Books', 'Snippets', 'Read'];
/** Screens that come back without a song: the reader opens what was read last */
export const NO_SONG_SCREENS = ['Library', 'Books', 'Snippets', 'Read'];

/**
 * The screen to come back to: the one shown, or, over it (Word Details, Settings, Review history), the tab it
 * was opened from, so a book's word doesn't come back as a song
 */
function openScreen(): { name: string; params?: object } | undefined {
  if (!navigationRef.isReady()) return undefined;
  const route = navigationRef.getCurrentRoute();
  if (route && SCREENS.includes(route.name)) return route;
  let state: any = navigationRef.getRootState();
  while (state) {
    for (let i = (state.history?.length ?? 0) - 1; i >= 0; i--) {
      const behind = state.routes.find((r: any) => r.key === state.history[i].key);
      if (behind && SCREENS.includes(behind.name)) return behind;
    }
    state = state.routes[state.index ?? 0]?.state;
  }
  return route;
}

/** Whether Learn is showing a song to read, not a review's quiz (its route says so, see learnAddressParams) */
function readingSong(): boolean {
  const route = openScreen();
  return route?.name === 'Learn' && !(route.params as { byReview?: boolean } | undefined)?.byReview && !!useStore.getState().currentSongId;
}

/** Before a restart: a song being read in Learn is remembered, so the app comes back to it (LYR-367) */
export async function rememberReadSong() {
  try {
    if (readingSong()) await AsyncStorage.setItem(KEY, JSON.stringify({ songId: useStore.getState().currentSongId, screen: 'Learn' }));
  } catch {}
}

/**
 * Reloads into a downloaded update, remembering the open song and screen so the app comes back to them.
 * resume false (the update found while the app starts): nothing is open yet, so the app starts as usual
 */
export async function reloadForUpdate({ resume = true }: { resume?: boolean } = {}) {
  try {
    const songId = useStore.getState().currentSongId;
    const name = openScreen()?.name;
    // A quiz running in Learn comes back as a quiz, not as the song that only held its screen; a song being read
    // while a review waits comes back as that song (LYR-367)
    if (!resume || (getHostedReview() && !readingSong())) await AsyncStorage.removeItem(KEY);
    else if (name && NO_SONG_SCREENS.includes(name)) await AsyncStorage.setItem(KEY, JSON.stringify({ songId: '', screen: name }));
    else if (songId) {
      const screen = name && SCREENS.includes(name) ? name : 'Learn';
      await AsyncStorage.setItem(KEY, JSON.stringify({ songId, screen }));
    }
    // An answer still waiting to be saved goes into its word first, so the quiz result that comes back after the reload is saved (LYR-165)
    await flushPendingQuizSaves();
    await flushWrites();
  } catch {}
  // The window behind the app shows while it restarts; keep it dark instead of a white flash
  try { await SystemUI.setBackgroundColorAsync('#0F0F1A'); } catch {}
  await Updates.reloadAsync(DARK_RELOAD);
}

/** After an update reload, takes the remembered song (once); null on a normal start */
export async function takeOtaResume(): Promise<{ songId: string; screen: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    await AsyncStorage.removeItem(KEY);
    const { songId, screen } = JSON.parse(raw);
    // A screen since removed (Books mode's 'BookLearn') comes back as Learn
    return typeof songId === 'string' ? { songId, screen: SCREENS.includes(screen) ? screen : 'Learn' } : null;
  } catch {
    return null;
  }
}

/** Opens the remembered song on its screen */
export function applyOtaResume(resume: { songId: string; screen: string }) {
  const { songs, setCurrentSongId } = useStore.getState();
  if (NO_SONG_SCREENS.includes(resume.screen)) {
    const nav = navigationRef as any;
    if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: resume.screen });
    else nav.navigate(resume.screen);
    return;
  }
  if (!songs.some((s) => s.id === resume.songId)) return;
  setCurrentSongId(resume.songId);
  const nav = navigationRef as any;
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: resume.screen });
  else nav.navigate(resume.screen);
}
