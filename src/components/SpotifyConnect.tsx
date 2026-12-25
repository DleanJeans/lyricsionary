import { Ionicons } from '@expo/vector-icons';
import { musicNeedsService, SPOTIFY_NEEDS_TEXT, SPOTIFY_ROW_HEIGHT, SPOTIFY_TOGGLE_SIZE } from '../utils/spotifyRows';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, Opacity } from '../constants/theme';
import {
  getCustomSpotifyClientId,
  setSpotifyClientId,
  SPOTIFY_AUTOPLAY_KEY,
  SPOTIFY_SONG_MODE_KEY,
  signOutOfSpotify,
  spotifyErrorMessage,
  spotifyRedirectUri,
  startSpotifySignIn,
} from '../services/spotify';
import { useStore } from '../store/useStore';
import { usePersistedState } from '../hooks/usePersistedState';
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
  },
};

/** Signs in to Spotify (Lyricsionary's app, or the user's own), for seeking by lyric line in Learn */
export default function SpotifyConnect() {
  const wide = useIsWide();
  const texts = wide ? SPOTIFY_TEXTS.web : SPOTIFY_TEXTS.phone;
  const connected = useStore((s) => s.spotifyConnected);
  const setConnected = useStore((s) => s.setSpotifyConnected);
  const [autoplay, setAutoplay] = usePersistedState(SPOTIFY_AUTOPLAY_KEY, true, (v): v is boolean => typeof v === 'boolean');
  const [songMode, setSongMode] = usePersistedState(SPOTIFY_SONG_MODE_KEY, false, (v): v is boolean => typeof v === 'boolean');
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

  const needsService = musicNeedsService(autoplay, songMode, connected);

  const disconnect = async () => {
    await signOutOfSpotify();
    setConnected(false);
  };

  return (
    <View style={styles.container}>
      {withTooltip(wide, SPOTIFY_TEXTS.tips.autoplay, <TouchableOpacity
        style={styles.row}
        onPress={() => setAutoplay(!autoplay)}
        accessibilityRole="switch"
        accessibilityState={{ checked: autoplay }}
        accessibilityLabel="Autoplay songs on Spotify"
      >
        <Ionicons name={autoplay ? 'play-circle' : 'play-circle-outline'} size={18} color={autoplay ? Colors.spotify : Colors.textMuted} />
        <Text style={[styles.text, styles.label]}>{texts.autoplay}</Text>
        <Ionicons name={autoplay ? 'toggle' : 'toggle-outline'} size={SPOTIFY_TOGGLE_SIZE} color={autoplay ? Colors.spotify : Colors.textMuted} />
      </TouchableOpacity>)}
      {withTooltip(wide, SPOTIFY_TEXTS.tips.songMode, <TouchableOpacity
        style={styles.row}
        onPress={() => setSongMode(!songMode)}
        accessibilityRole="switch"
        accessibilityState={{ checked: songMode }}
        accessibilityLabel="Song mode for quizzes"
      >
        <Ionicons name={songMode ? 'musical-notes' : 'musical-notes-outline'} size={18} color={songMode ? Colors.spotify : Colors.textMuted} />
        <Text style={[styles.text, styles.label]}>{texts.songMode}</Text>
        <Ionicons name={songMode ? 'toggle' : 'toggle-outline'} size={SPOTIFY_TOGGLE_SIZE} color={songMode ? Colors.spotify : Colors.textMuted} />
      </TouchableOpacity>)}
      {needsService && <Text style={styles.needs}>{SPOTIFY_NEEDS_TEXT}</Text>}
      <Text style={[styles.title, styles.spotifyTitle]}>Spotify</Text>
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
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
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
  label: { flex: 1 },
  spotifyTitle: { marginTop: 8 },
  needs: {
    fontSize: 12,
    color: Colors.orange,
    backgroundColor: 'rgba(255,159,67,0.1)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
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
