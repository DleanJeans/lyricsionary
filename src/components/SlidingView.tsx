import React, { createContext, useContext, useMemo } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';

/**
 * A place for a SlidingView to start from, a new one for each slide (LYR-584). What React draws and what the phone's
 * animation thread moves reach the screen on their own, in no fixed order. So the place a slide starts from is drawn
 * by the same render that shows the view, never set afterwards: `setValue` can come a frame late, or a frame early.
 */
export const slideFrom = (place: number) => new Animated.Value(place, { useNativeDriver: USE_NATIVE_DRIVER });

/**
 * Starts the slide and returns what stops it. A frame after the render that shows the views, to be called from its
 * layout effect: started at once, the phone could move the one leaving before it had drawn the one coming in.
 */
export function slideTo(value: Animated.Value, place: number, duration: number, onEnd: () => void) {
  let run: Animated.CompositeAnimation | undefined;
  const frame = requestAnimationFrame(() => {
    run = Animated.timing(value, { toValue: place, duration, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (finished) onEnd();
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    run?.stop();
  };
}

const Content = createContext<React.ReactNode>(null);
const Inside = () => <>{useContext(Content)}</>;
const inside = <Inside />;

/**
 * An Animated.View for something with content of its own. While the phone moves it, React still knows only the place it
 * started from, and drawing the Animated.View again would put it back there for a frame. So it's drawn again only for
 * a new `style`, which must be kept (useMemo); new content is drawn inside it (LYR-584).
 */
export default function SlidingView({ style, pointerEvents = 'auto', children }: {
  style: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
  pointerEvents?: 'auto' | 'none';
  children: React.ReactNode;
}) {
  const view = useMemo(() => <Animated.View style={style} pointerEvents={pointerEvents}>{inside}</Animated.View>, [style, pointerEvents]);
  return <Content.Provider value={children}>{view}</Content.Provider>;
}
