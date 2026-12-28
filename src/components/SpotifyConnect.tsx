import { Ionicons } from '@expo/vector-icons';
import { SPOTIFY_ROW_HEIGHT } from '../utils/spotifyRows';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, Opacity } from '../constants/theme';
import {
  getCustomSpotifyClientId,
  setSpotifyClientId,
  signOutOfSpotify,
  spotifyErrorMessage,
  spotifyRedirectUri,
  startSpotifySignIn,
} from '../services/spotify';
import { useStore } from '../store/useStore';
import { useIsWide } from '../hooks/useLayout';
import { Text, TextInput } from './Text';

/** Wide web shows just the short name; the longer explanation is a hover tooltip (a native title on a layout-neutral div) */
export function withTooltip(wide: boolean, tip: string, child: React.ReactElement) {
  if (!wide || Platform.OS !== 'web') return child;
  return React.createElement('div', { title: tip, style: { display: 'contents' } }, child);
}

export const SPOTIFY_TEXTS = {
  phone: { connected: 'Connected', autoplay: 'Autoplay from Songs', songMode: 'Song mode (plays quiz song from start)' },
  web: { connected: 'Connected', autoplay: 'Autoplay', songMode: 'Song mode' },
  tips: {
    connected: 'Connected. Learn follows the song and seeks by line.',
    autoplay: 'Autoplay a song when opening it from Songs',
    songMode: "Song mode: play a quiz's song from the start (listening quizzes pause it)",
    follow: 'Learn opens each song as the player moves on to it',
  },
};

/** Signs in to Spotify (Lyricsionary's app, or the user's own), for seeking by lyric line in Learn */
export default function SpotifyConnect() {
  const wide = useIsWide();
  const texts = wide ? SPOTIFY_TEXTS.web : SPOTIFY_TEXTS.phone;
  const connected = useStore((s) => s.spotifyConnected);
  const setConnected = useStore((s) => s.setSpotifyConnected);
  const [clientId, setClientId] = useState('');
  const [ownApp, setOwnApp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void getCustomSpotifyClientId().then((id) => {
      setClientId(id);
      setOwnApp(!!id);
    });
  }, []);

  const connect = async () => {
    setError(null);
    try {
      await setSpotifyClientId(ownApp ? clientId : '');
      await startSpotifySignIn();
    } catch (e) {
      setError(spotifyErrorMessage(e));
    }
  };

  const disconnect = async () => {
    await signOutOfSpotify();
    setConnected(false);
  };

  return (
    <View style={styles.container}>
      {connected ? (
        <>
          {withTooltip(wide, SPOTIFY_TEXTS.tips.connected, <View style={[styles.row, styles.wrapRow]}>
            <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
            <Text style={styles.text}>{texts.connected}</Text>
            <TouchableOpacity onPress={() => void disconnect()} accessibilityRole="button" accessibilityLabel="Disconnect Spotify">
              <Text style={styles.link}>Disconnect</Text>
            </TouchableOpacity>
          </View>)}
        </>
      ) : (
        <>
          <Text style={styles.text}>Follow along and jump to any lyric line in Learn (seeking needs Premium).</Text>
          <TouchableOpacity
            style={[styles.button, ownApp && !clientId.trim() && styles.buttonDisabled]}
            onPress={() => void connect()}
            disabled={ownApp && !clientId.trim()}
            accessibilityRole="button"
            accessibilityLabel="Connect Spotify"
          >
            <Text style={styles.buttonText}>Connect Spotify</Text>
          </TouchableOpacity>
          {ownApp ? (
            <>
              <Text style={styles.hint}>
                Use your own app from developer.spotify.com with this redirect URI, and paste its client ID:
              </Text>
              <Text style={styles.code} selectable>
                {spotifyRedirectUri()}
              </Text>
              <TextInput
                style={styles.input}
                value={clientId}
                onChangeText={setClientId}
                placeholder="Client ID"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Spotify client ID"
              />
              <TouchableOpacity onPress={() => setOwnApp(false)} accessibilityRole="button">
                <Text style={styles.subtleLink}>Use Lyricsionary's app</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity onPress={() => setOwnApp(true)} accessibilityRole="button">
              <Text style={styles.subtleLink}>Use your own Spotify app</Text>
            </TouchableOpacity>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // A long label wraps in the sidebar rather than being cut
    minHeight: SPOTIFY_ROW_HEIGHT,
  },
  wrapRow: { flexWrap: 'wrap' },
  text: {
    flexShrink: 1,
    fontSize: 13,
    color: Colors.text,
  },
  hint: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  subtleLink: {
    fontSize: 12,
    color: Colors.textMuted,
    textDecorationLine: 'underline',
  },
  code: {
    fontSize: 12,
    color: Colors.primaryLight,
  },
  link: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.danger,
  },
  input: {
    fontSize: 14,
    color: Colors.text,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  button: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.button,
    backgroundColor: Colors.spotify,
  },
  buttonDisabled: {
    opacity: Opacity.disabled,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.white,
  },
  error: {
    fontSize: 12,
    color: Colors.danger,
  },
});
