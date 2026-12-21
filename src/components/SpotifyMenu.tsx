import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, StatusBar, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Colors } from '../constants/theme';
import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { spotifyMenuStatus } from '../utils/spotifyMenu';
import { Text } from './Text';

const SPOTIFY_GREEN = '#1DB954';
const POPOVER_WIDTH = 270;
// Clear of the icon, so it stays visible and tapping it again (the backdrop) closes the menu
const POPOVER_GAP = 14;

/**
 * Learn's Song tab, at the right end of the song/artist row: a Spotify icon that opens a dropdown with
 * Play and Queue (or Pause and On repeat once Spotify plays a song with no synced lyrics) and a line
 * saying why the full controls aren't there.
 */
export default function SpotifyMenu({ sync }: { sync: SpotifyLyricsSync }) {
  const ref = useRef<View>(null);
  const { width: screenWidth } = useWindowDimensions();
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const open = () => ref.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
  const close = () => setAnchor(null);
  // On Android the translucent Modal starts above the status bar, but measureInWindow doesn't count it
  const statusBarOffset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const status = spotifyMenuStatus(sync);
  const popLeft = anchor ? Math.max(12, Math.min(anchor.x + anchor.width - POPOVER_WIDTH, screenWidth - POPOVER_WIDTH - 12)) : 0;

  return (
    <>
      <TouchableOpacity
        ref={ref}
        style={[styles.icon, sync.isThisSong && styles.iconActive]}
        onPress={open}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Spotify: play or queue this song"
      >
        <MaterialCommunityIcons name="spotify" size={20} color={SPOTIFY_GREEN} />
      </TouchableOpacity>
      <Modal visible={!!anchor} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        {anchor && (
          <View style={[styles.pop, { top: anchor.y + anchor.height + POPOVER_GAP + statusBarOffset, left: popLeft }]}>
            <View style={[styles.arrow, { left: anchor.x + anchor.width / 2 - popLeft - 6 }]} />
            {status ? (
              <View style={styles.statusRow}>
                <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
                <Text style={styles.status}>{status}</Text>
                {sync.error && (
                  <TouchableOpacity onPress={sync.clearError} hitSlop={8} accessibilityRole="button" accessibilityLabel="Hide this">
                    <Ionicons name="close" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>
            ) : null}
            {!sync.isThisSong ? (
              <View style={styles.buttons}>
                <TouchableOpacity
                  style={styles.ghost}
                  onPress={() => void sync.queueSong()}
                  accessibilityRole="button"
                  accessibilityLabel={sync.queued ? 'Skip to this song in the Spotify queue' : 'Add this song to the Spotify queue'}
                >
                  <Ionicons name={sync.queued ? 'play-skip-forward' : 'list'} size={16} color={sync.queued ? SPOTIFY_GREEN : Colors.text} />
                  <Text style={styles.ghostText}>{sync.queued ? 'Play now' : 'Queue'}</Text>
                </TouchableOpacity>
                {!sync.queued && (
                  <TouchableOpacity
                    style={[styles.green, sync.startingSong && styles.disabled]}
                    onPress={() => {
                      close();
                      void sync.playSong();
                    }}
                    disabled={sync.startingSong}
                    accessibilityRole="button"
                    accessibilityLabel="Play this song on Spotify"
                  >
                    <Ionicons name="play" size={16} color="#06140b" />
                    <Text style={styles.greenText}>{sync.startingSong ? 'Starting...' : 'Play'}</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.buttons}>
                <TouchableOpacity style={styles.green} onPress={() => void sync.togglePlay()} accessibilityRole="button" accessibilityLabel={sync.isPlaying ? 'Pause' : 'Play'}>
                  <Ionicons name={sync.isPlaying ? 'pause' : 'play'} size={16} color="#06140b" />
                  <Text style={styles.greenText}>{sync.isPlaying ? 'Pause' : 'Play'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.ghost, sync.repeating && styles.ghostOn]}
                  onPress={() => void sync.toggleRepeat()}
                  accessibilityRole="button"
                  accessibilityLabel="On repeat"
                  accessibilityState={{ selected: sync.repeating }}
                >
                  <Ionicons name="infinite" size={16} color={sync.repeating ? '#000' : Colors.text} />
                  <Text style={[styles.ghostText, sync.repeating && { color: '#000' }]}>On repeat</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  iconActive: { borderColor: 'rgba(29,185,84,0.6)', backgroundColor: 'rgba(29,185,84,0.14)' },
  pop: {
    position: 'absolute',
    width: POPOVER_WIDTH,
    backgroundColor: Colors.surfaceLight,
    borderColor: '#3a3a58',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 15,
  },
  arrow: {
    position: 'absolute',
    top: -7,
    width: 12,
    height: 12,
    backgroundColor: Colors.surfaceLight,
    borderLeftWidth: 1,
    borderTopWidth: 1,
    borderColor: '#3a3a58',
    transform: [{ rotate: '45deg' }],
  },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  status: { flex: 1, fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  buttons: { flexDirection: 'row', gap: 8 },
  green: { flex: 1, height: 40, borderRadius: 12, backgroundColor: SPOTIFY_GREEN, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  greenText: { color: '#06140b', fontWeight: '800', fontSize: 14 },
  ghost: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ghostOn: { backgroundColor: SPOTIFY_GREEN, borderColor: SPOTIFY_GREEN },
  ghostText: { color: Colors.text, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.4 },
});
