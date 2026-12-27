import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';

/**
 * LYR-563: picking a Wiktionary meaning sends its text from the chip up into the meaning box, and the meaning it
 * replaced either down into that chip (when the two swap) or out of sight. The meaning itself is set at once; only
 * copies of the two texts move, over the real ones, which stay unseen until the copies arrive.
 */

export const PICK_MS = 280;
const easing = Easing.out(Easing.cubic);
/** A chip's border and side padding, between its edge and its text */
const CHIP_INSET = 13;
/** The meaning box's padding above its first line */
const BOX_INSET = 11;
const LINE = 20;

type Node = View | null | undefined;
interface Point { x: number; y: number; fontSize: number }
interface Size { width: number; height: number }
type Layout = Size & { x: number; y: number };

export interface PickFlight {
  id: number;
  /** The picked text, from its chip to the box */
  text: string;
  from: Point;
  box: Point;
  /** The replaced meaning, and the chip it goes to when they swap */
  old: string;
  chip?: string;
  chipAt: Point;
  room: number;
  chipLayout?: Layout;
  boxHeight?: number;
  /** How far the chip and what's above it moved, once laid out */
  shift: { x: number; y: number };
}

const measure = (node: Node) =>
  new Promise<Layout | null>((resolve) => {
    if (!node?.measureInWindow) resolve(null);
    else node.measureInWindow((x, y, width, height) => resolve(width || height ? { x, y, width, height } : null));
  });

export function usePickFlight() {
  const reduced = useReducedMotion();
  const [flight, setFlight] = useState<PickFlight | null>(null);
  const root = useRef<View>(null);
  const box = useRef<View>(null);
  const chips = useRef(new Map<string, View>());
  const chipLayouts = useRef(new Map<string, Layout>());
  const boxHeight = useRef(0);
  const picks = useRef(0);

  useEffect(() => {
    if (!flight) return;
    const timer = setTimeout(() => setFlight(null), PICK_MS);
    return () => clearTimeout(timer);
  }, [flight?.id]);

  /** Notes where things are, then runs `apply`, which changes the meaning */
  const pick = async (chip: string, text: string, old: string, swaps: boolean, apply: () => void) => {
    if (reduced) return apply();
    const [outer, from, to] = await Promise.all([measure(root.current), measure(chips.current.get(chip)), measure(box.current)]);
    if (outer && from && to) {
      const chipAt = { x: from.x - outer.x + CHIP_INSET, y: from.y - outer.y + (from.height - LINE) / 2, fontSize: 14 };
      setFlight({
        id: ++picks.current,
        text,
        from: chipAt,
        box: { x: to.x - outer.x, y: to.y - outer.y + BOX_INSET, fontSize: 15 },
        old,
        chip: swaps ? chip : undefined,
        chipAt,
        room: outer.width,
        chipLayout: chipLayouts.current.get(chip),
        boxHeight: boxHeight.current,
        shift: { x: 0, y: 0 },
      });
    }
    apply();
  };

  const shiftBy = (x: number, y: number) =>
    setFlight((f) => (f && (x || y) ? { ...f, shift: { x: f.shift.x + x, y: f.shift.y + y } } : f));

  return {
    flight,
    root,
    box,
    pick,
    chipRef: (id: string) => (node: View | null) => {
      if (node) chips.current.set(id, node);
      else chips.current.delete(id);
    },
    onChipLayout: (id: string) => (e: LayoutChangeEvent) => {
      const layout = e.nativeEvent.layout;
      const before = chipLayouts.current.get(id);
      chipLayouts.current.set(id, layout);
      if (flight?.chip === id && before) shiftBy(layout.x - before.x, layout.y - before.y);
    },
    onBoxLayout: (e: LayoutChangeEvent) => {
      const { height } = e.nativeEvent.layout;
      // A meaning that wraps differently pushes the chips down or up
      if (flight && boxHeight.current) shiftBy(0, height - boxHeight.current);
      boxHeight.current = height;
    },
  };
}

function Ghost({ text, from, to, room, fade = false }: { text: string; from: Point; to: Point; room: number; fade?: boolean }) {
  const progress = useSharedValue(0);
  const way = useSharedValue({ from, to });
  useEffect(() => {
    way.value = { from, to };
  }, [from.x, from.y, to.x, to.y]);
  useEffect(() => {
    progress.value = withTiming(1, { duration: fade ? PICK_MS / 2 : PICK_MS, easing });
  }, []);
  const moving = useAnimatedStyle(() => {
    const { from, to } = way.value;
    const p = progress.value;
    return {
      opacity: fade ? 1 - p : 1,
      fontSize: from.fontSize + (to.fontSize - from.fontSize) * p,
      transform: [{ translateX: from.x + (to.x - from.x) * p }, { translateY: from.y + (to.y - from.y) * p }],
    };
  });
  return (
    <Animated.Text style={[styles.ghost, { maxWidth: Math.max(room - Math.min(from.x, to.x), 0) }, moving]}>
      {text}
    </Animated.Text>
  );
}

/** The two texts on their way; put it last inside the view `root` measures */
export function PickGhosts({ flight }: { flight: PickFlight | null }) {
  if (!flight) return null;
  const { id, text, from, box, old, chip, chipAt, room, shift } = flight;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {old ? (
        <Ghost key={`old-${id}`} text={old} from={box} to={chip ? { ...chipAt, x: chipAt.x + shift.x, y: chipAt.y + shift.y } : box} room={room} fade={!chip} />
      ) : null}
      <Ghost key={`new-${id}`} text={text} from={from} to={box} room={room} />
    </View>
  );
}

const styles = StyleSheet.create({
  ghost: { position: 'absolute', left: 0, top: 0, lineHeight: LINE, color: Colors.text },
});
