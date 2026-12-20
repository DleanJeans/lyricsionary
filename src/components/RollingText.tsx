import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollViewOffset,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ROLL, nextRollDelay, rollGlideMs, rollOverflow } from '../utils/rolling';

// Opacity steps of the fade, outside edge first (no gradient library in the app)
const FADE_STEPS = [1, 0.82, 0.62, 0.42, 0.24, 0.1];

interface RollingTextProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Space between the pieces (word, IPA, chips) */
  gap?: number;
  /** Rounds to the end and back when it shows; Infinity keeps rolling */
  rounds?: number;
  /** The background behind the text, for the fade on a side with hidden text; null for no fade */
  fadeColor?: string | null;
  /** Told when a tap stops it so it can be dragged (e.g. to pause the card's swipe to delete), and when that ends */
  onHeldChange?: (held: boolean) => void;
}

/**
 * LYR-178: one line of text (a word and its IPA) that is never cut with "…". When it's wider than its room it
 * rolls to the end and back (ROLL in utils/rolling: twice, then it rests at the start), with a fade on the
 * side that has hidden text. A tap while it rolls stops it there, without passing the tap on, and from then on
 * it can be dragged back and forth. With reduce motion on it doesn't roll: the pieces wrap onto more lines.
 * The move runs on the UI thread.
 */
export default function RollingText({ children, style, gap = 8, rounds = ROLL.rounds, fadeColor = null, onHeldChange }: RollingTextProps) {
  const reduceMotion = useReducedMotion();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollViewOffset(ref);
  const x = useSharedValue(0);
  const driving = useSharedValue(false);
  const overShared = useSharedValue(0);
  const [room, setRoom] = useState(0);
  const [content, setContent] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [held, setHeld] = useState(false);
  const over = rollOverflow(room, content);
  const heldChange = useRef(onHeldChange);
  heldChange.current = onHeldChange;

  useEffect(() => {
    overShared.value = over;
  }, [over, overShared]);

  useAnimatedReaction(
    () => (driving.value ? x.value : -1),
    (now) => {
      if (now >= 0) scrollTo(ref, now, 0, false);
    }
  );

  useEffect(() => {
    if (!over || held || reduceMotion) return;
    const glide = rollGlideMs(over);
    const ease = Easing.inOut(Easing.ease);
    const stop = () => setRolling(false);
    x.value = 0;
    driving.value = true;
    setRolling(true);
    x.value = withDelay(
      nextRollDelay(Date.now()),
      withRepeat(
        withSequence(
          withTiming(over, { duration: glide, easing: ease }),
          withTiming(over, { duration: ROLL.restMs }),
          withTiming(0, { duration: glide, easing: ease }),
          withTiming(0, { duration: ROLL.restMs })
        ),
        Number.isFinite(rounds) ? rounds : -1,
        false,
        (finished) => {
          'worklet';
          if (finished) scheduleOnRN(stop);
        }
      )
    );
    return () => {
      cancelAnimation(x);
      driving.value = false;
    };
  }, [over, held, reduceMotion, rounds, x, driving]);

  // Let go of a held card's swipe when this goes away
  useEffect(() => () => {
    if (held) heldChange.current?.(false);
  }, [held]);

  const hold = () => {
    cancelAnimation(x);
    driving.value = false;
    setRolling(false);
    setHeld(true);
    heldChange.current?.(true);
  };

  const position = () => {
    'worklet';
    return driving.value ? x.value : offset.value;
  };
  const leftFade = useAnimatedStyle(() => ({ opacity: overShared.value > 0 && position() > 1 ? 1 : 0 }));
  const rightFade = useAnimatedStyle(() => ({ opacity: overShared.value > 0 && position() < overShared.value - 1 ? 1 : 0 }));

  if (reduceMotion) {
    return <View style={[styles.wrap, { columnGap: gap }, style]}>{children}</View>;
  }

  return (
    <View style={[styles.box, style]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <Animated.ScrollView
        ref={ref}
        horizontal
        scrollEnabled={held}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        onContentSizeChange={(w) => setContent(w)}
      >
        {/* Takes a tap only while rolling, so a tap on a resting or held word still opens it */}
        <Pressable
          disabled={!rolling}
          onPress={hold}
          style={[styles.content, { gap }]}
          accessibilityRole={rolling ? 'button' : undefined}
          accessibilityHint={rolling ? 'Stops the scrolling text' : undefined}
        >
          {children}
        </Pressable>
      </Animated.ScrollView>
      {!!fadeColor && over > 0 && (
        <>
          <Animated.View pointerEvents="none" style={[styles.fade, styles.fadeLeft, leftFade]}>
            {FADE_STEPS.map((o) => <View key={o} style={[styles.fadeStep, { backgroundColor: fadeColor, opacity: o }]} />)}
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.fade, styles.fadeRight, rightFade]}>
            {FADE_STEPS.map((o) => <View key={o} style={[styles.fadeStep, { backgroundColor: fadeColor, opacity: o }]} />)}
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Its text's width, down to the room it has (not `flex: 0`: on web that makes the width 0)
  box: { flexDirection: 'row', flexGrow: 0, flexShrink: 1, flexBasis: 'auto', minWidth: 0, overflow: 'hidden' },
  scroll: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  content: { flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', flexShrink: 1, minWidth: 0 },
  fade: { position: 'absolute', top: 0, bottom: 0, width: ROLL.fadeWidth, flexDirection: 'row' },
  fadeLeft: { left: 0 },
  // The right fade's steps run from the inside out
  fadeRight: { right: 0, flexDirection: 'row-reverse' },
  fadeStep: { flex: 1 },
});
