import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { hasMoreBelow, isStillBelow } from '../utils/moreBelow';
import { Text } from './Text';

const BOB_MS = 650;
const BOB_PX = 6;

type Target = { node: View; points: number };

/** Lets a bonus Speaking quiz inside the scroll view say where it is (LYR-400) */
const BonusBelowContext = createContext<{ set: (target: Target | null) => void; check: () => void } | null>(null);

/** For the Speaking quiz's box: while it's below the fold, the arrow widens into a pill naming its points */
export function useBonusBelow(points: number) {
  const hint = useContext(BonusBelowContext);
  const ref = useCallback(
    (node: View | null) => {
      hint?.set(node ? { node, points } : null);
    },
    [hint, points],
  );
  return { ref, onLayout: hint?.check, collapsable: false };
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
  /** Whether to point at what's below; the arrow still shows only while something is */
  arrow: boolean;
  wrapStyle?: StyleProp<ViewStyle>;
};

/** A ScrollView with a floating arrow over its bottom edge while there's more to scroll to (LYR-399) */
export default function MoreBelowScroll({ arrow, wrapStyle, children, ...props }: Props) {
  const wrap = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const target = useRef<Target | null>(null);
  const sizes = useRef({ offset: 0, viewport: 0, content: 0 });
  const [more, setMore] = useState(false);
  const [bonus, setBonus] = useState<number | null>(null);
  // Runs `use` with how far down the window the quiz and the scroll view's edges are
  const measure = useCallback((use: (t: Target, top: number, wrapTop: number, wrapBottom: number) => void) => {
    const t = target.current;
    if (!t) return;
    wrap.current?.measureInWindow((_x, wrapTop, _w, height) => {
      t.node.measureInWindow((_tx, top) => {
        if (target.current === t) use(t, top, wrapTop, wrapTop + height);
      });
    });
  }, []);
  const check = useCallback(() => {
    if (!target.current) setBonus(null);
    else measure((t, top, _wrapTop, bottom) => setBonus(isStillBelow(top, bottom) ? t.points : null));
  }, [measure]);
  const update = useCallback(
    (next: Partial<typeof sizes.current>) => {
      const s = Object.assign(sizes.current, next);
      setMore(hasMoreBelow(s.offset, s.viewport, s.content));
      check();
    },
    [check],
  );
  const hint = useMemo(
    () => ({
      set: (t: Target | null) => {
        target.current = t;
        check();
      },
      check,
    }),
    [check],
  );
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => update({ offset: e.nativeEvent.contentOffset.y });
  // To the Speaking quiz's top when that's what's pointed at, else to the end
  const onArrow = () => {
    if (bonus === null) scroll.current?.scrollToEnd({ animated: true });
    else measure((_t, top, wrapTop) => scroll.current?.scrollTo({ y: sizes.current.offset + top - wrapTop - 8, animated: true }));
  };
  return (
    <View ref={wrap} collapsable={false} style={[styles.wrap, wrapStyle]}>
      <ScrollView
        {...props}
        ref={scroll}
        scrollEventThrottle={16}
        onScroll={scrolled}
        onScrollEndDrag={scrolled}
        onMomentumScrollEnd={scrolled}
        onLayout={(e) => update({ viewport: e.nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => update({ content })}
      >
        <BonusBelowContext.Provider value={hint}>{children}</BonusBelowContext.Provider>
      </ScrollView>
      {arrow && (more || bonus !== null) ? <FloatingArrow bonus={bonus} onPress={onArrow} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // What a ScrollView takes on its own, so wrapping one doesn't change the layout
  wrap: { flexGrow: 1, flexShrink: 1 },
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
