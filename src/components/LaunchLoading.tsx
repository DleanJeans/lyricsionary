import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import {
  hideLaunchCover,
  launchCenterShift,
  launchCreepFraction,
  launchCurrentStep,
  launchFraction,
  launchStepExpectMs,
  shownAt,
  type BarRun,
  useLaunchProgress,
  type LaunchPhase,
} from '../navigation/launchLoading';

const BAR_WIDTH = 180;
const BAR_MOVE = Easing.out(Easing.quad);
const BAR_CREEP = Easing.out(Easing.cubic);
/** Where the bar is headed, kept outside the screen so a remount (Learn switching layout) carries on from it */
let barRun: BarRun = { from: 0, to: 0, creepTo: 0, start: 0, moveMs: 0, creepMs: 0 };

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
 *
 * LYR-177: the bar fills with the start's real steps (the update check, the download's own progress, the
 * review being built, the review on screen); within a step it creeps toward that step's end, never past it,
 * and never goes back. The content sits in the middle of the whole screen, not of the space below the
 * status bar.
 */
export default function LaunchLoading({ phase }: { phase: LaunchPhase }) {
  const reduce = useReduceMotion();
  const download = useDownloadProgress(phase.kind === 'downloading');
  const steps = useLaunchProgress();
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, bob]);

  // Where the bar is (the steps finished, and the download's own progress), and what it creeps to meanwhile.
  // Once the app is ready it fills, then the screen fades and goes.
  const ready = phase.kind === 'ready';
  const full = ready || phase.kind === 'restarting';
  const target = full ? 1 : launchFraction(steps, download !== undefined ? { step: 'update download', fraction: download } : undefined);
  const creepTo = full || download !== undefined ? target : launchCreepFraction(steps);
  const creepMs = launchStepExpectMs(launchCurrentStep(steps));
  const fill = useRef(new Animated.Value(shownAt(barRun, Date.now()))).current;
  const fade = useRef(new Animated.Value(1)).current;
  // Started in the same commit as the step that moved it, with where the bar is worked out here rather than
  // asked of the native side: a heavy step (the review being built) holds JavaScript up right after, and an
  // answer from the native side would only arrive once it's over, leaving the bar where it was (LYR-177)
  useLayoutEffect(() => {
    const now = Date.now();
    const from = shownAt(barRun, now);
    const to = Math.max(from, target);
    const creep = Math.max(to, creepTo);
    barRun = { from, to, creepTo: creep, start: now, moveMs: reduce ? 0 : ready ? 300 : 250, creepMs: reduce || creep === to ? 0 : creepMs * 2 };
    fill.setValue(from);
    const moves: Animated.CompositeAnimation[] = [
      Animated.timing(fill, { toValue: to, duration: barRun.moveMs, easing: BAR_MOVE, useNativeDriver: true }),
    ];
    if (barRun.creepMs) moves.push(Animated.timing(fill, { toValue: creep, duration: barRun.creepMs, easing: BAR_CREEP, useNativeDriver: true }));
    if (ready) moves.push(Animated.timing(fade, { toValue: 0, duration: reduce ? 0 : 200, delay: reduce ? 150 : 80, useNativeDriver: true }));
    const run = Animated.sequence(moves);
    run.start(({ finished }) => {
      if (finished && ready) hideLaunchCover();
    });
    return () => run.stop();
  }, [target, creepTo, creepMs, ready, reduce, fill, fade]);
  // If the fade's end never reports (the screen was redrawn meanwhile), the screen still goes
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(hideLaunchCover, 1200);
    return () => clearTimeout(timer);
  }, [ready]);

  // The middle of the whole screen: the box this covers starts below the status bar
  const screen = useSafeAreaFrame();
  const wrap = useRef<View>(null);
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  const [contentHeight, setContentHeight] = useState(0);
  const measure = useCallback(() => {
    wrap.current?.measureInWindow((_x, y, _w, height) => setBox(height ? { top: y, height } : { top: 0, height: 0 }));
  }, []);
  useEffect(measure, [measure, screen.height, screen.y]);
  // Shown at its place from the first frame; if the measure never answers, shown where it is
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 200);
    return () => clearTimeout(timer);
  }, []);
  const shift = box && box.height ? launchCenterShift(box, { top: screen.y, height: screen.height }, contentHeight) : 0;
  const placed = (!!box && contentHeight > 0) || waited;

  const { title, detail } = launchTitle(phase);
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  const fillX = fill.interpolate({ inputRange: [0, 1], outputRange: [-BAR_WIDTH, 0], extrapolate: 'clamp' });

  return (
    <Animated.View style={[styles.fadeBox, { opacity: fade }]}>
    <View
      ref={wrap}
      onLayout={measure}
      style={styles.wrap}
      accessibilityRole="progressbar"
      accessibilityLabel={[title, detail].filter(Boolean).join('. ')}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
      accessibilityLiveRegion="polite"
    >
      <View
        style={[styles.content, { opacity: placed ? 1 : 0, transform: [{ translateY: shift }] }]}
        onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}
      >
        <Animated.View style={{ transform: [{ translateY }] }}>
          <LyricMark />
        </Animated.View>
        <View style={styles.texts}>
          <Text style={styles.title} numberOfLines={2}>{title}</Text>
          {detail ? <Text style={styles.detail} numberOfLines={2}>{detail}</Text> : null}
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { transform: [{ translateX: fillX }] }]} />
        </View>
      </View>
    </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fadeBox: { flex: 1 },
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, backgroundColor: Colors.background },
  content: { alignSelf: 'stretch', alignItems: 'center', gap: 22 },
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
  fill: { width: BAR_WIDTH, height: 4, borderRadius: 2, backgroundColor: Colors.primaryLight },
});
