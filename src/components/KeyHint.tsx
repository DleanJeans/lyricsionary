import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { showsKeyHints } from '../hooks/useReplayKeys';
import { Text } from './Text';

/** A small key cap on a button, naming the key that presses it (web with a mouse or trackpad) */
export default function KeyHint({ label }: { label: string }) {
  if (!showsKeyHints()) return null;
  return (
    <View style={styles.cap} aria-hidden>
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cap: { borderWidth: 1, borderColor: Colors.border, borderRadius: 4, paddingHorizontal: 5, backgroundColor: Colors.background },
  text: { fontSize: 11, lineHeight: 15, color: Colors.textSecondary },
});
