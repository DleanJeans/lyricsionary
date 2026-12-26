import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { isStillBelow, pointsBelow } from '../utils/moreBelow';
import { Text } from './Text';

const BOB_MS = 650;
const BOB_PX = 6;

/** Layout animations (the options growing, the cards popping in) are over by then */
const SETTLE_MS = 700;

/** An element of the scroll view that may start under its bottom edge; `points` for a bonus Speaking quiz */
type Mark = { node: View; points?: number };

/** Lets the elements inside the scroll view say where they are (LYR-400, LYR-409) */
const BelowContext = createContext<{ add: (mark: Mark) => () => void; locate: () => void } | null>(null);

/**
 * For an element's own View: the arrow shows only while an element marked with this is wholly off screen.
 * With `points`, for the Speaking quiz's box, the arrow then widens into a pill naming them.
 */
export function useBelowMark(points?: number) {
  const scroll = useContext(BelowContext);
  const remove = useRef<(() => void) | undefined>(undefined);
  const ref = useCallback(
    (node: View | null) => {
      remove.current?.();
      remove.current = node ? scroll?.add({ node, points }) : undefined;
    },
    [scroll, points],
  );
  return { ref, onLayout: scroll?.locate, collapsable: false };
}

/** Marks the element it's put in, at its top. Any element that can be the last one in a MoreBelowScroll needs it. */
export function BelowMark() {
  return <View {...useBelowMark()} style={styles.mark} pointerEvents="none" />;
}

/** The circled down arrow, floating up and down; a pill when it points at a bonus Speaking quiz */
function FloatingArrow({ bonus, onPress }: { bonus: number | null; onPress: () => void }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withRepeat(withTiming(-BOB_PX, { duration: BOB_MS, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [lift]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.spot} pointerEvents="box-none">
      <Animated.View style={bob}>
        <Animated.View layout={LinearTransition.duration(200)}>
          <TouchableOpacity
            style={[styles.circle, bonus !== null && styles.pill]}
            onPress={onPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={bonus !== null ? `Say it below for ${bonus} Speaking points, scroll to it` : 'More below, scroll down'}
          >
            {bonus !== null ? (
              <>
                <Ionicons name="mic-outline" size={18} color={Colors.primaryLight} />
                <Text style={styles.pillText}>Say it</Text>
                <Text style={styles.pillPoints}>+{bonus}</Text>
              </>
            ) : null}
            <Ionicons name="arrow-down" size={bonus !== null ? 18 : 20} color={Colors.primaryLight} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

type Props = ScrollViewProps & {
  /** Whether to point at what's below; the arrow still shows only while an element is wholly below */
  arrow: boolean;
  wrapStyle?: StyleProp<ViewStyle>;
};

/** A ScrollView with a floating arrow over its bottom edge while an element is still wholly below it (LYR-399, LYR-409) */
export default function MoreBelowScroll({ arrow, wrapStyle, children, ...props }: Props) {
  const scroll = useRef<ScrollView>(null);
  const sizes = useRef({ offset: 0, viewport: 0, content: 0 });
  // Each marked element's top in the content, once measured; scrolling doesn't change it
  const marks = useRef(new Map<Mark, number | undefined>());
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [bonus, setBonus] = useState<number | null>(null);
  const check = useCallback(() => {
    const placed = [...marks.current].filter((m): m is [Mark, number] => m[1] !== undefined);
    setMore(pointsBelow(placed.map(([, top]) => top), sizes.current));
    setBonus(placed.find(([mark, top]) => mark.points !== undefined && isStillBelow(top, sizes.current))?.[0].points ?? null);
  }, []);
  const place = useCallback(() => {
    const content = (scroll.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
    if (!content) return;
    for (const mark of marks.current.keys()) {
      mark.node.measureLayout(content, (_x, top) => {
        if (!marks.current.has(mark)) return;
        marks.current.set(mark, top);
        check();
      });
    }
  }, [check]);
  // Now, and again once what's animating has settled
  const locate = useCallback(() => {
    place();
    clearTimeout(settle.current);
    settle.current = setTimeout(place, SETTLE_MS);
  }, [place]);
  useEffect(() => () => clearTimeout(settle.current), []);
  const update = (next: Partial<typeof sizes.current>) => {
    Object.assign(sizes.current, next);
    check();
  };
  const below = useMemo(
    () => ({
      add: (mark: Mark) => {
        marks.current.set(mark, undefined);
        locate();
        return () => {
          marks.current.delete(mark);
          check();
        };
      },
      locate,
    }),
    [check, locate],
  );
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => update({ offset: e.nativeEvent.contentOffset.y });
  // To the Speaking quiz's top when that's what's pointed at, else to the end
  const onArrow = () => {
    const quiz = bonus === null ? undefined : [...marks.current].find(([mark]) => mark.points !== undefined)?.[1];
    if (quiz === undefined) scroll.current?.scrollToEnd({ animated: true });
    else scroll.current?.scrollTo({ y: quiz - 8, animated: true });
  };
  return (
    <View style={[styles.wrap, wrapStyle]}>
      <ScrollView
        {...props}
        ref={scroll}
        scrollEventThrottle={16}
        onScroll={scrolled}
        onScrollEndDrag={scrolled}
        onMomentumScrollEnd={scrolled}
        onLayout={(e) => update({ viewport: e.nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => {
          update({ content });
          locate();
        }}
      >
        <BelowContext.Provider value={below}>{children}</BelowContext.Provider>
      </ScrollView>
      {arrow && (more || bonus !== null) ? <FloatingArrow bonus={bonus} onPress={onArrow} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // What a ScrollView takes on its own, so wrapping one doesn't change the layout
  wrap: { flexGrow: 1, flexShrink: 1 },
  mark: { position: 'absolute', top: 0, left: 0, width: 1, height: 1 },
  spot: { position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  pill: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  pillText: { fontSize: 14, fontWeight: '700', color: Colors.text },
  pillPoints: { fontSize: 14, fontWeight: '700', color: Colors.primaryLight },
});
