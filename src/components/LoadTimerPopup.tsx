import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { loadSeconds, onLoadFinished, type LoadEntry } from '../utils/loadTimer';
import { Text } from './Text';

const SHOWN_MS = 4000;

/** Over every screen: how long the thing that just loaded took, when the loading timer is on. Tap or wait to close */
export default function LoadTimerPopup() {
  const [entry, setEntry] = useState<LoadEntry | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => onLoadFinished(setEntry), []);
  useEffect(() => {
    if (!entry) return;
    const timer = setTimeout(() => setEntry(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [entry]);
  if (!entry) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 76 }]}>
      <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(300)} style={styles.holder}>
        <TouchableOpacity style={styles.pill} onPress={() => setEntry(null)} accessibilityRole="button" accessibilityLabel="Close the loading time">
          <Text style={styles.text}>
            ⏱ {entry.label} loaded in <Text style={styles.time}>{loadSeconds(entry.ms)}</Text>
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  holder: { maxWidth: '100%' },
  pill: {
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 9,
    elevation: 6,
  },
  text: { fontSize: 14, color: Colors.text, textAlign: 'center' },
  time: { fontWeight: '700', color: Colors.primaryLight },
});
