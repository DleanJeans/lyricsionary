import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { beforeSidebar } from '../navigation/sidebarGesture';
import { seekTarget, type MusicPlayback } from '../utils/musicSources';
import { sidewaysTouch } from '../utils/sidewaysTouch';
import { playbackProgressAt } from '../utils/syncedLyrics';

const TICK_MS = 1000;
/** A screen reader's step back or forth */
const STEP_MS = 10_000;
// The card around it opens the song on a click, which a drag on the web ends with
const noClick = Platform.OS === 'web' ? ({ onClick: (e: { stopPropagation(): void }) => e.stopPropagation() } as object) : {};

/** How far the song is, moved along between polls; tapped or dragged, it seeks (LYR-678) */
export default function SeekProgress({
  playback,
  color,
  style,
  trackStyle,
  onScrub,
  onSeek,
}: {
  playback: MusicPlayback;
  color: string;
  /** The area that takes the finger, taller than the bar */
  style: StyleProp<ViewStyle>;
  trackStyle?: StyleProp<ViewStyle>;
  /** Where the finger is while it drags, in ms; null when it's done */
  onScrub: (positionMs: number | null) => void;
  onSeek: (positionMs: number) => Promise<void>;
}) {
  const at = () => (playback.durationMs ? Math.min(1, playbackProgressAt(playback, Date.now()) / playback.durationMs) : 0);
  const value = useSharedValue(at());
  /** Where the finger put it, shown until the player has taken it */
  const [held, setHeld] = useState<number | null>(null);
  const width = useRef(1);
  useEffect(() => {
    if (held !== null) return;
    const move = () => {
      value.value = withTiming(at(), { duration: TICK_MS, easing: Easing.linear });
    };
    move();
    if (!playback.isPlaying) return;
    const timer = setInterval(move, TICK_MS);
    return () => clearInterval(timer);
  }, [playback, held]); // eslint-disable-line react-hooks/exhaustive-deps
  const fill = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));
  if (!playback.durationMs) return null;

  const hold = (x: number) => {
    const ms = seekTarget(x, width.current, playback.durationMs);
    setHeld(ms);
    onScrub(ms);
    value.value = ms / playback.durationMs;
  };
  const drop = () => {
    setHeld(null);
    onScrub(null);
  };
  const seek = (ms: number) => void onSeek(ms).finally(drop);
  const pan = beforeSidebar(
    Gesture.Pan()
      .runOnJS(true)
      // Up and down still scrolls the list
      .activeOffsetX([-4, 4])
      .failOffsetY([-12, 12])
      .onStart((e) => hold(e.x))
      .onUpdate((e) => hold(e.x))
      .onEnd((e, done) => (done ? seek(seekTarget(e.x, width.current, playback.durationMs)) : drop())),
  );
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e, done) => {
      if (!done) return;
      hold(e.x);
      seek(seekTarget(e.x, width.current, playback.durationMs));
    });
  const step = (e: AccessibilityActionEvent) => {
    const by = e.nativeEvent.actionName === 'increment' ? STEP_MS : -STEP_MS;
    seek(Math.max(0, Math.min(playback.durationMs, playbackProgressAt(playback, Date.now()) + by)));
  };

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)} touchAction="pan-y">
      <View
        style={[styles.area, style]}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        // Keeps the touch from the card around it
        onStartShouldSetResponder={() => true}
        {...noClick}
        {...sidewaysTouch}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Seek in the song"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={step}
      >
        <View style={[styles.track, trackStyle, held !== null && styles.held]} pointerEvents="none">
          <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  area: { justifyContent: 'center', ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : {}) },
  track: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  // Thicker under the finger
  held: { height: 8 },
  fill: { height: '100%' },
});
