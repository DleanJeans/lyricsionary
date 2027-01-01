import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { musicErrorMessage, pauseMusic, resumeMusic } from '../services/music';
import { useSongCovers } from '../store/useSongCovers';
import type { CoverArt, Song } from '../types';
import type { MusicPlayback } from '../utils/musicSources';
import { coverKeyOf, shownCover } from '../utils/songCover';
import { playbackProgressAt } from '../utils/syncedLyrics';
import SongCoverArt, { CoverSourceLink } from './SongCoverArt';
import { Text } from './Text';

/** Small enough that the buttons' row under it leaves the card short (LYR-672) */
const COVER = 80;
/** Smaller in the sidebar, so the card stays short and the song fits beside it */
const SIDEBAR_COVER = 56;
const TICK_MS = 1000;

/** One bar of the little equalizer, still while paused */
function Bar({ delay, playing, color }: { delay: number; playing: boolean; color: string }) {
  const height = useSharedValue(4);
  useEffect(() => {
    if (playing) height.value = withDelay(delay, withRepeat(withTiming(12, { duration: 450, easing: Easing.inOut(Easing.quad) }), -1, true));
    else height.value = withTiming(4, { duration: 200 });
    return () => cancelAnimation(height);
  }, [playing, delay, height]);
  const style = useAnimatedStyle(() => ({ height: height.value }));
  return <Animated.View style={[styles.eqBar, { backgroundColor: color }, style]} />;
}

/** How far the song is, moved along between polls */
function SongProgress({ playback, color, edge = false }: { playback: MusicPlayback; color: string; edge?: boolean }) {
  const at = () => (playback.durationMs ? Math.min(1, playbackProgressAt(playback, Date.now()) / playback.durationMs) : 0);
  const value = useSharedValue(at());
  useEffect(() => {
    const move = () => {
      value.value = withTiming(at(), { duration: TICK_MS, easing: Easing.linear });
    };
    move();
    if (!playback.isPlaying) return;
    const timer = setInterval(move, TICK_MS);
    return () => clearInterval(timer);
  }, [playback]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));
  if (!playback.durationMs) return null;
  return (
    <View style={[styles.track, edge && styles.edgeTrack]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, style]} />
    </View>
  );
}

