import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { MusicError, phoneTrackNames, type MusicPlayback } from '../utils/musicSources';
import { isSameTrack } from '../utils/syncedLyrics';
import { hasNotificationPermission } from './mediaNotification';

/**
 * Phone's player (Android): whichever music app is playing on this phone, read and controlled through
 * Android's media sessions (modules/phone-player). It needs notification access, which Android asks of
 * every app that looks at another app's player.
 */

interface PhoneState {
  packageName: string;
  appName: string;
  title: string;
  artist: string;
  durationMs: number;
  positionMs: number;
  isPlaying: boolean;
}

interface PhonePlayerModule {
  getState(): Promise<PhoneState | null>;
  play(): Promise<boolean>;
  pause(): Promise<boolean>;
  seekTo(positionMs: number): Promise<boolean>;
  playFromSearch(title: string, artist: string): Promise<boolean>;
  openAndPlay(title: string, artist: string): Promise<boolean>;
}

// Null in an APK from before the module was added, which still gets this code over the air
const native = Platform.OS === 'android' ? requireOptionalNativeModule<PhonePlayerModule>('PhonePlayer') : null;

/** This build has the module */
export const phonePlayerBuiltIn = !!native;

export const isPhonePlayerAllowed = async (): Promise<boolean> => phonePlayerBuiltIn && hasNotificationPermission();

const NO_PLAYER = 'Start a song in a music app on this phone first.';
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function requireNative(): PhonePlayerModule {
  if (!native) throw new MusicError('not-allowed', 'Phone\'s player needs the newest version of the app.');
  return native;
}

export async function getPhonePlayback(): Promise<MusicPlayback | null> {
  const state = await requireNative().getState();
  if (!state) return null;
  return {
    ...phoneTrackNames(state.packageName, state.title, state.artist),
    isPlaying: state.isPlaying,
    progressMs: state.positionMs,
    durationMs: state.durationMs,
    trackUri: '',
    repeat: 'off',
    contextType: null,
    readAt: Date.now(),
    appName: state.appName,
  };
}

export async function seekPhone(positionMs: number): Promise<void> {
  if (await requireNative().seekTo(Math.max(0, Math.round(positionMs)))) return;
  const app = (await getPhonePlayback())?.appName;
  if (!app) throw new MusicError('no-player', NO_PLAYER);
  throw new MusicError('failed', `${app} doesn't let other apps move through the song.`);
}

export async function pausePhone(): Promise<void> {
  if (!(await requireNative().pause())) throw new MusicError('no-player', NO_PLAYER);
}

export async function resumePhone(): Promise<void> {
  if (!(await requireNative().play())) throw new MusicError('no-player', NO_PLAYER);
}

/** Waits for the music app to be playing the song; false when it doesn't get there */
async function waitForSong(songName: string, artistName: string, seconds: number): Promise<boolean> {
  for (let i = 0; i < seconds * 4; i++) {
    await sleep(250);
    const now = await getPhonePlayback();
    if (now?.isPlaying && isSameTrack(songName, artistName, now.trackName, now.artists)) return true;
  }
  return false;
}

/**
 * Plays a song from a position: asks the open music app to search for it, and with `mayOpen` (the user
 * pressed Play) opens a music app on it when that doesn't work.
 */
export async function playSongOnPhone(songName: string, artistName: string, positionMs = 0, mayOpen = false): Promise<void> {
  const phone = requireNative();
  const before = await getPhonePlayback();
  if (before && isSameTrack(songName, artistName, before.trackName, before.artists)) {
    await seekPhone(positionMs);
    if (!before.isPlaying) await resumePhone();
    return;
  }
  let started = (await phone.playFromSearch(songName, artistName)) && (await waitForSong(songName, artistName, 5));
  if (!started && mayOpen) {
    if (!(await phone.openAndPlay(songName, artistName))) throw new MusicError('no-player', 'No music app on this phone takes searches. Start the song there yourself.');
    started = await waitForSong(songName, artistName, 15);
    // Opened on its results or another version: what to press is on the user's screen
    if (!started) return;
  }
  if (!started) {
    if (!before) throw new MusicError('no-player', NO_PLAYER);
    throw new MusicError('not-found', `${before.appName || 'The music app'} didn't start ${songName}. Play it there yourself.`);
  }
  if (positionMs > 0) await seekPhone(positionMs);
}
