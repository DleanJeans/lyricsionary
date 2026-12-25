import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { MusicError, musicReady, type MusicPlayback, type MusicSourceId } from '../utils/musicSources';
import { isSameTrack } from '../utils/syncedLyrics';
import { currentMusicSource, savedMusicSource } from './musicSource';
import { getPhonePlayback, isPhonePlayerAllowed, pausePhone, phonePlayerBuiltIn, playSongOnPhone, resumePhone, seekPhone } from './phonePlayer';
import * as quizSongStatus from './quizSongStatus';
import * as spotify from './spotify';
import { getSyncedLyrics } from './syncedLyrics';
import { getYouTubePlayback, pauseYouTube, playSongOnYouTube, resumeYouTube, seekYouTube, setYouTubeRepeat } from './youtubePlayer';

/**
 * Playing songs, whatever plays them (LYR-164): screens and quizzes ask here, and it goes to the source picked
 * in the sidebar's Songs tab. What each source can do is in utils/musicSources.
 */

interface MusicPlayer {
  getPlayback(): Promise<MusicPlayback | null>;
  seek(positionMs: number): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  setRepeat(on: boolean): Promise<void>;
  /** Finds the song and plays it from a position. `mayOpen`: the user asked, so another app may come to the front */
  playSong(songName: string, artistName: string, positionMs: number, mayOpen: boolean): Promise<void>;
}

const PLAYERS: Record<MusicSourceId, MusicPlayer> = {
  spotify: {
    getPlayback: spotify.getSpotifyPlayback,
    seek: spotify.seekSpotify,
    pause: spotify.pauseSpotify,
    resume: spotify.resumeSpotify,
    setRepeat: (on) => spotify.setSpotifyRepeat(on ? 'track' : 'off'),
    playSong: spotify.playSongOnSpotify,
  },
  phone: {
    getPlayback: getPhonePlayback,
    seek: seekPhone,
    pause: pausePhone,
    resume: resumePhone,
    setRepeat: async () => {},
    playSong: playSongOnPhone,
  },
  youtube: {
    getPlayback: getYouTubePlayback,
    seek: seekYouTube,
    pause: pauseYouTube,
    resume: resumeYouTube,
    setRepeat: setYouTubeRepeat,
    playSong: (songName, artistName, positionMs) => playSongOnYouTube(useStore.getState().songs, songName, artistName, positionMs),
  },
};

const player = () => PLAYERS[currentMusicSource()];

export const getPlayback = () => player().getPlayback();
export const seekMusic = (positionMs: number) => player().seek(positionMs);
export const pauseMusic = () => player().pause();
export const resumeMusic = () => player().resume();
export const setMusicRepeat = (on: boolean) => player().setRepeat(on);
export const playSong = (songName: string, artistName: string, positionMs = 0, mayOpen = false) => player().playSong(songName, artistName, positionMs, mayOpen);

export const musicErrorMessage = (error: unknown): string =>
  error instanceof MusicError ? error.message : currentMusicSource() === 'spotify' ? spotify.spotifyErrorMessage(error) : 'Something went wrong with the music player.';

/** At launch: the source picked before, unless this build can't play with it */
export async function loadMusicSource(): Promise<void> {
  const saved = await savedMusicSource();
  useStore.getState().setMusicSource(saved === 'phone' && !phonePlayerBuiltIn ? 'spotify' : saved);
  await refreshPhonePlayerAccess();
}

/** Android's notification access can change any time in its settings: asked again whenever the app comes back */
export async function refreshPhonePlayerAccess(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const allowed = await isPhonePlayerAllowed();
  if (useStore.getState().phonePlayerAllowed !== allowed) useStore.getState().setPhonePlayerAllowed(allowed);
}

const onSpotify = () => currentMusicSource() === 'spotify';
const ready = () => musicReady(useStore.getState());

