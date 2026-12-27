import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { searchItunesCovers, searchSpotifyCovers } from '../services/coverSearch';
import { isSpotifyConnected, searchSpotifyForSong, spotifyErrorMessage } from '../services/spotify';
import type { CoverArt, Song } from '../types';
import type { CoverOption } from '../utils/songCover';
import ActionSheet, { SheetAction } from './ActionSheet';
import SongCoverArt from './SongCoverArt';
import { TabSwitch } from './TabSwitch';
import { Text } from './Text';

type Service = CoverArt['source'];

interface Props {
  song: Song;
  /** The cover it shows now, marked in the list */
  current: CoverArt | null | undefined;
  onPick: (pick: CoverArt | 'none') => void;
  onClose: () => void;
}

/** Change cover: what Spotify or iTunes has under the song's name, one service at a time so their art is never side by side */
export default function SongCoverSheet({ song, current, onPick, onClose }: Props) {
  const { height } = useWindowDimensions();
  const [spotify, setSpotify] = useState<boolean | null>(null);
  const [service, setService] = useState<Service>('spotify');
  const [found, setFound] = useState<Partial<Record<Service, CoverOption[] | string>>>({});
  const query = `${song.songName} ${song.artistName ?? ''}`.trim();

  useEffect(() => {
    void isSpotifyConnected()
      .catch(() => false)
      .then((connected) => {
        setSpotify(connected);
        if (!connected) setService('itunes');
      });
  }, []);

  const results = found[service];
  useEffect(() => {
    if (spotify === null || (service === 'spotify' && !spotify) || found[service] !== undefined) return;
    const keep = (value: CoverOption[] | string) => setFound((f) => ({ ...f, [service]: value }));
    (service === 'spotify' ? searchSpotifyCovers : searchItunesCovers)(query).then(keep, (e) =>
      keep(service === 'spotify' ? spotifyErrorMessage(e) : "iTunes didn't respond. Try again in a moment."),
    );
  }, [spotify, service]); // eslint-disable-line react-hooks/exhaustive-deps

  const openService = () => {
    if (service === 'spotify') void searchSpotifyForSong(song.songName, song.artistName ?? '');
    else void Linking.openURL(`https://music.apple.com/search?term=${encodeURIComponent(query)}`).catch(() => {});
  };

  return (
    <ActionSheet visible onClose={onClose} head={<Text style={styles.title}>{`Cover for ${song.songName}`}</Text>}>
      {spotify && (
        <TabSwitch
          fill
          options={[{ key: 'spotify', label: 'Spotify' }, { key: 'itunes', label: 'iTunes' }]}
          selected={service}
          onSelect={setService}
        />
      )}
      <ScrollView style={{ maxHeight: height * 0.45 }}>
        {results === undefined ? (
          <ActivityIndicator color={Colors.primary} style={styles.message} />
        ) : typeof results === 'string' ? (
          <Text style={styles.message}>{results}</Text>
        ) : results.length === 0 ? (
          <Text style={styles.message}>Nothing found under this name.</Text>
        ) : (
          results.map((option, i) => {
            const on = option.url === current?.url;
            return (
              <TouchableOpacity
                key={`${option.link}-${i}`}
                style={[styles.option, on && styles.optionOn]}
                onPress={() => onPick({ url: option.url, link: option.link, source: option.source })}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${option.title}, ${option.artist}, ${option.album}`}
              >
                <SongCoverArt art={option} size={52} />
                <View style={styles.about}>
                  <Text style={styles.name}>{option.title}</Text>
                  <Text style={styles.album}>{[option.artist, option.album].filter(Boolean).join(' · ')}</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
      <TouchableOpacity style={styles.service} onPress={openService} accessibilityRole="link">
        {service === 'spotify' && <MaterialCommunityIcons name="spotify" size={21} color={Colors.spotify} />}
        <Text style={styles.album}>{service === 'spotify' ? 'Open Spotify' : 'Open iTunes'}</Text>
      </TouchableOpacity>
      <SheetAction icon="close-circle-outline" label="No cover" onPress={() => onPick('none')} />
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '600', color: Colors.text },
  message: { padding: 16, fontSize: 14, color: Colors.textSecondary },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  optionOn: { borderColor: Colors.primary, backgroundColor: Colors.surface },
  about: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: '600', color: Colors.text },
  album: { fontSize: 13, color: Colors.textSecondary },
  service: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6 },
});
