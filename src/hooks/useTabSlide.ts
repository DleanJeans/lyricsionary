import { useLayoutEffect, useMemo, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';
import { slideFrom } from '../components/SlidingView';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { tabSlideRange } from '../utils/tabSlide';

export const TAB_SLIDE_MS = 220;

/**
 * Slides tab content in from the left or right when another tab is picked (LYR-544). `open` is the open tab's place in
 * the row; a change of `page` (another word) shows its tab at once. Give `onLayout` to the box holding the panes, which
 * cuts off what's outside it, and `pane(i)` to each TabPane.
 */
export function useTabSlide(open: number, page: string) {
  const [width, setWidth] = useState(0);
  // `from` is the tab left last. It stays where it slid to once hidden: moved back, it could be seen there before it's gone
  const [state, setState] = useState(() => ({ open, page, from: null as number | null, moving: false, progress: slideFrom(1) }));
  if (state.open !== open || state.page !== page) {
    const from = state.page === page && width > 0 ? state.open : null;
    setState({ open, page, from, moving: from !== null, progress: slideFrom(from === null ? 1 : 0) });
  }
  const { from, moving, progress } = state;

  useLayoutEffect(() => {
    if (!moving) return;
    const run = Animated.timing(progress, { toValue: 1, duration: TAB_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (finished) setState((s) => (s.progress === progress ? { ...s, moving: false } : s));
    });
    return () => run.stop();
    // Not `moving`: it only ends with the slide
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  // Kept, so a pane isn't drawn again while it slides (SlidingView)
  const slides = useMemo(() => {
    const slide = (index: number) => ({
      transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: from === null ? [0, 0] : tabSlideRange(from, state.open, index, width) }) }],
    });
    return { open: slide(state.open), from: slide(from ?? -1), other: slide(-1) };
  }, [progress, from, state.open, width]);

  const pane = (index: number) => ({
    shown: index === open,
    leaving: moving && index === from && index !== open,
    slide: index === state.open ? slides.open : index === from ? slides.from : slides.other,
  });

  return { pane, onLayout: (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width) };
}
