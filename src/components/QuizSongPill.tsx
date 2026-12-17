import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Colors } from '../constants/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SPOTIFY_SONG_MODE_KEY, getSpotifyPlayback, pauseSpotify, resumeSpotify, openSpotifyAndPlayQuizSong, searchSpotifyForSong, startSpotifySignIn } from '../services/spotify';
import { pillForState, pillTapAction, skipQuizSong, useQuizSongStatus } from '../services/quizSongStatus';
import { isSameTrack } from '../utils/syncedLyrics';
import { Text } from './Text';

const SPOTIFY_GREEN = '#1DB954';
const DISCONNECTED_ORANGE = '#ff9f43';
const POPOVER_WIDTH = 260;

/**
 * Song mode, at the right end of Learn's song header in Quiz mode: "Starting song…" while the quiz's song is being started, then a red "Can't play" pill if it
 * couldn't start on Spotify. Tapping it says why and offers to open Spotify and play it (or search
 * for it); then it shows "Opening", and "Playing" for a moment once the song is on.
 */
export default function QuizSongPill({ songName, artistName }: { songName: string; artistName?: string }) {
  const status = useQuizSongStatus();
  const pillRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const { width: screenWidth } = useWindowDimensions();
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
    pillRef.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
  };
  const close = () => setAnchor(null);

  const look = pillForState(state, paused);
  const pill =
    look.tone === 'busy'
      ? { style: styles.pillOpening, color: Colors.warning, label: look.label }
      : look.tone === 'ok'
        ? { style: styles.pillPlaying, color: SPOTIFY_GREEN, label: look.label }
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
  const popLeft = anchor ? Math.max(12, Math.min(anchor.x + anchor.width - POPOVER_WIDTH, screenWidth - POPOVER_WIDTH - 12)) : 0;

  return (
    <>
      <TouchableOpacity
        ref={pillRef}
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
      <Modal visible={!!anchor} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        {anchor && (
          <View style={[styles.pop, { top: anchor.y + anchor.height + 8, left: popLeft }]}>
            <View style={[styles.arrow, { left: anchor.x + anchor.width / 2 - popLeft - 6 }]} />
            <Text style={[styles.popTitle, { fontSize: 14 }]} numberOfLines={2}>
              {state === 'signed-out' ? 'Spotify isn\'t connected' : state === 'not-found' ? `${status.songName} isn't on Spotify` : `${status.songName} can't play`}
            </Text>
            <Text style={[styles.popText, { fontSize: 13 }]}>{why}</Text>
            {state === 'signed-out' && (
              <TouchableOpacity
                style={styles.green}
                onPress={() => {
                  close();
                  // The pill promises autoplay, so connecting turns song mode on
                  void AsyncStorage.setItem(SPOTIFY_SONG_MODE_KEY, 'true').catch(() => {});
                  void startSpotifySignIn().catch(() => {});
                }}
                accessibilityRole="button"
              >
                <Ionicons name="link" size={16} color="#06140b" />
                <Text style={[styles.greenText, { fontSize: 14 }]}>Connect Spotify</Text>
              </TouchableOpacity>
            )}
            {state === 'no-device' && (
              <TouchableOpacity
                style={styles.green}
                onPress={() => {
                  close();
                  void openSpotifyAndPlayQuizSong();
                }}
                accessibilityRole="button"
              >
                <Ionicons name="play" size={16} color="#06140b" />
                <Text style={[styles.greenText, { fontSize: 14 }]}>Open Spotify & play</Text>
              </TouchableOpacity>
            )}
            {state === 'not-found' && (
              <TouchableOpacity
                style={styles.green}
                onPress={() => {
                  close();
                  void searchSpotifyForSong(status.songName, status.artistName).catch(() => {});
                }}
                accessibilityRole="button"
              >
                <Ionicons name="search" size={16} color="#06140b" />
                <Text style={[styles.greenText, { fontSize: 14 }]}>Search on Spotify</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.ghost}
              onPress={() => {
                close();
                skipQuizSong();
              }}
              accessibilityRole="button"
            >
              <Text style={[styles.ghostText, { fontSize: 13 }]}>Quiz without the song</Text>
            </TouchableOpacity>
          </View>
        )}
      </Modal>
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
  pop: {
    position: 'absolute',
    width: POPOVER_WIDTH,
    backgroundColor: Colors.surfaceLight,
    borderColor: '#3a3a58',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 15,
  },
  arrow: {
    position: 'absolute',
    top: -7,
    width: 12,
    height: 12,
    backgroundColor: Colors.surfaceLight,
    borderLeftWidth: 1,
    borderTopWidth: 1,
    borderColor: '#3a3a58',
    transform: [{ rotate: '45deg' }],
  },
  popTitle: { color: Colors.text, fontWeight: '700' },
  popText: { color: Colors.textSecondary, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  green: {
    height: 42,
    borderRadius: 12,
    backgroundColor: SPOTIFY_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  greenText: { color: '#06140b', fontWeight: '800' },
  ghost: { height: 36, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  ghostText: { color: Colors.textSecondary, fontWeight: '700' },
});
