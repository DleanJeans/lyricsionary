import { create } from 'zustand';
import type { Song } from '../types';
import { MusicError, type MusicPlayback } from '../utils/musicSources';
import { isSameTrack } from '../utils/syncedLyrics';
import { songTime, videoTime } from '../utils/youtube';

/**
 * The YouTube video in Learn (components/YouTubeVideo). YouTube only allows its own player, in view, so
 * there is one while Learn shows a song with a video picked, and none otherwise. This keeps what it last
 * reported and passes on what to do.
 */

/** What the player (web page or WebView) does when told */
export interface YouTubeControls {
  /** Shows the video at a moment, playing it or waiting on its picture */
  load(videoId: string, startSeconds: number, play: boolean): void;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
}

export interface YouTubeStatus {
  playing: boolean;
  ended: boolean;
  seconds: number;
  /** 0 until the video starts */
  duration: number;
}

type VideoSong = Pick<Song, 'id' | 'songName' | 'artistName' | 'youtube'>;

let shown: { song: VideoSong; controls: YouTubeControls } | null = null;
let status: (YouTubeStatus & { readAt: number }) | null = null;
let repeat = false;

/** A song asked for before its video was on screen, e.g. opened from Songs with Autoplay; it starts once it is */
let waiting: { songName: string; artistName: string; positionMs: number; at: number } | null = null;
/** Longer than a song takes to open, shorter than it takes to forget having asked */
const WAIT_MS = 15_000;

const offsetOf = (song: VideoSong) => song.youtube?.offsetMs ?? 0;
const isFor = (song: VideoSong, songName: string, artistName: string) => isSameTrack(songName, artistName, song.songName, song.artistName ?? '');

/** The player is on screen and ready, showing this song's video; starts it when it was asked for */
export function showYouTubeSong(song: VideoSong, controls: YouTubeControls): void {
  if (!song.youtube) return;
  const sameVideo = shown?.controls === controls && shown.song.id === song.id && shown.song.youtube?.videoId === song.youtube.videoId;
  shown = { song, controls };
  // Only its timing changed: the video plays on
  if (sameVideo) return;
  status = null;
  repeat = false;
  const asked = waiting && Date.now() - waiting.at < WAIT_MS && isFor(song, waiting.songName, waiting.artistName) ? waiting : null;
  if (asked) waiting = null;
  controls.load(song.youtube.videoId, asked ? videoTime(asked.positionMs, asked.positionMs ? offsetOf(song) : 0) / 1000 : 0, !!asked);
}

/** The player left the screen */
export function hideYouTubeSong(controls: YouTubeControls): void {
  if (shown?.controls !== controls) return;
  shown = null;
  status = null;
}

export function reportYouTubeStatus(controls: YouTubeControls, next: YouTubeStatus): void {
  if (shown?.controls !== controls) return;
  status = { ...next, readAt: Date.now() };
  if (next.ended && repeat) {
    controls.seek(0);
    controls.play();
  }
}

export async function getYouTubePlayback(): Promise<MusicPlayback | null> {
  if (!shown || !status) return null;
  const { song } = shown;
  return {
    isPlaying: status.playing,
    progressMs: songTime(status.seconds * 1000, offsetOf(song)),
    durationMs: status.duration ? songTime(status.duration * 1000, offsetOf(song)) : 0,
    trackName: song.songName,
    artists: song.artistName ?? '',
    trackUri: '',
    repeat: repeat ? 'track' : 'off',
    contextType: null,
    readAt: status.readAt,
  };
}

function onScreen() {
  if (!shown) throw new MusicError('no-player', 'Open the song in Learn to play its video.');
  return shown;
}

export async function seekYouTube(positionMs: number): Promise<void> {
  const { song, controls } = onScreen();
  const seconds = videoTime(positionMs, offsetOf(song)) / 1000;
  controls.seek(seconds);
  // The player reports it a moment later; asked before that, the old place would be moved on from
  if (status) status = { ...status, seconds, ended: false, readAt: Date.now() };
}

export async function pauseYouTube(): Promise<void> {
  onScreen().controls.pause();
  if (status) status = { ...status, playing: false };
}

export async function resumeYouTube(): Promise<void> {
  onScreen().controls.play();
}

export async function setYouTubeRepeat(on: boolean): Promise<void> {
  repeat = on;
}

/** Plays the song's video, now or once Learn shows it. The song must have a video picked */
export async function playSongOnYouTube(songs: Song[], songName: string, artistName: string, positionMs = 0): Promise<void> {
  // The one in Learn first, for two songs with alike names; from the list, which knows a video picked just now
  const matches = songs.filter((s) => isFor(s, songName, artistName));
  const song = matches.find((s) => s.id === shown?.song.id) ?? matches.find((s) => s.youtube) ?? matches[0];
  if (!song?.youtube) throw new MusicError('not-found', `Pick a video for ${songName} first.`);
  if (shown && shown.song.id === song.id && shown.song.youtube?.videoId === song.youtube.videoId) {
    // From the top is the video's own start, not where its lyrics would begin
    if (positionMs > 0) await seekYouTube(positionMs);
    else {
      shown.controls.seek(0);
      if (status) status = { ...status, seconds: 0, readAt: Date.now() };
    }
    shown.controls.play();
    return;
  }
  waiting = { songName, artistName, positionMs, at: Date.now() };
}

/** The song whose video is being picked, over Learn */
export const useYouTubePicker = create<{ songId: string | null; open: (songId: string) => void; close: () => void }>((set) => ({
  songId: null,
  open: (songId) => set({ songId }),
  close: () => set({ songId: null }),
}));
