import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { tabSlideRange } from '../utils/tabSlide';

export const TAB_SLIDE_MS = 220;

/**
 * Slides tab content in from the left or right when another tab is picked (LYR-544). `open` is the open tab's place in
 * the row; a change of `page` (another word) shows its tab at once. Give `onLayout` to the box holding the panes, which
 * cuts off what's outside it, and `pane(i)` to each TabPane.
 */
export function useTabSlide(open: number, page: string) {
  const [state, setState] = useState<{ open: number; page: string; from: number | null }>({ open, page, from: null });
  if (state.open !== open || state.page !== page) setState({ open, page, from: state.page === page && state.open !== open ? state.open : null });
  const progress = useRef(new Animated.Value(1)).current;
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    if (state.from === null) return;
    progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 1, duration: TAB_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (finished) setState((s) => ({ ...s, from: null }));
    });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.open, state.page]);

  const pane = (index: number) => ({
    shown: index === open,
    leaving: index === state.from && index !== open,
    slide:
      state.from === null || !width
        ? { transform: [{ translateX: 0 }] }
        : { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: tabSlideRange(state.from, state.open, index, width) }) }] },
  });

  return { pane, onLayout: (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width) };
}
