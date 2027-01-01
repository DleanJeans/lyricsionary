import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useIsWide } from '../hooks/useLayout';
import { usePersistedState } from '../hooks/usePersistedState';
import { SPOTIFY_AUTOPLAY_KEY, SPOTIFY_SONG_MODE_KEY } from '../services/spotify';
import { useStore } from '../store/useStore';
import { AUTO_GET_LYRICS_KEY, canFollowPlayer, FOLLOW_PLAYER_KEY, followLabel } from '../utils/followPlayer';
import { musicReady } from '../utils/musicSources';
import { musicNeedsService, musicNeedsText, SPOTIFY_ROW_HEIGHT, SPOTIFY_TOGGLE_SIZE } from '../utils/spotifyRows';
import { HAS_WEB_TAB } from '../utils/webTab';
import { useMusicAccent } from './MusicSourceIcon';
import { SPOTIFY_TEXTS, withTooltip } from './SpotifyConnect';
import { Text } from './Text';

interface ToggleProps {
  icon: 'play-circle' | 'musical-notes' | 'sync-circle' | 'download';
  label: string;
  accessibilityLabel: string;
  on: boolean;
  onPress: () => void;
}

function Toggle({ icon, label, accessibilityLabel, on, onPress }: ToggleProps) {
  const accent = useMusicAccent();
  const color = on ? accent : Colors.textMuted;
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={accessibilityLabel}>
      <Ionicons name={on ? icon : `${icon}-outline`} size={18} color={color} />
      <Text style={styles.label}>{label}</Text>
      <Ionicons name={on ? 'toggle' : 'toggle-outline'} size={SPOTIFY_TOGGLE_SIZE} color={color} />
    </TouchableOpacity>
  );
}

const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

/** Autoplay, Song mode and Follow Spotify, for whichever source is picked */
export default function MusicToggles() {
  const wide = useIsWide();
  const texts = wide ? SPOTIFY_TEXTS.web : SPOTIFY_TEXTS.phone;
  const source = useStore((s) => s.musicSource);
  const connected = useStore(musicReady);
  const [autoplay, setAutoplay] = usePersistedState(SPOTIFY_AUTOPLAY_KEY, true, isBoolean);
  const [songMode, setSongMode] = usePersistedState(SPOTIFY_SONG_MODE_KEY, false, isBoolean);
  const [follow, setFollow] = usePersistedState(FOLLOW_PLAYER_KEY, false, isBoolean);
  const [autoGet, setAutoGet] = usePersistedState(AUTO_GET_LYRICS_KEY, false, isBoolean);
  const followable = canFollowPlayer(source);
  return (
    <View style={styles.container}>
      {withTooltip(
        wide,
        SPOTIFY_TEXTS.tips.autoplay,
        <Toggle icon="play-circle" label={texts.autoplay} accessibilityLabel="Autoplay songs" on={autoplay} onPress={() => setAutoplay(!autoplay)} />
      )}
      {withTooltip(
        wide,
        SPOTIFY_TEXTS.tips.songMode,
        <Toggle icon="musical-notes" label={texts.songMode} accessibilityLabel="Song mode for quizzes" on={songMode} onPress={() => setSongMode(!songMode)} />
      )}
      {followable &&
        withTooltip(
          wide,
          SPOTIFY_TEXTS.tips.follow,
          <Toggle icon="sync-circle" label={followLabel(source)} accessibilityLabel={followLabel(source)} on={follow} onPress={() => setFollow(!follow)} />
        )}
      {/* Phones only: a browser blocks a search page opened without a click */}
      {followable && HAS_WEB_TAB && (
        <Toggle icon="download" label="Auto get lyrics and translation" accessibilityLabel="Auto get lyrics and translation" on={autoGet} onPress={() => setAutoGet(!autoGet)} />
      )}
      {musicNeedsService(autoplay || (followable && follow), songMode, connected) && <Text style={styles.needs}>{musicNeedsText(source)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4 },
  // A long label wraps in the sidebar rather than being cut
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: SPOTIFY_ROW_HEIGHT },
  label: { flex: 1, fontSize: 13, color: Colors.text },
  needs: {
    fontSize: 12,
    color: Colors.orange,
    backgroundColor: 'rgba(255,159,67,0.1)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
  },
});
