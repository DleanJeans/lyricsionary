import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { warnIfQuiet } from '../utils/volumeWarning';
import { Alert, Platform, ToastAndroid, TouchableOpacity } from 'react-native';
import { Colors } from '../constants/theme';
import { getPlayback, musicErrorMessage, pauseMusic, playSong, resumeMusic, seekMusic } from '../services/music';
import { getSyncedLyrics } from '../services/syncedLyrics';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { MUSIC_SOURCES } from '../utils/musicSources';
import { isSameTrack, lineEndTime, matchSyncedLines, parseLrc } from '../utils/syncedLyrics';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Plays just this line of the song, then pauses. `ready` is null while the song's synced
 * lyrics load, then whether the line has a time in them.
 */
export function useLinePlayback(song: Song | undefined, line: string) {
  const [lrc, setLrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const runRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    setLrc(null);
    setLoaded(false);
    if (song)
      void getSyncedLyrics(song).then((found) => {
        if (cancelled) return;
        setLrc(found);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [song?.id]);

  const times = useMemo(() => {
    if (!song || !lrc) return null;
    const lines = song.originalLyrics.split('\n').map((l) => l.trim());
    const matched = matchSyncedLines(lines, parseLrc(lrc));
    const target = line.trim();
    const index = lines.findIndex((l, i) => l === target && matched[i] !== null);
    return index < 0 ? null : { start: matched[index] as number, end: lineEndTime(matched, index) };
  }, [song, lrc, line]);

  useEffect(() => () => void runRef.current++, []);

  const play = async () => {
    if (!song || !times) return;
    void warnIfQuiet();
    const run = ++runRef.current;
    if (playing) {
      setPlaying(false);
      try {
        await pauseMusic();
      } catch {}
      return;
    }
    setPlaying(true);
    try {
      const now = await getPlayback().catch(() => null);
      if (now && isSameTrack(song.songName, song.artistName ?? '', now.trackName, now.artists)) {
        await seekMusic(times.start);
        if (!now.isPlaying) await resumeMusic();
      } else {
        await playSong(song.songName, song.artistName ?? '', times.start);
      }
      const end = times.end ?? times.start + 8000;
      const giveUp = Date.now() + end - times.start + 10000;
      let fixes = 0;
      await sleep(800);
      while (runRef.current === run && Date.now() < giveUp) {
        const current = await getPlayback().catch(() => null);
        if (!current || !isSameTrack(song.songName, song.artistName ?? '', current.trackName, current.artists) || !current.isPlaying) break;
        const progress = current.progressMs + (Date.now() - current.readAt);
        // The player sometimes starts the song from the top or ignores the seek: go to the line again
        if (progress < times.start - 1000 && fixes < 4) {
          fixes++;
          await seekMusic(times.start);
          await sleep(700);
          continue;
        }
        if (progress >= end - 150) {
          await pauseMusic();
          break;
        }
        await sleep(Math.min(500, Math.max(100, end - progress - 200)));
      }
    } catch (e) {
      // iPhones have no toasts
      if (Platform.OS === 'ios') Alert.alert(musicErrorMessage(e));
      else ToastAndroid?.show?.(musicErrorMessage(e), ToastAndroid.SHORT);
    }
    if (runRef.current === run) setPlaying(false);
  };
  // YouTube only plays in Learn, in view
  const byEar = useStore((s) => MUSIC_SOURCES[s.musicSource].listening);
  const ready = !song || !byEar ? false : lrc === null ? (loaded ? false : null) : !!times;
  return { ready, playing, play };
}

/** Plays just this line of the song, then pauses; shown only when the song has synced lyrics */
export default function PlayLineButton({ song, line, size = 15, style }: { song?: Song; line: string; size?: number; style?: object }) {
  const { ready, playing, play } = useLinePlayback(song, line);
  if (!ready) return null;
  return (
    <TouchableOpacity hitSlop={6} style={style} onPress={() => void play()} accessibilityRole="button" accessibilityLabel={playing ? 'Stop playing this line' : 'Play this line'}>
      <Ionicons name={playing ? 'pause' : 'play'} size={size} color={Colors.primaryLight} />
    </TouchableOpacity>
  );
}
