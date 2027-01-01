import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { useStore } from '../store/useStore';
import HeaderMenu from './HeaderMenu';
import MusicSourceIcon from './MusicSourceIcon';
import SongMetadataHeader from './SongMetadataHeader';
import { Text } from './Text';

/** Learn's header for a followed track with no saved song (LYR-667): its names, with the way to stop following */
export function FollowOfferHeader({
  offer,
  modeSwitch,
  followLabel,
  onStopFollowing,
}: {
  offer: { trackName: string; artists: string };
  modeSwitch: React.ReactNode;
  followLabel: string;
  onStopFollowing: () => void;
}) {
  const source = useStore((s) => s.musicSource);
  return (
    <View style={styles.header}>
      <View style={styles.switch}>{modeSwitch}</View>
      <View style={styles.row}>
        <View style={styles.names}>
          <SongMetadataHeader songName={offer.trackName} artistName={offer.artists} originalLanguages={[]} fullNames />
        </View>
        <HeaderMenu
          label={followLabel}
          icon={<MusicSourceIcon source={source} size={20} />}
          items={[{ label: `Turn off ${followLabel}`, icon: 'sync-circle-outline', on: false, onPress: onStopFollowing }]}
        />
      </View>
    </View>
  );
}

/** Where the lyrics would be: gets the followed track's lyrics and translation */
export function GetLyricsButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.middle}>
      <TouchableOpacity style={styles.button} onPress={onPress} accessibilityRole="button" accessibilityLabel="Get lyrics">
        <Ionicons name="download-outline" size={16} color={Colors.white} />
        <Text style={styles.buttonText}>Get lyrics</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, backgroundColor: Colors.background },
  switch: { alignItems: 'flex-start', marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  names: { flex: 1, minWidth: 0 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radius.chip, backgroundColor: Colors.primary },
  buttonText: { fontSize: 14, fontWeight: '600', color: Colors.white },
});
