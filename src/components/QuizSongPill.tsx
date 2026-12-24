import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SPOTIFY_SONG_MODE_KEY, getSpotifyPlayback, pauseSpotify, resumeSpotify, openSpotifyAndPlayQuizSong, searchSpotifyForSong, startSpotifySignIn } from '../services/spotify';
import { pillForState, pillTapAction, skipQuizSong, useQuizSongStatus } from '../services/quizSongStatus';
import { isSameTrack } from '../utils/syncedLyrics';
import Popover, { usePopover } from './Popover';
import SpotifyButton from './SpotifyButton';
import { Text } from './Text';

const DISCONNECTED_ORANGE = '#ff9f43';

/**
 * Song mode, at the right end of Learn's song header in Quiz mode: "Starting song…" while the quiz's song is being started, then a red "Can't play" pill if it
 * couldn't start on Spotify. Tapping it says why and offers to open Spotify and play it (or search
 * for it); then it shows "Opening", and "Playing" for a moment once the song is on.
 */
export default function QuizSongPill({ songName, artistName }: { songName: string; artistName?: string }) {
  const status = useQuizSongStatus();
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
      getSpotifyPlayback().then(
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
      (next ? pauseSpotify() : resumeSpotify()).catch(() => setPaused(!next));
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
        ? { style: styles.pillPlaying, color: Colors.spotify, label: look.label }
        : look.tone === 'disconnected' && state === 'playing'
          ? { style: styles.pillDisconnected, color: Colors.textSecondary, label: look.label }
        : look.tone === 'disconnected'
          ? { style: styles.pillDisconnected, color: DISCONNECTED_ORANGE, label: look.label }
          : { style: styles.pillOff, color: Colors.danger, label: look.label };
  const why =
    state === 'signed-out'
      ? 'Connect it and Lyricsionary plays each quiz\'s song for you.'
      : state === 'not-found'
      ? `Spotify has no match for ${status.songName}${status.artistName ? ` by ${status.artistName}` : ''}. Search for it there and play it yourself.`
      : state === 'premium'
        ? 'Spotify only lets apps start songs with Spotify Premium.'
        : 'Spotify isn\'t open on any device. Open it and Lyricsionary starts the song when you come back.';

  // What the green button does about it; without Premium there is nothing to do
  const fix =
    state === 'signed-out'
      ? {
          icon: 'link' as const,
          label: 'Connect Spotify',
          run: () => {
            // The pill promises autoplay, so connecting turns song mode on
            void AsyncStorage.setItem(SPOTIFY_SONG_MODE_KEY, 'true').catch(() => {});
            void startSpotifySignIn().catch(() => {});
          },
        }
      : state === 'no-device'
        ? { icon: 'play' as const, label: 'Open Spotify & play', run: () => void openSpotifyAndPlayQuizSong() }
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
        accessibilityLabel={state === 'starting' ? 'Starting the song' : state === 'opening' ? 'Opening Spotify' : state === 'playing' ? (paused ? 'Paused, tap to play' : 'Playing, tap to pause') : state === 'signed-out' ? 'Spotify isn\'t connected' : 'The song can\'t play on Spotify'}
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
          {state === 'signed-out' ? 'Spotify isn\'t connected' : state === 'not-found' ? `${status.songName} isn't on Spotify` : `${status.songName} can't play`}
        </Text>
        <Text style={styles.popText}>{why}</Text>
        {fix && (
          <View style={styles.row}>
            <SpotifyButton
              icon={fix.icon}
              label={fix.label}
              onPress={() => {
                close();
                fix.run();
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
  pillPlaying: { backgroundColor: 'rgba(29,185,84,0.14)', borderColor: 'rgba(29,185,84,0.4)' },
  pillText: { fontWeight: '800' },
  popTitle: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  popText: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: -4 },
  row: { flexDirection: 'row' },
  skip: { height: 36, marginTop: -6, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: Colors.textSecondary, fontSize: 13, fontWeight: '700' },
});
