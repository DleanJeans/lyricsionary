import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { spotifyMenuStatus } from '../utils/spotifyMenu';
import Popover, { usePopover } from './Popover';
import SpotifyButton from './SpotifyButton';
import { Text } from './Text';

/**
 * Learn's Song tab, at the right end of the song/artist row: a Spotify icon that opens a dropdown with
 * Play and Queue (or Pause and On repeat once Spotify plays a song with no synced lyrics) and a line
 * saying why the full controls aren't there.
 */
export default function SpotifyMenu({ sync }: { sync: SpotifyLyricsSync }) {
  const { ref, anchor, open, close } = usePopover();
  const status = spotifyMenuStatus(sync);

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
        <MaterialCommunityIcons name="spotify" size={20} color={Colors.spotify} />
      </TouchableOpacity>
      <Popover anchor={anchor} onClose={close}>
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
        <View style={styles.buttons}>
          {!sync.isThisSong ? (
            <>
              <SpotifyButton
                outline
                icon={sync.queued ? 'play-skip-forward' : 'list'}
                iconColor={sync.queued ? Colors.spotify : undefined}
                label={sync.queued ? 'Play now' : 'Queue'}
                accessibilityLabel={sync.queued ? 'Skip to this song in the Spotify queue' : 'Add this song to the Spotify queue'}
                onPress={() => void sync.queueSong()}
              />
              {!sync.queued && (
                <SpotifyButton
                  icon="play"
                  label={sync.startingSong ? 'Starting...' : 'Play'}
                  accessibilityLabel="Play this song on Spotify"
                  disabled={sync.startingSong}
                  onPress={() => {
                    close();
                    void sync.playSong();
                  }}
                />
              )}
            </>
          ) : (
            <>
              <SpotifyButton icon={sync.isPlaying ? 'pause' : 'play'} label={sync.isPlaying ? 'Pause' : 'Play'} onPress={() => void sync.togglePlay()} />
              <SpotifyButton outline icon="infinite" label="On repeat" selected={!!sync.repeating} onPress={() => void sync.toggleRepeat()} />
            </>
          )}
        </View>
      </Popover>
    </>
  );
}

const styles = StyleSheet.create({
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  iconActive: { borderColor: 'rgba(29,185,84,0.6)', backgroundColor: 'rgba(29,185,84,0.14)' },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  status: { flex: 1, fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  buttons: { flexDirection: 'row', gap: 8 },
});
