import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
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
