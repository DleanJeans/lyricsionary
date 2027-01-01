import { NavigationContext } from '@react-navigation/native';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getPlayback, musicErrorMessage, pauseMusic, playSong as playSongFrom, resumeMusic, seekMusic, setMusicRepeat } from '../services/music';
import {
  findSpotifyTrackUri,
  isFoundTrack,
  openSpotifyTrack,
  playQueuedTrackNow,
  playSpotifyTrack,
  queueSpotifyTrack,
  SpotifyError,
} from '../services/spotify';
import { getSyncedLyrics, onSyncedLyricsSaved } from '../services/syncedLyrics';
import { useYouTubePicker } from '../services/youtubePlayer';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { MUSIC_SOURCES, type MusicPlayback, type MusicSourceInfo } from '../utils/musicSources';
import { DEFAULT_SINGING_START, songFraction } from '../utils/timeScroll';
import { isSameTrack, lineAtTime, lineEndTime, lineProgressAt, matchSyncedLines, parseLrc, playbackProgressAt, samePlayback, stepLine } from '../utils/syncedLyrics';

const POLL_MS = 1500;
/** Players on this device answer at once, so they're asked more often */
const LOCAL_POLL_MS = 500;
const TICK_MS = 250;

export interface SpotifyLyricsSync {
  /** What plays the songs, and what it can do */
  source: MusicSourceInfo;
  /** The app playing on the phone, with Phone's player */
  appName?: string;
  /** The track playing now, whichever song is open; null while nothing plays */
  track: { trackName: string; artists: string } | null;
  /** This song is on, playing or paused */
  isThisSong: boolean;
  isPlaying: boolean;
  /** 'loading' until the synced lyrics are looked up, 'none' when LRCLIB has none */
  timings: 'loading' | 'none' | 'ready';
  /** When each line starts, null for lines without a time */
  times: (number | null)[];
  currentLine: number | null;
  /** How far through the current line the song was at the last draw, 0 to 1 */
  lineProgress: number;
  /**
   * How far through the current line the song is at a moment, 0 to 1. The progress bar asks for it itself
   * several times a second, so the whole of Learn draws again only when the playing line changes.
   */
  lineProgressAt: (at: number) => number;
  /**
   * How far through the song the player is at a moment, 0 to 1, for lyrics with no synced timings to
   * scroll by (LYR-662). Only there while this song plays and has none.
   */
  songFractionAt?: (at: number) => number | null;
  /** Where the singing starts, in seconds, which that scroll counts from */
  singingStart: number;
  setSingingStart: (seconds: number) => void;
  /** Where the player is in this song at a moment, in ms; null when it isn't on it */
  positionAt: (at: number) => number | null;
  error: string | null;
  clearError: () => void;
  seekToLine: (lineIndex: number) => Promise<void>;
  replayLine: () => Promise<void>;
  stepLine: (step: 1 | -1) => Promise<void>;
  togglePlay: () => Promise<void>;
  /** The line playing over and over, if any */
  loopLine: number | null;
  /** How many times the looped line has started again */
  loopCount: number;
  /** Loops a line until called again, or stops looping */
  toggleLoop: (lineIndex: number | null) => void;
  /** Plays one line and pauses at its end, e.g. for dictation */
  playLine: (lineIndex: number) => Promise<void>;
  /** Plays the song from the start, opening the Spotify or music app first when it isn't running */
  playSong: () => Promise<void>;
  /** playSong is finding the song or waiting for Spotify to open */
  startingSong: boolean;
  /** Adds the song to the end of Spotify's queue */
  queueSong: () => Promise<void>;
  /** The song is in the queue, so queueSong plays it right away instead */
  queued: boolean;
  /** Spotify repeats this song */
  repeating: boolean;
  toggleRepeat: () => Promise<void>;
}

