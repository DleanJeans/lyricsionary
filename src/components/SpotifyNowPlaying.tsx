import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { Colors } from '../constants/theme';
import { getPlayback } from '../services/music';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { MUSIC_SOURCES, musicReady, playingOn, type MusicPlayback } from '../utils/musicSources';
import { isSameTrack, playbackProgressAt, samePlayback } from '../utils/syncedLyrics';
import MarqueeRow from './MarqueeRow';
import { useMusicAccent } from './MusicSourceIcon';
import NowPlayingCard from './NowPlayingCard';
import { Text } from './Text';

const POLL_MS = 10_000;
/** The card shows the song's progress, so it asks more often */
const CARD_POLL_MS = 3_000;
const HEAD_GAP = 8;
const isWeb = Platform.OS === 'web';
// The web sidebar isn't a screen, so there's no focus to follow: it reads while it's there
const useWhileShown: (effect: () => void | (() => void)) => void = isWeb
  ? (effect) => useEffect(effect, [effect])
  : useFocusEffect;

/**
 * What Spotify, or the phone's music app, is playing, opened in Learn when saved, or its lyrics fetched when not. Above the songs on
 * phones; in the sidebar on web (SidebarSpotify)
 */
export default function SpotifyNowPlaying({
  onOpen,
  onFetch,
  inSidebar = false,
  compact = false,
  paused = false,
  card = false,
  onCardSong,
}: {
  onOpen: (song: Song) => void;
  onFetch: (songName: string, artistName: string) => void;
  inSidebar?: boolean;
  /** The collapsed sidebar: only the note, as a button */
  compact?: boolean;
  /** Out of sight (the phone browser's closed drawer): it isn't asked */
  paused?: boolean;
  /** The Library's card above the saved songs, instead of the bar (LYR-618) */
  card?: boolean;
  /** The saved song on the card, or null: its list leaves it out (LYR-632). Pass a stable function */
  onCardSong?: (songId: string | null) => void;
}) {
  const source = useStore((s) => s.musicSource);
  // YouTube only plays a song already open in Learn
  const connected = useStore((s) => musicReady(s) && s.musicSource !== 'youtube');
  const accent = useMusicAccent();
  const songs = useStore((s) => s.songs);
  // The sidebar's widths, to tell whether Open / Get lyrics fits beside "Playing on Spotify"
  const [widths, setWidths] = useState({ row: 0, title: 0, action: 0 });
  const measure = (part: keyof typeof widths) => (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout;
    setWidths((prev) => (prev[part] === width ? prev : { ...prev, [part]: width }));
  };
  const [playback, setPlayback] = useState<MusicPlayback | null>(null);
  // Another source plays something else
  useEffect(() => setPlayback(null), [source]);
  // The track paused from the card, which stays so it can be played again
  const [pausedHere, setPausedHere] = useState<string | null>(null);

  // While the screen shows (a focus effect, so leaving it draws nothing); a poll that tells nothing new
  // keeps the last one
  useWhileShown(
    useCallback(() => {
      if (!connected || paused) return;
      const refresh = () => {
        // A browser tab left in the background doesn't ask
        if (isWeb && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        return getPlayback().then(
          (next) => setPlayback((prev) => (samePlayback(prev, next) ? prev : next)),
          () => setPlayback(null),
        );
      };
      void refresh();
      const timer = setInterval(() => void refresh(), card ? CARD_POLL_MS : POLL_MS);
      return () => clearInterval(timer);
    }, [connected, paused, source, card]),
  );

  const trackKey = playback ? `${playback.trackName}\n${playback.artists}` : '';
  const shows = connected && !!playback?.trackName && (playback.isPlaying || (card && pausedHere === trackKey));
  const saved = shows ? songs.find((s) => isSameTrack(s.songName, s.artistName ?? '', playback.trackName, playback.artists)) : undefined;
  const cardSongId = card ? (saved?.id ?? null) : null;
  useEffect(() => {
    onCardSong?.(cardSongId);
    return () => onCardSong?.(null);
  }, [cardSongId, onCardSong]);

  if (!playback || !shows) return null;
  // It lists every artist; the first one is what a lyrics search needs
  const firstArtist = playback.artists.split(', ')[0] ?? '';

  const open = () => (saved ? onOpen(saved) : onFetch(playback.trackName, firstArtist));
  const label = saved ? `Open ${playback.trackName} in Learn` : `Get the lyrics for ${playback.trackName}`;
  if (compact) {
    return (
      <TouchableOpacity style={[styles.banner, { borderColor: `${accent}66` }, styles.square]} onPress={open} accessibilityRole="button" accessibilityLabel={label}>
        <Ionicons name="musical-note" size={18} color={accent} />
      </TouchableOpacity>
    );
  }

  if (card) {
    return (
      <NowPlayingCard
        playback={playback}
        saved={saved}
        heading={`${playback.isPlaying ? 'Playing' : 'Paused'} on ${playingOn(MUSIC_SOURCES[source], playback.appName)}`}
        accent={accent}
        onOpen={open}
        onToggled={(playing) => {
          setPausedHere(playing ? null : trackKey);
          // Shows it right away instead of after the next poll
          setPlayback({ ...playback, isPlaying: playing, progressMs: playbackProgressAt(playback, Date.now()), readAt: Date.now() });
        }}
      />
    );
  }

  const action = <Text style={styles.action}>{saved ? 'Open' : 'Get lyrics'}</Text>;
  const spotifyLabel = <Text style={[styles.label, { color: accent }]}>{`Playing on ${playingOn(MUSIC_SOURCES[source], playback.appName)}`}</Text>;
  const track = (
    <Text style={styles.track}>
      {playback.trackName} · {playback.artists}
    </Text>
  );

  // The sidebar is narrow: the song and the artist each get a line of its whole width, and wrap. Open / Get
  // lyrics sits beside "Playing on Spotify" when there's room, else centered at the bottom
  if (inSidebar) {
    const beside = widths.row > 0 && widths.title + HEAD_GAP + widths.action <= widths.row;
    const measuredAction = <View onLayout={measure('action')}>{action}</View>;
    return (
      <TouchableOpacity style={[styles.banner, { borderColor: `${accent}66` }, styles.inSidebar]} onPress={open} accessibilityRole="button" accessibilityLabel={label}>
        <View style={styles.sidebarHead} onLayout={measure('row')}>
          <View style={styles.sidebarTitle} onLayout={measure('title')}>
            <Ionicons name="musical-note" size={14} color={accent} />
            {spotifyLabel}
          </View>
          {beside && measuredAction}
        </View>
        <View>
          <Text style={styles.track}>{playback.trackName}</Text>
          <Text style={styles.sidebarArtist}>{playback.artists}</Text>
        </View>
        {!beside && <View style={styles.sidebarAction}>{measuredAction}</View>}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.banner, { borderColor: `${accent}66` }]}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name="musical-note" size={18} color={accent} />
      <View style={styles.text}>
        {spotifyLabel}
        <MarqueeRow style={styles.marquee}>{track}</MarqueeRow>
      </View>
      {action}
      <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
      },
  // The sidebar's footer spaces its own parts, and is narrower
  inSidebar: { flexDirection: 'column', alignItems: 'stretch', gap: 2, marginBottom: 0, paddingHorizontal: 10 },
  sidebarHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sidebarTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sidebarArtist: { fontSize: 13, color: Colors.textSecondary },
  sidebarAction: { alignSelf: 'center' },
  square: { width: 40, height: 40, alignSelf: 'center', justifyContent: 'center', marginBottom: 0, paddingHorizontal: 0, paddingVertical: 0 },
  text: { flex: 1, minWidth: 0 },
  marquee: { flex: 0 },
  label: { fontSize: 11, fontWeight: '600' },
  track: { fontSize: 14, color: Colors.text },
  action: { fontSize: 13, color: Colors.primaryLight, fontWeight: '600' },
});
