import React from 'react';
import { Platform } from 'react-native';
import { navigationRef } from '../navigation/navigationRef';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { isQuizSongLocked } from '../utils/quizSongLock';
import SpotifyNowPlaying from './SpotifyNowPlaying';

const show = (screen: 'Learn' | 'Editor', params: object) => {
  if (navigationRef.isReady()) (navigationRef as any).navigate('Tabs', { screen, params });
};

/** The web sidebar's Spotify bar, above Check updates and Reload. Phones keep it above the songs */
export default function SidebarSpotify({ compact, paused, onLeave }: { compact?: boolean; paused?: boolean; onLeave?: () => void }) {
  if (Platform.OS !== 'web') return null;
  const openSong = (song: Song) => {
    // The song of the quiz question being asked stays shut until it's answered
    if (isQuizSongLocked(song.id)) return;
    const { setCurrentSongId, trackSongOpen } = useStore.getState();
    setCurrentSongId(song.id);
    void trackSongOpen(song.id);
    onLeave?.();
    show('Learn', { songId: song.id, focus: undefined, fillIn: false, openKey: Date.now() });
  };
  return (
    <SpotifyNowPlaying
      inSidebar
      compact={compact}
      paused={paused}
      onOpen={openSong}
      onFetch={(songName, artistName) => {
        onLeave?.();
        show('Editor', { autoFetchSong: { songName, artistName } });
      }}
    />
  );
}
