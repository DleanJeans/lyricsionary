import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getPlayback, openAndPlayQuizSong, pauseMusic, resumeMusic } from '../services/music';
import { SPOTIFY_SONG_MODE_KEY, searchSpotifyForSong, startSpotifySignIn } from '../services/spotify';
import { useYouTubePicker } from '../services/youtubePlayer';
import { useStore } from '../store/useStore';
import { pillForState, pillReason, pillTapAction, skipQuizSong, useQuizSongStatus } from '../services/quizSongStatus';
import { isSameTrack } from '../utils/syncedLyrics';
import { useMusicAccent } from './MusicSourceIcon';
import Popover, { usePopover } from './Popover';
import SpotifyButton from './SpotifyButton';
import { Text } from './Text';
import { afterModalsClose } from '../utils/modalClose';

const DISCONNECTED_ORANGE = '#ff9f43';

/**
 * Song mode, at the right end of Learn's song header in Quiz mode: "Starting song…" while the quiz's song is being started, then a red "Can't play" pill if it
 * couldn't start. Tapping it says why and offers to open Spotify (or the music app) and play it, search
 * for it or pick its video; then it shows "Opening", and "Playing" for a moment once the song is on.
 */
export default function QuizSongPill({ songName, artistName }: { songName: string; artistName?: string }) {
  const status = useQuizSongStatus();
  const source = useStore((s) => s.musicSource);
  const accent = useMusicAccent();
  const popover = usePopover();
  const [paused, setPaused] = useState(false);
  const isPlayingState = status?.state === 'playing';
  useEffect(() => {
    if (!isPlayingState) {
      setPaused(false);
      return;
    }
    let alive = true;
    const check = () =>
      getPlayback().then(
        (p) => alive && setPaused(!!p && !p.isPlaying),
        () => {},
      );
    void check();
    const id = setInterval(check, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [isPlayingState]);
  if (!status || !isSameTrack(status.songName, status.artistName, songName, artistName ?? '')) return null;
  const { state } = status;

  const open = () => {
    if (state === 'playing') {
      const next = pillTapAction(paused) === 'pause';
      setPaused(next);
      (next ? pauseMusic() : resumeMusic()).catch(() => setPaused(!next));
      return;
    }
    if (state === 'starting' || state === 'opening') return;
    popover.open();
  };
  const { close } = popover;

  const look = pillForState(state, paused);
  const pill =
    look.tone === 'busy'
      ? { style: styles.pillOpening, color: Colors.warning, label: look.label }
      : look.tone === 'ok'
        ? { style: { backgroundColor: `${accent}24`, borderColor: `${accent}66` }, color: accent, label: look.label }
        : look.tone === 'disconnected' && state === 'playing'
          ? { style: styles.pillDisconnected, color: Colors.textSecondary, label: look.label }
        : look.tone === 'disconnected'
          ? { style: styles.pillDisconnected, color: DISCONNECTED_ORANGE, label: look.label }
          : { style: styles.pillOff, color: Colors.danger, label: look.label };
  const { title, why } = pillReason(source, status);

  // What the button does about it; without Premium there is nothing to do
  const pickVideo = () => {
    const song = useStore.getState().songs.find((x) => isSameTrack(x.songName, x.artistName ?? '', status.songName, status.artistName));
    if (song) useYouTubePicker.getState().open(song.id);
  };
  const fix =
    state === 'signed-out'
      ? source !== 'spotify'
        ? null
        : {
          icon: 'link' as const,
          label: 'Connect Spotify',
          run: () => {
            // The pill promises autoplay, so connecting turns song mode on
            void AsyncStorage.setItem(SPOTIFY_SONG_MODE_KEY, 'true').catch(() => {});
            void startSpotifySignIn().catch(() => {});
          },
        }
      : source === 'youtube'
        ? { icon: 'logo-youtube' as const, label: 'Pick a video', run: pickVideo }
        : state === 'no-device' || (state === 'not-found' && source === 'phone')
          ? { icon: 'play' as const, label: source === 'spotify' ? 'Open Spotify & play' : 'Open music app & play', run: () => void openAndPlayQuizSong() }
          : state === 'not-found'
            ? { icon: 'search' as const, label: 'Search on Spotify', run: () => void searchSpotifyForSong(status.songName, status.artistName).catch(() => {}) }
            : null;

  return (
    <>
      <TouchableOpacity
        ref={popover.ref}
        style={[styles.pill, pill.style]}
        onPress={open}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={state === 'starting' ? 'Starting the song' : state === 'opening' ? 'Opening the music app' : state === 'playing' ? (paused ? 'Paused, tap to play' : 'Playing, tap to pause') : title}
      >
        {look.busy ? (
          <ActivityIndicator size={12} color={pill.color} />
        ) : (
          <MaterialCommunityIcons name={state === 'playing' ? (paused ? 'pause' : 'music-note') : state === 'signed-out' ? 'link-variant' : 'music-note-off'} size={14} color={pill.color} />
        )}
        <Text style={[styles.pillText, { color: pill.color, fontSize: 12 }]}>{pill.label}</Text>
      </TouchableOpacity>
      <Popover anchor={popover.anchor} onClose={close}>
        <Text style={styles.popTitle}>
          {title}
        </Text>
        <Text style={styles.popText}>{why}</Text>
        {fix && (
          <View style={styles.row}>
            <SpotifyButton
              icon={fix.icon}
              label={fix.label}
              onPress={() => {
                close();
                afterModalsClose(fix.run);
              }}
            />
          </View>
        )}
        <TouchableOpacity
          style={styles.skip}
          onPress={() => {
            close();
            skipQuizSong();
          }}
          accessibilityRole="button"
        >
          <Text style={styles.skipText}>Quiz without the song</Text>
        </TouchableOpacity>
      </Popover>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillOff: { backgroundColor: 'rgba(255,107,107,0.14)', borderColor: 'rgba(255,107,107,0.4)' },
  pillOpening: { backgroundColor: 'rgba(253,203,110,0.12)', borderColor: 'rgba(253,203,110,0.4)' },
  pillDisconnected: { backgroundColor: 'rgba(255,159,67,0.14)', borderColor: 'rgba(255,159,67,0.4)' },
  pillText: { fontWeight: '800' },
  popTitle: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  popText: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: -4 },
  row: { flexDirection: 'row' },
  skip: { height: 36, marginTop: -6, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: Colors.textSecondary, fontSize: 13, fontWeight: '700' },
});
