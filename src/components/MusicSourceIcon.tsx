import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import type { MusicSourceId } from '../utils/musicSources';

/** The mark of what plays songs: Spotify's and YouTube's own, a phone for Phone's player */
export default function MusicSourceIcon({ source, size, color }: { source: MusicSourceId; size: number; color?: string }) {
  if (source === 'phone') return <Ionicons name="phone-portrait-outline" size={size} color={color ?? Colors.primaryLight} />;
  return <MaterialCommunityIcons name={source} size={size} color={color ?? (source === 'spotify' ? Colors.spotify : Colors.danger)} />;
}

/** The color of its controls: Spotify's green, else the app's own */
export const musicAccent = (source: MusicSourceId) => (source === 'spotify' ? Colors.spotify : Colors.primaryLight);
export const useMusicAccent = () => musicAccent(useStore((s) => s.musicSource));

/** The round button by the song's name that holds the mark */
export const musicButton = StyleSheet.create({
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
}).circle;
/** The button lit in its source's color: the song is on it */
export const musicButtonLit = (color: string) => ({ borderColor: `${color}99`, backgroundColor: `${color}24` });
