import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { playingOn } from '../utils/musicSources';
import { spotifyMenuStatus } from '../utils/spotifyMenu';
import MusicSourceIcon, { musicAccent } from './MusicSourceIcon';
import Popover, { usePopover } from './Popover';
import SingingStart from './SingingStart';
import SpotifyButton from './SpotifyButton';
import { Text } from './Text';

/**
 * Learn's Song tab, at the right end of the song/artist row: the icon of what plays songs, that opens a dropdown with
 * Play and Queue (or Pause and On repeat once it plays a song with no synced lyrics) and a line
 * saying why the full controls aren't there.
 */
export default function SpotifyMenu({
  sync,
  follow,
  onToggleFollow,
  onShowControls,
  onListenTest,
}: {
  sync: SpotifyLyricsSync;
  /** Auto-scroll is on */
  follow: boolean;
  onToggleFollow: () => void;
  onShowControls?: () => void;
  /** Opens the trial of syncing the song by listening (LYR-663) */
  onListenTest?: () => void;
}) {
  const { ref, anchor, open, close } = usePopover();
  const { source } = sync;
  const accent = musicAccent(source.id);
  const status = spotifyMenuStatus(sync, playingOn(source, sync.appName), follow && !!sync.songFractionAt);

  return (
    <>
      <TouchableOpacity
        {...shortcut('M')}
        ref={ref}
        style={[styles.icon, sync.isThisSong && { borderColor: `${accent}99`, backgroundColor: `${accent}24` }]}
        onPress={onShowControls ?? open}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={onShowControls ? 'Show the music controls' : `${source.name}: play ${source.queue ? 'or queue ' : ''}this song`}
      >
        <MusicSourceIcon source={source.id} size={20} />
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
              {source.queue && <SpotifyButton
                outline
                icon={sync.queued ? 'play-skip-forward' : 'list'}
                iconColor={sync.queued ? accent : undefined}
                label={sync.queued ? 'Play now' : 'Queue'}
                accessibilityLabel={sync.queued ? 'Skip to this song in the Spotify queue' : 'Add this song to the Spotify queue'}
                onPress={() => void sync.queueSong()}
              />}
              {!sync.queued && (
                <SpotifyButton
                  icon="play"
                  label={sync.startingSong ? 'Starting...' : 'Play'}
                  accessibilityLabel={`Play this song on ${source.name}`}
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
              {source.repeat && <SpotifyButton outline icon="infinite" label="On repeat" selected={!!sync.repeating} onPress={() => void sync.toggleRepeat()} />}
            </>
          )}
        </View>
        {/* The controls bar has this pill; with no synced lyrics there's no bar (LYR-662) */}
        {sync.isThisSong && sync.timings === 'none' && (
          <View style={styles.buttons}>
            <SpotifyButton outline icon={follow ? 'locate' : 'locate-outline'} label="Auto-scroll" selected={follow} onPress={onToggleFollow} />
          </View>
        )}
        {sync.isThisSong && sync.timings === 'none' && <SingingStart value={sync.singingStart} onChange={sync.setSingingStart} positionAt={sync.positionAt} />}
        {onListenTest && (
          <View style={styles.buttons}>
            <SpotifyButton
              outline
              icon="mic-outline"
              label="Sync by listening (test)"
              onPress={() => {
                close();
                onListenTest();
              }}
            />
          </View>
        )}
      </Popover>
    </>
  );
}

const styles = StyleSheet.create({
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  status: { flex: 1, fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  buttons: { flexDirection: 'row', gap: 8 },
});
