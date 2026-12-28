import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  clamp,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ROLL, nextRollDelay, rollGlideMs, rollOverflow } from '../utils/rolling';
import { sidewaysTouch } from '../utils/sidewaysTouch';

// Opacity steps of the fade, outside edge first (no gradient library in the app)
const FADE_STEPS = [1, 0.82, 0.62, 0.42, 0.24, 0.1];

/** A drag of this many pixels sideways on the text scrolls it, before a row's swipe (10) can start */
const DRAG_START = 5;

interface RollingTextProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Space between the pieces (word, IPA, chips) */
  gap?: number;
  /** Rounds to the end and back when it shows; Infinity keeps rolling */
  rounds?: number;
  /** The background behind the text, for the fade on a side with hidden text; null for no fade */
  fadeColor?: string | null;
  /**
   * Set to the text's drag, so a swipe around it (a Words card's swipe to delete) can wait for it:
   * pass the same ref as the swipe's waitFor
   */
  dragRef?: React.MutableRefObject<GestureType | undefined>;
}

/**
 * LYR-178: one line of text (a word and its IPA) that is never cut with "…". When it's wider than its room it
 * rolls to the end and back (ROLL in utils/rolling: twice, then it rests at the start), with a fade on the
 * side that has hidden text. A tap while it rolls stops it there, without passing the tap on. A drag sideways
 * on it scrolls it back and forth at any time (and stops the roll); a row's swipe waits for that drag via
 * dragRef. With reduce motion on it doesn't roll: the pieces wrap onto more lines. Rolling and dragging run on
 * the UI thread.
 */
export default function RollingText({ children, style, gap = 8, rounds = ROLL.rounds, fadeColor = null, dragRef }: RollingTextProps) {
  const reduceMotion = useReducedMotion();
  const ref = useAnimatedRef<Animated.ScrollView>();
  // Where the text is scrolled to; the scroll view itself is only moved from here, never by hand
  const x = useSharedValue(0);
  const dragFrom = useSharedValue(0);
  const overShared = useSharedValue(0);
  const [room, setRoom] = useState(0);
  const [content, setContent] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [held, setHeld] = useState(false);
  const over = rollOverflow(room, content);

  useEffect(() => {
    overShared.value = over;
  }, [over, overShared]);

  useAnimatedReaction(
    () => x.value,
    (now) => {
      scrollTo(ref, now, 0, false);
    }
  );

  useEffect(() => {
    if (!over || held || reduceMotion) return;
    const glide = rollGlideMs(over);
    const ease = Easing.inOut(Easing.ease);
    const stop = () => setRolling(false);
    x.value = 0;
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
    return () => cancelAnimation(x);
  }, [over, held, reduceMotion, rounds, x]);

  // Stops the roll where it is; the text stays put until it's dragged
  const hold = () => {
    cancelAnimation(x);
    setRolling(false);
    setHeld(true);
  };

  const drag = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(over > 0 && !reduceMotion)
      .activeOffsetX([-DRAG_START, DRAG_START])
      .failOffsetY([-12, 12])
      .onStart(() => {
        cancelAnimation(x);
        dragFrom.value = x.value;
        scheduleOnRN(hold);
      })
      .onUpdate((e) => {
        x.value = clamp(dragFrom.value - e.translationX, 0, overShared.value);
      })
      .onEnd((e) => {
        x.value = withDecay({ velocity: -e.velocityX, clamp: [0, overShared.value] });
      });
    return dragRef ? pan.withRef(dragRef) : pan;
    // hold only sets state; a new one each render needn't rebuild the gesture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, reduceMotion, dragRef, x, dragFrom, overShared]);

  const leftFade = useAnimatedStyle(() => ({ opacity: overShared.value > 0 && x.value > 1 ? 1 : 0 }));
  const rightFade = useAnimatedStyle(() => ({ opacity: overShared.value > 0 && x.value < overShared.value - 1 ? 1 : 0 }));

  if (reduceMotion) {
    return <View style={[styles.wrap, { columnGap: gap }, style]}>{children}</View>;
  }

  return (
    <GestureDetector gesture={drag}>
      <View style={[styles.box, style]} {...(over > 0 ? sidewaysTouch : {})} collapsable={false} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        <Animated.ScrollView
          ref={ref}
          horizontal
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          onContentSizeChange={(w) => setContent(w)}
        >
          {/* Takes a tap only while rolling, so a tap on a resting or stopped word still opens it */}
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
    </GestureDetector>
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
