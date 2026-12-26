import React, { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors } from '../constants/theme';

/**
 * THE way to show anything at the side of a screen (LYR-459): Word Editor, Display Settings and whatever comes next
 * slide in and out. `.jest/sidePanels.test.ts` fails on a side panel drawn without it.
 *
 * Most panels need only `<SidePanel open={...}>`. A screen that also glides what the panel pushes aside (header
 * buttons, a centered page) calls `useSidePanel` itself and draws the panel with `SidePanelView`.
 *
 * The screen takes its new layout at once, so text is wrapped once and not on every frame; what moved is drawn from
 * where it was and glides to its new place. A panel closing keeps what it last showed until it has left.
 */

export const SIDE_PANEL_SLIDE_MS = 220;
/** Frames closer together than this mean the screen is done drawing; the slide waits for that, up to MAX_WAIT_MS */
const SMOOTH_FRAME_MS = 50;
const SMOOTH_FRAMES = 3;
const MAX_WAIT_MS = 1500;

/** `measure` is called while the old layout is still on screen, and `settle` once the new one is */
export function useSidePanel<T = undefined>(open: boolean, measure?: () => T, settle?: (measured: T) => void) {
  const [state, setState] = useState<{ open: boolean; sliding: 'in' | 'out' | null; measured?: T }>({ open, sliding: null });
  if (state.open !== open) setState({ open, sliding: open ? 'in' : 'out', measured: measure?.() });
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  const moving = useRef(false);

  useLayoutEffect(() => {
    if (state.measured !== undefined) settle?.(state.measured);
    if (!state.sliding) return;
    // Turned back on its way, it goes on from where it is
    if (!moving.current) progress.setValue(state.sliding === 'in' ? 0 : 1);
    moving.current = true;
    // Run in JS: the panel moves by a share of its own width, which the native driver can't
    const run = Animated.timing(progress, { toValue: state.sliding === 'in' ? 1 : 0, duration: SIDE_PANEL_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    // Started once the screen has settled: drawing what just opened (the Word Editor, the page's rows) would
    // otherwise use up the whole slide between two frames
    const asked = Date.now();
    let before = asked;
    let smooth = 0;
    const start = () => {
      const now = Date.now();
      smooth = now - before > SMOOTH_FRAME_MS ? 0 : smooth + 1;
      before = now;
      // More than one in a row: a screen drawing in steps has quick frames between them
      if (smooth < SMOOTH_FRAMES && now - asked < MAX_WAIT_MS) {
        frame = requestAnimationFrame(start);
        return;
      }
      run.start(({ finished }) => {
        if (!finished) return;
        moving.current = false;
        setState((s) => ({ open: s.open, sliding: null }));
      });
    };
    let frame = requestAnimationFrame(() => {
      before = Date.now();
      frame = requestAnimationFrame(start);
    });
    return () => {
      cancelAnimationFrame(frame);
      run.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.open]);

  const sliding = state.sliding;
  /** Something a right panel pushes `by` to the left when it opens; negative for what a left panel pushes right */
  const pushedStyle = (by: number) =>
    sliding && by ? { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: sliding === 'in' ? [by, 0] : [0, -by] }) }] } : null;

  return { open, sliding, progress, measured: state.measured, pushedStyle };
}

interface PanelProps {
  children: React.ReactNode;
  side?: 'right' | 'left';
  /** Where the panel is and how big */
  style?: StyleProp<ViewStyle>;
  /**
   * The panel lies over a column that's already there instead of taking room of its own: `style` places it,
   * `contentStyle` is what slides, and it is cut off at the column's edge
   */
  clipped?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export function SidePanelView({ slide, children, side = 'right', style, clipped, contentStyle }: PanelProps & { slide: ReturnType<typeof useSidePanel<any>> }) {
  // What it showed last, for the way out
  const last = useRef({ children, style, contentStyle });
  if (slide.open) last.current = { children, style, contentStyle };
  if (!slide.open && slide.sliding !== 'out') return null;
  const shown = last.current;
  const leaving = !slide.open;
  const transform = slide.sliding
    ? { transform: [{ translateX: slide.progress.interpolate({ inputRange: [0, 1], outputRange: [side === 'right' ? '100%' : '-100%', '0%'] }) }] }
    : null;

  if (clipped) {
    return (
      <View style={[shown.style, !!slide.sliding && styles.clip]} pointerEvents={leaving ? 'none' : 'box-none'}>
        <Animated.View style={[styles.fill, !!slide.sliding && styles.opaque, shown.contentStyle, transform]}>{shown.children}</Animated.View>
      </View>
    );
  }
  // Leaving, it lies over the screen, which has its room back already
  return (
    <Animated.View style={[!!slide.sliding && styles.opaque, shown.style, leaving && styles.leaving, leaving && (side === 'right' ? styles.leavingRight : styles.leavingLeft), transform]}>
      {shown.children}
    </Animated.View>
  );
}

export default function SidePanel({ open, ...panel }: PanelProps & { open: boolean }) {
  const slide = useSidePanel(open);
  return <SidePanelView slide={slide} {...panel} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  opaque: { backgroundColor: Colors.background },
  leaving: { position: 'absolute', top: 0, bottom: 0, zIndex: 11 },
  leavingRight: { right: 0, marginLeft: 0 },
  leavingLeft: { left: 0, marginRight: 0 },
});