/** Starts a song opened from Songs when Autoplay (on by default) is on. A song already on is left alone. Never throws */
export async function autoPlaySong(songName: string, artistName: string): Promise<void> {
  if (onSpotify()) return spotify.autoPlaySpotifySong(songName, artistName);
  try {
    if (JSON.parse((await AsyncStorage.getItem(spotify.SPOTIFY_AUTOPLAY_KEY)) ?? 'true') === false || !ready()) return;
    const playback = await getPlayback();
    if (playback?.isPlaying && isSameTrack(songName, artistName, playback.trackName, playback.artists)) return;
    await playSong(songName, artistName);
  } catch {
    // No music app open, or no video picked: Learn has the ways to start it
  }
}

/** Numbers the quiz songs asked for, so an earlier one still starting doesn't speak for the latest */
let quizSongRun = 0;

/**
 * Song mode: plays a quiz's song (see playQuizSong in services/spotify). The other sources switch without
 * fading, as they don't let the volume be set.
 */
export async function playQuizSong(songName: string, artistName: string, keepPlaying = false, skipPast?: { song: Song; line: string }): Promise<void> {
  if (onSpotify()) return spotify.playQuizSong(songName, artistName, keepPlaying, skipPast);
  if (!songName) return;
  const run = ++quizSongRun;
  const say = (state: quizSongStatus.QuizSongStatus['state']) => {
    if (run === quizSongRun) quizSongStatus.setQuizSongStatus({ songName, artistName, state });
  };
  try {
    if (!(await spotify.songModeOn())) return;
    if (!ready()) return say('signed-out');
    const playback = await getPlayback().catch(() => null);
    if (keepPlaying && quizSongStatus.isQuizSongLoaded(playback, songName, artistName)) {
      if (!playback?.isPlaying) await resumeMusic().catch(() => {});
      return;
    }
    say('starting');
    const startMs = skipPast ? await spotify.startAfterLine(skipPast.song, skipPast.line, 0, spotify.LRC_WAIT_MS) : 0;
    if (run !== quizSongRun) return;
    await playSong(songName, artistName, startMs);
    say('playing');
  } catch (error) {
    if (run !== quizSongRun) return;
    const kind = error instanceof MusicError ? error.kind : null;
    if (kind === 'no-player') say('no-device');
    else if (kind === 'not-found') say('not-found');
    else quizSongStatus.setQuizSongStatus(null);
  }
}

/** Song mode: gets the next quiz's song ready while the current answer shows. Never throws */
export async function prepareQuizSong(songName: string, artistName: string, skipPast?: { song: Song; line: string }): Promise<void> {
  if (onSpotify()) return spotify.prepareQuizSong(songName, artistName, skipPast);
  try {
    if (songName && skipPast && ready() && (await spotify.songModeOn())) await getSyncedLyrics(skipPast.song);
  } catch {
    // playQuizSong starts it from the top
  }
}

/** Song mode: stops the song so it doesn't talk over a listening quiz's recording. Never throws */
export async function pauseQuizSong(): Promise<void> {
  if (onSpotify()) return spotify.pauseQuizSong();
  try {
    if (ready() && (await spotify.songModeOn()) && (await getPlayback())?.isPlaying) await pauseMusic();
  } catch {
    // Nothing to pause
  }
}

/** The pill's way to start a song that didn't: opens the music app on it. Never throws */
export async function openAndPlayQuizSong(): Promise<void> {
  if (onSpotify()) return void (await spotify.openSpotifyAndPlayQuizSong());
  const status = quizSongStatus.getQuizSongStatus();
  if (!status) return;
  const { songName, artistName } = status;
  const run = ++quizSongRun;
  quizSongStatus.setQuizSongStatus({ songName, artistName, state: 'opening' });
  const state = await playSong(songName, artistName, 0, true).then(
    () => 'playing' as const,
    () => 'no-device' as const,
  );
  if (run === quizSongRun) quizSongStatus.setQuizSongStatus({ songName, artistName, state });
}

// Only Spotify lets its volume be set
export const duckQuizSong = () => {
  if (onSpotify()) spotify.duckQuizSong();
};
export const unduckQuizSong = () => {
  if (onSpotify()) spotify.unduckQuizSong();
};
export const restoreQuizSongVolume = () => {
  if (onSpotify()) spotify.restoreQuizSongVolume();
};
