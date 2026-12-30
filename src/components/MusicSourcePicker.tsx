import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, Tint, ui } from '../constants/theme';
import { requestNotificationPermission } from '../services/mediaNotification';
import { pauseMusic, refreshPhonePlayerAccess } from '../services/music';
import { saveMusicSource } from '../services/musicSource';
import { phonePlayerBuiltIn } from '../services/phonePlayer';
import { useStore } from '../store/useStore';
import { MUSIC_SOURCE_IDS, MUSIC_SOURCES, type MusicSourceId } from '../utils/musicSources';
import MusicSourceIcon from './MusicSourceIcon';
import SpotifyConnect from './SpotifyConnect';
import { Text } from './Text';

/** Why Phone's player can't be picked here, or null when it can */
const phoneMissing = Platform.OS !== 'android' ? 'Only in the Android app' : phonePlayerBuiltIn ? null : 'Needs the newest app version';

function PhoneDetail() {
  const allowed = useStore((s) => s.phonePlayerAllowed);
  const [error, setError] = useState(false);
  if (allowed)
    return (
      <>
        <View style={styles.allowed}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
          <Text style={styles.text}>Access allowed</Text>
        </View>
        <Text style={styles.hint}>Follows YouTube Music, Apple Music and other music apps playing on this phone.</Text>
      </>
    );
  return (
    <>
      <Text style={styles.needs}>To see what is playing, Lyricsionary needs notification access. It only looks at music apps.</Text>
      <TouchableOpacity
        style={styles.button}
        onPress={() => {
          setError(false);
          requestNotificationPermission().catch(() => setError(true));
        }}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Allow in Android settings</Text>
      </TouchableOpacity>
      {error && <Text style={styles.error}>The settings didn't open. Look for Notification access in Android's settings.</Text>}
    </>
  );
}

/** The sidebar's "Play songs with": one source at a time, with what the picked one needs inside its card (LYR-164, LYR-650) */
export default function MusicSourcePicker() {
  const picked = useStore((s) => s.musicSource);
  const setMusicSource = useStore((s) => s.setMusicSource);

  const pick = (source: MusicSourceId) => {
    if (source === picked) return;
    // The one left behind can't be paused from the app any more. Spotify is left playing, as it may be on another device
    if (picked !== 'spotify') void pauseMusic().catch(() => {});
    setMusicSource(source);
    void saveMusicSource(source).catch(() => {});
    if (source === 'phone') void refreshPhonePlayerAccess();
  };

  return (
    <View style={styles.container} accessibilityRole="radiogroup" accessibilityLabel="Play songs with">
      <Text style={ui.sectionLabel}>Play songs with</Text>
      {MUSIC_SOURCE_IDS.map((id) => {
        const { name, detail } = MUSIC_SOURCES[id];
        const missing = id === 'phone' ? phoneMissing : null;
        const on = id === picked;
        return (
          // The card holds its source's state too (LYR-650); what's in it sits beside the radio row, so its buttons don't pick
          <View key={id} style={[styles.source, on && styles.sourceOn, !!missing && styles.sourceMissing]}>
            <TouchableOpacity
              style={styles.choice}
              onPress={() => pick(id)}
              disabled={!!missing}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: !!missing }}
              accessibilityLabel={`${name}, ${missing ?? detail}`}
            >
              <MusicSourceIcon source={id} size={22} color={missing ? Colors.textSecondary : undefined} />
              <View style={styles.names}>
                <Text style={[styles.name, !!missing && styles.nameMissing]}>{name}</Text>
                <Text style={styles.detail}>{missing ?? detail}</Text>
              </View>
              <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? Colors.primaryLight : Colors.textSecondary} />
            </TouchableOpacity>
            {on && (
              <View style={styles.state}>
                {id === 'spotify' && <SpotifyConnect />}
                {id === 'phone' && <PhoneDetail />}
                {id === 'youtube' && <Text style={styles.hint}>Plays the song as a YouTube video. The video stays on screen while it plays.</Text>}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  source: { borderRadius: 12, borderWidth: 1, borderColor: Colors.border },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8 },
  sourceOn: { backgroundColor: Tint.selected, borderColor: Colors.primary },
  sourceMissing: { borderStyle: 'dashed' },
  names: { flex: 1 },
  name: { fontSize: 14, fontWeight: '700', color: Colors.text },
  nameMissing: { color: Colors.textSecondary },
  detail: { fontSize: 12, color: Colors.textSecondary },
  state: { gap: 6, marginHorizontal: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border },
  allowed: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flexShrink: 1, fontSize: 13, color: Colors.text },
  hint: { fontSize: 12, lineHeight: 18, color: Colors.textSecondary },
  needs: { fontSize: 12, lineHeight: 18, color: Colors.orange, backgroundColor: 'rgba(255,159,67,0.1)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  button: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 8, borderRadius: Radius.button, backgroundColor: Colors.primary },
  buttonText: { fontSize: 14, fontWeight: '700', color: Colors.white, textAlign: 'center' },
  error: { fontSize: 12, color: Colors.danger },
});