/** Follows what plays songs (Spotify, or the source picked in the sidebar) while it plays the song open in Learn, and seeks it by lyric line */
export function useSpotifyLyricsSync(song: Song | undefined, lines: string[], enabled: boolean, follow = false): SpotifyLyricsSync {
  // Whether Learn shows, told by focus events into a ref: the focus hook drew the whole of Learn again on
  // leaving it, right as the next screen opened
  const navigation = useContext(NavigationContext);
  const focusedRef = useRef(navigation?.isFocused() ?? true);
  const [playback, setPlayback] = useState<MusicPlayback | null>(null);
  const [lrc, setLrc] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  // Following the player asks what plays even before a song is open
  const active = enabled && (!!song || follow);
  const source = MUSIC_SOURCES[useStore((s) => s.musicSource)];

  const isThisSong =
    !!song &&
    !!playback &&
    (isSameTrack(song.songName, song.artistName ?? '', playback.trackName, playback.artists) || isFoundTrack(song.songName, song.artistName ?? '', playback.trackUri));

  const refresh = useCallback(async () => {
    try {
      const next = await getPlayback();
      // A poll that tells nothing new keeps the last one, so Learn doesn't draw again every poll
      setPlayback((prev) => (samePlayback(prev, next) ? prev : next));
      setError(null);
    } catch (e) {
      setError(musicErrorMessage(e));
      if (e instanceof SpotifyError && e.kind === 'signed-out') setPlayback(null);
    }
  }, []);

  // Another source plays something else
  useEffect(() => setPlayback(null), [source]);

  // What's playing, every couple of seconds while Learn is open and shown
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      void refresh();
      timer = setInterval(() => void refresh(), source.id === 'spotify' ? POLL_MS : LOCAL_POLL_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    focusedRef.current = navigation?.isFocused() ?? true;
    if (focusedRef.current) start();
    const offFocus = navigation?.addListener('focus', () => {
      focusedRef.current = true;
      start();
    });
    const offBlur = navigation?.addListener('blur', () => {
      focusedRef.current = false;
      stop();
    });
    return () => {
      stop();
      offFocus?.();
      offBlur?.();
    };
  }, [active, refresh, navigation, source]);

  // The song's synced lyrics, looked up once Spotify's track gives its length, or right away
  const durationMs = (isThisSong && playback?.durationMs) || undefined;
  const lookedUpRef = useRef<string | null>(null);
  // Timings saved from the listening test are read again
  const [savedTimings, setSavedTimings] = useState(0);
  useEffect(
    () =>
      onSyncedLyricsSaved(() => {
        lookedUpRef.current = null;
        setSavedTimings((n) => n + 1);
      }),
    [],
  );
  useEffect(() => {
    if (!active || !song || lookedUpRef.current === song.id) return;
    lookedUpRef.current = song.id;
    setLrc(undefined);
    let cancelled = false;
    void getSyncedLyrics(song, durationMs).then((found) => {
      if (!cancelled) setLrc(found);
    });
    return () => {
      cancelled = true;
      lookedUpRef.current = null;
    };
    // durationMs only helps the first lookup
  }, [active, song?.id, savedTimings]);

  const times = useMemo(() => (lrc ? matchSyncedLines(lines, parseLrc(lrc)) : []), [lrc, lines]);

  const progress = playback ? playbackProgressAt(playback, now) : 0;
  const currentLine = isThisSong && times.length ? lineAtTime(times, progress) : null;
  const lineProgress = lineProgressAt(times, currentLine, progress, durationMs);
  const lineProgressAtNow = (at: number) =>
    playback && currentLine !== null ? lineProgressAt(times, currentLine, playbackProgressAt(playback, at), durationMs) : 0;

  // No synced lyrics: the lyrics can still scroll by the song's own time and length
  const timings = lrc === undefined ? 'loading' : lrc && times.some((t) => t !== null) ? 'ready' : 'none';
  const singingStart = song?.singingStart ?? DEFAULT_SINGING_START;
  const songFractionAt =
    timings === 'none' && isThisSong && playback?.isPlaying && playback.durationMs > 0
      ? (at: number) => (focusedRef.current ? songFraction(playbackProgressAt(playback, at), playback.durationMs, singingStart) : null)
      : undefined;

  // Looping a line: back to its start whenever it ends, so it can be sung along to
  const [loopLine, setLoopLine] = useState<number | null>(null);
  const [loopCount, setLoopCount] = useState(0);
  const loopSeekRef = useRef(0);
  // A line played on its own, paused when it ends
  const [stopAfterLine, setStopAfterLine] = useState<number | null>(null);
  useEffect(() => {
    setLoopLine(null);
    setStopAfterLine(null);
  }, [song?.id]);
  useEffect(() => {
    if (stopAfterLine === null || !isThisSong || !playback?.isPlaying) return;
    const end = lineEndTime(times, stopAfterLine, durationMs);
    if (end === null || progress < end - 150) return;
    setStopAfterLine(null);
    void run(() => pauseMusic());
  });
  useEffect(() => {
    if (loopLine === null || !isThisSong || !playback?.isPlaying) return;
    const start = times[loopLine];
    const end = lineEndTime(times, loopLine, durationMs);
    if (start == null || end === null) return;
    const outside = progress >= end - 150 || progress < start - 1000;
    // The player reports the seek a moment later, so one seek at a time
    if (!outside || Date.now() - loopSeekRef.current < 1500) return;
    loopSeekRef.current = Date.now();
    setLoopCount((count) => count + 1);
    void seekToLine(loopLine);
  });

  // Moves the playing line along between polls. It draws Learn again only when the line changes (or a line
  // loops or stops at its end, which go by the progress); the progress bar moves itself (lineProgressAt).
  // It ticked 4 times a second before, for any track, drawing the whole of Learn each time.
  const tickRef = useRef({ currentLine, watching: false });
  tickRef.current = { currentLine, watching: loopLine !== null || stopAfterLine !== null };
  const ticking = active && isThisSong && times.length > 0 && !!playback?.isPlaying;
  useEffect(() => {
    if (!ticking || !playback) return;
    const timer = setInterval(() => {
      if (!focusedRef.current) return;
      const at = Date.now();
      const { currentLine: shown, watching } = tickRef.current;
      if (watching || lineAtTime(times, playbackProgressAt(playback, at)) !== shown) setNow(at);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [ticking, playback, times]);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      setError(null);
    } catch (e) {
      setError(musicErrorMessage(e));
    }
    // It takes a moment to report the change
    setTimeout(() => void refresh(), 300);
  };

  const [startingSong, setStartingSong] = useState(false);
  const playSong = async () => {
    if (!song || startingSong) return;
    if (source.id === 'youtube' && !song.youtube) return useYouTubePicker.getState().open(song.id);
    if (source.id !== 'spotify') {
      setStartingSong(true);
      await run(() => playSongFrom(song.songName, song.artistName ?? '', 0, true));
      setStartingSong(false);
      return;
    }
    setStartingSong(true);
    let uri: string | null = null;
    try {
      uri = await findSpotifyTrackUri(song.songName, song.artistName ?? '');
      await playSpotifyTrack(uri);
      setError(null);
    } catch (e) {
      if (uri && e instanceof SpotifyError && e.kind === 'no-device') {
        // Spotify isn't open here: open it on the track, then play once the device shows up
        await openSpotifyTrack(uri);
        try {
          for (let i = 0; i < 15; i++) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
            try {
              await playSpotifyTrack(uri);
            } catch (retry) {
              // A computer left open doesn't count: keep waiting for this phone
              if (retry instanceof SpotifyError && retry.kind === 'no-device' && i < 14) continue;
              throw retry;
            }
            setError(null);
            break;
          }
        } catch (retry) {
          setError(musicErrorMessage(retry));
        }
      } else if (uri && e instanceof SpotifyError && e.kind === 'premium') {
        // Without Premium the app can't start it, but the Spotify app can
        await openSpotifyTrack(uri);
      } else {
        setError(musicErrorMessage(e));
      }
    } finally {
      setStartingSong(false);
    }
    setTimeout(() => void refresh(), 300);
  };

  // The track queued from this song, so a second press plays it now
  const [queuedUri, setQueuedUri] = useState<string | null>(null);
  useEffect(() => setQueuedUri(null), [song?.id]);
  useEffect(() => {
    if (isThisSong) setQueuedUri(null);
  }, [isThisSong]);
  const queueSong = async () => {
    if (!song) return;
    try {
      if (queuedUri) {
        await playQueuedTrackNow(queuedUri);
        setQueuedUri(null);
      } else {
        const uri = await findSpotifyTrackUri(song.songName, song.artistName ?? '');
        await queueSpotifyTrack(uri);
        setQueuedUri(uri);
      }
      setError(null);
    } catch (e) {
      setError(musicErrorMessage(e));
    }
    setTimeout(() => void refresh(), 500);
  };

  const seekToLine = async (lineIndex: number) => {
    const time = times[lineIndex];
    if (time === null || time === undefined || !song) return;
    await run(async () => {
      if (isThisSong) {
        await seekMusic(time);
        if (!playback?.isPlaying) await resumeMusic();
      } else {
        await playSongFrom(song.songName, song.artistName ?? '', time, true);
      }
      // Shows the line right away instead of after the next poll
      setPlayback((prev) => (prev ? { ...prev, progressMs: time, readAt: Date.now(), isPlaying: true } : prev));
    });
  };

  return {
    source,
    appName: playback?.appName,
    track: playback?.isPlaying && playback.trackName ? { trackName: playback.trackName, artists: playback.artists } : null,
    isThisSong,
    isPlaying: isThisSong && !!playback?.isPlaying,
    timings,
    songFractionAt,
    singingStart,
    setSingingStart: (seconds) => {
      if (song) void useStore.getState().updateSong(song.id, { singingStart: Math.max(0, Math.round(seconds)) });
    },
    positionAt: (at) => (isThisSong && playback ? playbackProgressAt(playback, at) : null),
    times,
    currentLine,
    lineProgress,
    lineProgressAt: lineProgressAtNow,
    error,
    clearError: () => setError(null),
    seekToLine,
    replayLine: async () => {
      if (currentLine !== null) await seekToLine(currentLine);
    },
    stepLine: async (step) => {
      const from = currentLine ?? (step === 1 ? -1 : times.length);
      const target = stepLine(times, from, step);
      if (target !== null) await seekToLine(target);
    },
    togglePlay: () => run(() => (playback?.isPlaying ? pauseMusic() : resumeMusic())),
    loopLine,
    loopCount,
    toggleLoop: (lineIndex) => {
      if (loopLine !== null || lineIndex === null || times[lineIndex] == null) {
        setLoopLine(null);
        return;
      }
      setLoopLine(lineIndex);
      setStopAfterLine(null);
      setLoopCount(0);
      loopSeekRef.current = Date.now();
      void seekToLine(lineIndex);
    },
    playLine: async (lineIndex) => {
      setLoopLine(null);
      // Set once the seek shows, so the old position doesn't count as the line having ended
      await seekToLine(lineIndex);
      setStopAfterLine(lineIndex);
    },
    playSong,
    startingSong,
    queueSong,
    queued: !!queuedUri,
    repeating: isThisSong && playback?.repeat === 'track',
    toggleRepeat: async () => {
      const next = playback?.repeat === 'track' ? 'off' : 'track';
      await run(() => setMusicRepeat(next === 'track'));
      // Shows it right away instead of after the next poll
      setPlayback((prev) => (prev ? { ...prev, repeat: next } : prev));
    },
  };
}
