import React, { useLayoutEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { Colors } from '../constants/theme';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { pullUpBetween, raisedLayers, type PullUp } from '../utils/pullUp';

export const PULL_UP_MS = 250;

/** How far the Word Editor is below its place: 0 is up, 1 is gone */
const drop = new Animated.Value(0);
/** How far it has gone off to the right, which is how an iPhone leaves it (LYR-614): 1 is gone */
const aside = new Animated.Value(0);
let moving = false;

type TabsState = { index: number; routes: { key: string; name: string }[] };

/**
 * Pulls the full screen Word Editor up when it opens and lets it down when it's left (LYR-544), on an iPhone off to
 * the right, the way its swipe back goes. The tabs call this as
 * they draw (our bottom-tabs patch, `useRaisedScreens`): while it moves it returns the layers of the two screens to
 * draw, as the tabs would otherwise hide the one that isn't focused at once
 */
export function useRaisedScreens(state: TabsState): Record<string, number> | undefined {
  const focused = state.routes[state.index];
  const [shown, setShown] = useState<{ route: TabsState['routes'][number]; pull: PullUp | null }>({ route: focused, pull: null });
  if (shown.route.key !== focused.key) setShown({ route: focused, pull: pullUpBetween(shown.route, focused) });

  const pull = shown.pull;
  useLayoutEffect(() => {
    if (!pull) {
      moving = false;
      return;
    }
    // Turned back on its way, it goes on from where it is
    if (!moving) {
      drop.setValue(pull.up ? 1 : 0);
      aside.setValue(0);
    }
    moving = true;
    const move = (value: Animated.Value, toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration: PULL_UP_MS,
        easing: pull.up ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      });
    const run = pull.up ? Animated.parallel([move(drop, 0), move(aside, 0)]) : move(Platform.OS === 'ios' ? aside : drop, 1);
    run.start(({ finished }) => {
      if (!finished) return;
      moving = false;
      setShown((s) => ({ route: s.route, pull: null }));
    });
    return () => run.stop();
  }, [pull]);

  return pull ? raisedLayers(pull) : undefined;
}

/** The Word Editor's screen, which moves; the tab's own background is see-through so the screen under it shows */
export function PullUpScene({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const translateY = drop.interpolate({ inputRange: [0, 1], outputRange: [0, height] });
  const translateX = aside.interpolate({ inputRange: [0, 1], outputRange: [0, width] });
  return <Animated.View style={[styles.scene, { transform: [{ translateX }, { translateY }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  scene: { flex: 1, backgroundColor: Colors.background },
});
