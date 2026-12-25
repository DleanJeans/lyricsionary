import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, Tint } from '../constants/theme';
import { getQuizSongStatus, setQuizSongStatus } from '../services/quizSongStatus';
import { getLyricsDuration } from '../services/syncedLyrics';
import { pauseYouTube, playSongOnYouTube, useYouTubePicker } from '../services/youtubePlayer';
import { searchYouTube, youTubeSearchUrl, type YouTubeVideo } from '../services/youtubeSearch';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { isSameTrack } from '../utils/syncedLyrics';
import { clockTime, sameLength, youTubeVideoId } from '../utils/youtube';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import { Text, TextInput } from './Text';

/** Pick a video: once per song, saved with it (LYR-164). Shown over Learn when useYouTubePicker has a song */
export default function YouTubePicker() {
  const songId = useYouTubePicker((s) => s.songId);
  const song = useStore((s) => (songId ? s.songs.find((x) => x.id === songId) : undefined));
  return song ? <Picker key={song.id} song={song} /> : null;
}

function Picker({ song }: { song: Song }) {
  const close = useYouTubePicker((s) => s.close);
  const updateSong = useStore((s) => s.updateSong);
  /** Undefined while searching, null when YouTube can't be searched from here */
  const [videos, setVideos] = useState<YouTubeVideo[] | null | undefined>(undefined);
  const [lyricsMs, setLyricsMs] = useState<number | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The dialog covers the video, which mustn't play out of sight
    void pauseYouTube().catch(() => {});
    let gone = false;
    void searchYouTube(song).then((found) => !gone && setVideos(found));
    void getLyricsDuration(song).then((ms) => !gone && setLyricsMs(ms));
    return () => {
      gone = true;
    };
  }, [song.id]);

  const use = async (videoId: string, title?: string) => {
    // Another video starts the song at another moment, so the timing starts over
    if (song.youtube?.videoId !== videoId) await updateSong(song.id, { youtube: { videoId, title } });
    close();
    await playSongOnYouTube(useStore.getState().songs, song.songName, song.artistName ?? '').catch(() => {});
    // Picked from the quiz's "Can't play" pill
    const quiz = getQuizSongStatus();
    if (quiz && quiz.state !== 'playing' && isSameTrack(song.songName, song.artistName ?? '', quiz.songName, quiz.artistName)) setQuizSongStatus({ ...quiz, state: 'playing' });
  };

  const useLink = () => {
    const id = youTubeVideoId(link);
    if (id) void use(id);
    else setError("That isn't a link to a YouTube video.");
  };

  return (
    <Dialog
      visible
      title="Pick a video"
      onClose={close}
      closeButton
      atTop
      scroll
      footer={<DialogButtons onCancel={close} confirmText="Use video" onConfirm={useLink} disabled={!link.trim()} />}
    >
      <Text style={dialogStyles.message}>You pick once. It is saved with the song.</Text>
      {videos === undefined && <ActivityIndicator color={Colors.primaryLight} />}
      {videos?.map((video) => {
        const fits = sameLength(video.durationMs, lyricsMs);
        return (
          <TouchableOpacity
            key={video.id}
            style={[styles.video, fits && styles.videoFits]}
            onPress={() => void use(video.id, video.title)}
            accessibilityRole="button"
            accessibilityLabel={`${video.title}, ${video.channel}, ${clockTime(video.durationMs)}`}
          >
            <Image source={{ uri: video.thumbnail }} style={styles.thumbnail} />
            <View style={styles.about}>
              <Text style={styles.videoTitle}>{video.title}</Text>
              <Text style={styles.channel}>{`${video.channel} · ${clockTime(video.durationMs)}`}</Text>
              {fits && <Text style={styles.fits}>Same length as the lyrics</Text>}
            </View>
          </TouchableOpacity>
        );
      })}
      {videos !== undefined && !videos?.length && (
        <>
          <Text style={dialogStyles.hint}>
            {videos ? 'No video found for this song. Look for it on YouTube, copy its link and paste it here.' : 'Look for the song on YouTube, copy the link of its video and paste it here.'}
          </Text>
          <TouchableOpacity style={styles.search} onPress={() => void Linking.openURL(youTubeSearchUrl(song))} accessibilityRole="link">
            <Text style={styles.searchText}>Search on YouTube</Text>
          </TouchableOpacity>
        </>
      )}
      <Text style={dialogStyles.label}>{videos?.length ? 'Or paste a YouTube link' : 'YouTube link'}</Text>
      <TextInput
        style={dialogStyles.input}
        value={link}
        onChangeText={(text) => {
          setLink(text);
          setError(null);
        }}
        onSubmitEditing={useLink}
        placeholder="https://youtu.be/..."
        placeholderTextColor={Colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
        accessibilityLabel="YouTube link"
      />
      {error && <Text style={styles.error}>{error}</Text>}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  video: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: Colors.border },
  videoFits: { backgroundColor: Tint.selected, borderColor: Colors.primary },
  thumbnail: { width: 112, aspectRatio: 16 / 9, borderRadius: 8, backgroundColor: Colors.surfaceLight },
  about: { flex: 1, gap: 2 },
  videoTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  channel: { fontSize: 12, color: Colors.textSecondary },
  fits: { fontSize: 12, fontWeight: '700', color: Colors.success },
  search: { alignItems: 'center', paddingVertical: 11, borderRadius: Radius.button, borderWidth: 1, borderColor: Colors.primaryLight },
  searchText: { fontSize: 14, fontWeight: '700', color: Colors.primaryLight },
  error: { fontSize: 13, color: Colors.danger },
});
