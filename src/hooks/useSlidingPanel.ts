import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';

export const PANEL_SLIDE_MS = 220;

/**
 * A side panel that slides in and out (LYR-459). The page takes its new layout at once, so its text is wrapped
 * once and not on every frame; what moved is drawn from where it was (`slide`) and glides to its new place.
 *
 * `taken`: something else holds the panel's place (the Word Editor), so the two only swap, with no slide.
 * `measure` is called while the old layout is still on screen, and `settle` once the new one is.
 */
export function useSlidingPanel<T>(open: boolean, taken: boolean, measure: () => T, settle: (measured: T) => void) {
  const [state, setState] = useState<{ open: boolean; sliding: 'in' | 'out' | null; measured?: T }>({ open, sliding: null });
  if (state.open !== open) setState({ open, sliding: taken ? null : open ? 'in' : 'out', measured: measure() });
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  const moving = useRef(false);

  useLayoutEffect(() => {
    if (state.measured !== undefined) settle(state.measured);
    if (!state.sliding) {
      moving.current = false;
      return;
    }
    // Turned back on its way, it goes on from where it is
    if (!moving.current) progress.setValue(state.sliding === 'in' ? 0 : 1);
    moving.current = true;
    const run = Animated.timing(progress, { toValue: state.sliding === 'in' ? 1 : 0, duration: PANEL_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (!finished) return;
      moving.current = false;
      setState((s) => ({ open: s.open, sliding: null }));
    });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.open]);

  const sliding = state.sliding;
  /** The panel itself, `width` wide, in from its right edge */
  const panelStyle = (width: number) => sliding && { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] };
  /** Something the panel pushes `by` to the left when it opens */
  const pushedStyle = (by: number) =>
    sliding && by ? { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: sliding === 'in' ? [by, 0] : [0, -by] }) }] } : null;

  return { sliding, measured: state.measured, panelStyle, pushedStyle };
}