/** What's playing, as a card above the saved ones in the Library (LYR-618), and in the web sidebar (LYR-647) */
export default function NowPlayingCard({
  playback,
  saved,
  heading,
  accent,
  onOpen,
  onToggled,
  inSidebar = false,
}: {
  playback: MusicPlayback;
  /** The saved song that's playing, if it is one */
  saved?: Song;
  /** "Playing on Spotify" */
  heading: string;
  accent: string;
  /** Opens it in Learn, or gets its lyrics */
  onOpen: () => void;
  /** Pause or Play was pressed; true when it's now playing */
  onToggled: (playing: boolean) => void;
  /** The web sidebar, which can be narrow: a smaller cover, and the song goes under it and Pause under Open when they don't fit */
  inSidebar?: boolean;
}) {
  // A song that isn't saved is looked up by what's playing, as a saved one is by its own title and artist
  const song = saved ?? {
    id: `playing:${playback.trackName}\n${playback.artists}`,
    songName: playback.trackName,
    artistName: playback.artists.split(', ')[0] ?? '',
  } as Song;
  const entry = useSongCovers((s) => s.entries[song.id]);
  const failed = useSongCovers((s) => s.failed[song.id]);
  const findOne = useSongCovers((s) => s.findOne);
  // The playing track's own cover: nothing to search for, and never another song's
  const own: CoverArt | null = playback.coverUrl && playback.trackUri ? { url: playback.coverUrl, link: playback.trackUri, source: 'spotify' } : null;
  const needsLookup = !own && !saved?.coverPick;
  useEffect(() => {
    if (needsLookup) findOne(song);
  }, [song.id, needsLookup, findOne]); // eslint-disable-line react-hooks/exhaustive-deps
  const cover = inSidebar ? SIDEBAR_COVER : COVER;
  const found = !saved?.coverPick && own ? own : shownCover(song, entry);
  const art = found === undefined && failed === coverKeyOf(song) ? null : found;
  const [error, setError] = useState<string | null>(null);
  const toggle = async () => {
    const play = !playback.isPlaying;
    try {
      await (play ? resumeMusic() : pauseMusic());
      setError(null);
      onToggled(play);
    } catch (e) {
      setError(musicErrorMessage(e));
    }
  };
  const picture = <SongCoverArt art={art} size={cover} />;
  const link = art && <CoverSourceLink art={art} />;
  const names = (
    <View style={[styles.text, inSidebar && styles.sidebarText]}>
      <View style={styles.heading}>
        <View style={styles.eq}>
          {[0, 180, 90].map((delay) => (
            <Bar key={delay} delay={delay} playing={playback.isPlaying} color={accent} />
          ))}
        </View>
        <Text style={[styles.headingText, { color: accent }]}>{heading}</Text>
      </View>
      <Text style={[styles.title, inSidebar && styles.sidebarTitle]}>{playback.trackName}</Text>
      <Text style={styles.artist}>{playback.artists}</Text>
    </View>
  );
  const failure = error && <Text style={styles.error}>{error}</Text>;
  const button = [styles.button, inSidebar ? styles.sidebarButton : styles.phoneButton];
  // The phone's are short, so they reach further than they look
  const reach = inSidebar ? undefined : { top: 6, bottom: 6 };
  const actions = (
    <>
      <TouchableOpacity style={[button, styles.primary]} onPress={onOpen} hitSlop={reach} accessibilityRole="button" accessibilityLabel={saved ? 'Open' : 'Get lyrics'}>
        <Text style={styles.buttonText}>{saved ? 'Open' : 'Get lyrics'}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={button} onPress={() => void toggle()} hitSlop={reach} accessibilityRole="button" accessibilityLabel={playback.isPlaying ? 'Pause' : 'Play'}>
        <Ionicons name={playback.isPlaying ? 'pause' : 'play'} size={15} color={Colors.text} />
        <Text style={styles.buttonText}>{playback.isPlaying ? 'Pause' : 'Play'}</Text>
      </TouchableOpacity>
    </>
  );
  return (
    <TouchableOpacity style={[styles.card, inSidebar ? styles.inSidebar : styles.onPhone, { borderColor: `${accent}88` }]} onPress={onOpen} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={saved ? `Open ${playback.trackName} in Learn` : `Get the lyrics for ${playback.trackName}`}>
      <View style={[styles.tint, { backgroundColor: `${accent}14` }]} pointerEvents="none" />
      {inSidebar ? (
        <>
          <View style={[styles.row, styles.wraps]}>
            <View style={[styles.cover, { width: cover }]}>
              {picture}
              {link}
            </View>
            {names}
          </View>
          <SongProgress playback={playback} color={accent} />
          {failure}
          <View style={[styles.buttons, styles.wraps, styles.sidebarButtons]}>{actions}</View>
        </>
      ) : (
        // LYR-672: the buttons share a row with the cover's link, and the progress is the card's bottom edge
        <>
          <View style={styles.row}>
            <View style={{ width: cover }}>{picture}</View>
            {names}
          </View>
          {failure}
          <View style={styles.row}>
            <View style={{ width: cover }}>{link}</View>
            <View style={styles.phoneButtons}>{actions}</View>
          </View>
          <SongProgress playback={playback} color={accent} edge />
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderRadius: 14, borderWidth: 1, padding: 12, marginBottom: 10, gap: 12, overflow: 'hidden' },
  // Extra below, where the progress lies
  onPhone: { gap: 6, paddingBottom: 13 },
  phoneButtons: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  phoneButton: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', minHeight: 32, paddingHorizontal: 8, paddingVertical: 6 },
  edgeTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  // The sidebar's footer spaces its own parts
  inSidebar: { marginBottom: 0, padding: 10, gap: 10 },
  wraps: { flexWrap: 'wrap', justifyContent: 'center' },
  sidebarText: { flexGrow: 1, flexShrink: 1, flexBasis: 90, gap: 2 },
  sidebarTitle: { fontSize: 15 },
  sidebarButton: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 4, paddingVertical: 8 },
  sidebarButtons: { gap: 6 },
  tint: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cover: { alignItems: 'center', gap: 4 },
  text: { flex: 1, minWidth: 0, gap: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eq: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12 },
  eqBar: { width: 3, borderRadius: 1 },
  headingText: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  title: { fontSize: 19, fontWeight: '700', color: Colors.text },
  artist: { fontSize: 13, color: Colors.textSecondary },
  track: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: 4 },
  error: { fontSize: 12, color: Colors.textSecondary },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  primary: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  buttonText: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
