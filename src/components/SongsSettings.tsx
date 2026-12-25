import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { ui } from '../constants/theme';
import BrowserExtension from './BrowserExtension';
import SpotifyConnect from './SpotifyConnect';

/** The sidebar's Songs tab (LYR-368): Spotify with its switches, and on web the browser extension */
export default function SongsSettings() {
  return (
    <>
      <View style={styles.card}>
        <SpotifyConnect />
      </View>
      {Platform.OS === 'web' && (
        <View style={styles.card}>
          <BrowserExtension />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // Little padding, so the rows fit the web sidebar at its narrowest
  card: { ...ui.card, padding: 10 },
});
