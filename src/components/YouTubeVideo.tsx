import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import { NavigationContext } from '@react-navigation/native';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { hideYouTubeSong, pauseYouTube, reportYouTubeStatus, showYouTubeSong, useYouTubePicker, type YouTubeControls } from '../services/youtubePlayer';
import { usePersistedState } from '../hooks/usePersistedState';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { MAX_TIMING_MS, TIMING_STEP_MS, timingLabel, videoHeight, youTubeErrorText } from '../utils/youtube';
import MusicSourceIcon, { musicButton, musicButtonLit } from './MusicSourceIcon';
import { Text } from './Text';
import YouTubeFrame from './YouTubeFrame';

/** The songs whose note under the video was closed */
const NOTE_CLOSED_KEY = '@lyricsionary_video_note_closed';
const isSongIds = (value: unknown): value is string[] => Array.isArray(value) && value.every((id) => typeof id === 'string');

/**
 * The song's YouTube video, above the lyrics on phones and on top of the right panel on wide screens. It
 * pauses when Learn or the app leaves the screen, as YouTube doesn't allow playing out of sight.
 */
export default function YouTubeVideo({
  song,
  note,
  onListenTest,
}: {
  song: Song;
  /** Said under it, e.g. that there are no synced lyrics */
  note?: string;
  /** Opens the trial of syncing the song by listening to its video (LYR-663) */
  onListenTest?: () => void;
}) {
  const navigation = useContext(NavigationContext);
  const [controls, setControls] = useState<YouTubeControls | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Measured: with an aspect ratio and a minimum height, a narrow box made the video wider than itself (LYR-670)
  const [width, setWidth] = useState(0);
  const [noteClosed, setNoteClosed] = usePersistedState<string[]>(NOTE_CLOSED_KEY, [], isSongIds);
  const controlsRef = useRef<YouTubeControls | null>(null);
  controlsRef.current = controls;
  const videoId = song.youtube?.videoId;

  useEffect(() => setError(null), [song.id, videoId]);
  useEffect(() => {
    if (controls && videoId) showYouTubeSong(song, controls);
    // The names, for a song renamed; the timing is read from the song each time
  }, [controls, song.id, videoId, song.youtube?.offsetMs, song.songName, song.artistName]);
  useEffect(
    () => () => {
      if (controlsRef.current) hideYouTubeSong(controlsRef.current);
    },
    []
  );
  useEffect(() => {
    const pause = () => void pauseYouTube().catch(() => {});
    const offBlur = navigation?.addListener('blur', pause);
    // A browser tab behind another one plays on, like YouTube's own page
    const app = Platform.OS === 'web' ? null : AppState.addEventListener('change', (state) => state === 'background' && pause());
    return () => {
      offBlur?.();
      app?.remove();
    };
  }, [navigation]);

  return (
    <View>
      <View style={[styles.frame, { height: videoHeight(width) }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <YouTubeFrame
          onReady={setControls}
          onStatus={(status) => controlsRef.current && reportYouTubeStatus(controlsRef.current, status)}
          onError={(code) => setError(youTubeErrorText(code))}
          onUnavailable={() => setError("YouTube didn't load. Check the connection, then open the song again.")}
        />
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : note && !noteClosed.includes(song.id) ? (
        <View style={styles.noteRow}>
          <Text style={styles.note}>{note}</Text>
          <TouchableOpacity onPress={() => setNoteClosed([...noteClosed, song.id])} hitSlop={12} accessibilityRole="button" accessibilityLabel="Dismiss">
            <Ionicons name="close" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      ) : null}
      {onListenTest && (
        <TouchableOpacity style={styles.listen} onPress={onListenTest} accessibilityRole="button" accessibilityLabel="Sync by listening (test)">
          <Ionicons name="mic-outline" size={16} color={Colors.primaryLight} />
          <Text style={styles.pickText}>Sync by listening (test)</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/** The round YouTube button, lit once the song has a video: opens the Pick a video dialog */
export function PickVideoButton({ song }: { song: Song }) {
  const open = useYouTubePicker((s) => s.open);
  const label = song.youtube ? 'Change video' : 'Pick a video';
  return (
    <TouchableOpacity {...shortcut('M')} style={[musicButton, !!song.youtube && musicButtonLit(Colors.danger)]} onPress={() => open(song.id)} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <MusicSourceIcon source="youtube" size={20} />
    </TouchableOpacity>
  );
}

/** Shifts the lyrics for a video that starts the song later or sooner than the recording they were timed to */
export function LyricsTiming({ song }: { song: Song }) {
  const updateSong = useStore((s) => s.updateSong);
  const video = song.youtube;
  if (!video) return null;
  const offset = video.offsetMs ?? 0;
  const shift = (step: number) => {
    const next = Math.max(-MAX_TIMING_MS, Math.min(MAX_TIMING_MS, offset + step));
    void updateSong(song.id, { youtube: { ...video, offsetMs: next || undefined } });
  };
  return (
    <View style={styles.timing}>
      <Text style={styles.timingLabel}>Lyrics timing</Text>
      <TouchableOpacity style={styles.step} onPress={() => shift(-TIMING_STEP_MS)} accessibilityRole="button" accessibilityLabel="Lyrics earlier">
        <Ionicons name="remove" size={18} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.timingValue}>{timingLabel(offset)}</Text>
      <TouchableOpacity style={styles.step} onPress={() => shift(TIMING_STEP_MS)} accessibilityRole="button" accessibilityLabel="Lyrics later">
        <Ionicons name="add" size={18} color={Colors.text} />
      </TouchableOpacity>
    </View>
  );
}

/** Wide screens: the video with its name and timing, on top of the right panel */
export function YouTubePanel({ song, timed, note, onListenTest }: { song: Song; /** The song has synced lyrics to shift */ timed: boolean; note?: string; onListenTest?: () => void }) {
  return (
    <View style={styles.panel}>
      <YouTubeVideo song={song} note={note} onListenTest={onListenTest} />
      <View style={styles.panelRow}>
        <Text style={styles.title}>{song.youtube?.title ?? song.songName}</Text>
        <PickVideoButton song={song} />
      </View>
      {timed ? (
        <View style={styles.panelRow}>
          <LyricsTiming song={song} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', backgroundColor: '#000' },
  error: { fontSize: 13, lineHeight: 18, color: Colors.danger, paddingHorizontal: 16, paddingTop: 8 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingTop: 8, marginBottom: 12 },
  note: { flex: 1, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  listen: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 7, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.primaryLight },
  pickText: { fontSize: 13, fontWeight: '700', color: Colors.primaryLight },
  timing: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  timingLabel: { flex: 1, minWidth: 90, fontSize: 13, color: Colors.text },
  timingValue: { minWidth: 96, textAlign: 'center', fontSize: 13, fontWeight: '700', color: Colors.text },
  step: { width: 44, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceLight },
  panel: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  panelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  title: { flex: 1, fontSize: 14, color: Colors.text },
});
