import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import * as Updates from 'expo-updates';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import type { LaunchPhase } from '../navigation/launchLoading';

const BAR_WIDTH = 180;

/** The app's mark: lyric lines with one word picked out, as on the icon */
function LyricMark() {
  return (
    <View style={styles.mark} accessible={false}>
      <View style={styles.markRow}>
        <View style={[styles.markLine, { flex: 1 }]} />
        <View style={[styles.markLine, { width: 14 }]} />
      </View>
      <View style={[styles.markRow, { alignItems: 'center' }]}>
        <View style={[styles.markLine, { width: 10 }]} />
        <View style={styles.markWord} />
      </View>
      <View style={styles.markRow}>
        <View style={[styles.markLine, { width: 20 }]} />
        <View style={[styles.markLine, { flex: 1 }]} />
      </View>
    </View>
  );
}

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => live && setReduce(on)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** Download progress from expo-updates (0 to 1), or undefined while there's none; web never downloads one */
const useDownloadProgress: (on: boolean) => number | undefined =
  Platform.OS === 'web'
    ? () => undefined
    : (on) => {
        const { downloadProgress } = Updates.useUpdates();
        return on && typeof downloadProgress === 'number' && downloadProgress > 0 ? downloadProgress : undefined;
      };

export function launchTitle(phase: LaunchPhase): { title: string; detail?: string } {
  switch (phase.kind) {
    case 'checking':
      return { title: 'Checking for updates', detail: 'Just a second' };
    case 'downloading':
      return { title: 'Downloading an update', detail: "The app restarts when it's done" };
    case 'restarting':
      return { title: 'Restarting with the new version', detail: 'Back in a second' };
    case 'preparing':
      return { title: phase.title, detail: phase.detail };
    default:
      return { title: '' };
  }
}

/**
 * The loading screen Learn shows while the app starts (LYR-158), in place of an empty screen: the update
 * check first, then what's opening (the review with its due words, the song, ...). Animations run on the
 * native side, so they keep moving while the review is being built.
 */
export default function LaunchLoading({ phase }: { phase: LaunchPhase }) {
  const reduce = useReduceMotion();
  const progress = useDownloadProgress(phase.kind === 'downloading');
  const sweep = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loops = [
      Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true })),
      Animated.loop(
        Animated.sequence([
          Animated.timing(bob, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(bob, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ])
      ),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduce, sweep, bob]);

  const { title, detail } = launchTitle(phase);
  const full = phase.kind === 'restarting';
  const determinate = full || progress !== undefined;
  const translateX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-BAR_WIDTH * 0.4, BAR_WIDTH] });
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });

  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={[title, detail].filter(Boolean).join('. ')} accessibilityLiveRegion="polite">
      <Animated.View style={{ transform: [{ translateY }] }}>
        <LyricMark />
      </Animated.View>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        {detail ? <Text style={styles.detail} numberOfLines={2}>{detail}</Text> : null}
      </View>
      <View style={styles.track}>
        {determinate ? (
          <View style={[styles.fill, { width: `${Math.round((full ? 1 : progress!) * 100)}%` }]} />
        ) : (
          <Animated.View style={[styles.fill, styles.sweep, { transform: [{ translateX }] }, reduce && { transform: [] }]} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: 40, backgroundColor: Colors.background },
  mark: {
    width: 84,
    height: 84,
    borderRadius: 22,
    backgroundColor: '#1E1C38',
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 16,
  },
  markRow: { flexDirection: 'row', gap: 5 },
  markLine: { height: 7, borderRadius: 4, backgroundColor: '#3A3A5C' },
  markWord: { flex: 1, height: 16, borderRadius: 5, backgroundColor: Colors.primary },
  texts: { alignItems: 'center', gap: 6 },
  title: { fontSize: 22, fontWeight: '700', color: Colors.text, textAlign: 'center' },
  detail: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center' },
  track: { width: BAR_WIDTH, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: Colors.primaryLight },
  sweep: { width: BAR_WIDTH * 0.4 },
});
