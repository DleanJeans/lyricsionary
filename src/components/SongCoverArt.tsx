import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { openSpotifyTrack } from '../services/spotify';
import type { CoverArt } from '../types';
import Bone from './Bone';
import { Text } from './Text';

export const COVER_SIZE = 64;

/**
 * A song's cover: whole, uncropped and with nothing on it, as Spotify's rules ask. A skeleton while it's
 * found and loaded (`art` undefined), a note when there is none.
 */
export default function SongCoverArt({ art, size = COVER_SIZE }: { art: CoverArt | null | undefined; size?: number }) {
  const [state, setState] = useState<'loading' | 'shown' | 'broken'>('loading');
  const opacity = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  useEffect(() => {
    opacity.value = 0;
    setState('loading');
  }, [art?.url, opacity]);
  const box = { width: size, height: size, borderRadius: 4 };
  if (art === null || state === 'broken') {
    return (
      <View style={[box, styles.none]} accessibilityLabel="No cover">
        <Ionicons name="musical-note" size={Math.round(size * 0.4)} color={Colors.textMuted} />
      </View>
    );
  }
  return (
    <View style={box}>
      {state === 'loading' && <Bone raised style={box} />}
      {art && (
        <Animated.Image
          source={{ uri: art.url }}
          style={[box, styles.image, fade]}
          resizeMode="contain"
          onLoad={() => {
            opacity.value = withTiming(1, { duration: 200 });
            setState('shown');
          }}
          onError={() => setState('broken')}
        />
      )}
    </View>
  );
}

const openLink = (art: CoverArt) => {
  void (art.source === 'spotify' ? openSpotifyTrack(art.link) : Linking.openURL(art.link)).catch(() => {});
};

/** The link back to the cover's service, which both ask for beside their art */
export function CoverSourceLink({ art }: { art: CoverArt }) {
  const spotify = art.source === 'spotify';
  return (
    <TouchableOpacity
      style={styles.link}
      onPress={() => openLink(art)}
      hitSlop={8}
      accessibilityRole="link"
      accessibilityLabel={spotify ? 'Open in Spotify' : 'Open in iTunes'}
    >
      {spotify && <MaterialCommunityIcons name="spotify" size={21} color={Colors.spotify} />}
      <Text style={styles.linkText}>{spotify ? 'Open' : 'iTunes'}</Text>
      {!spotify && <Ionicons name="open-outline" size={11} color={Colors.textSecondary} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  image: { position: 'absolute', top: 0, left: 0 },
  none: { backgroundColor: Colors.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 21 },
  linkText: { fontSize: 11, color: Colors.textSecondary },
});
