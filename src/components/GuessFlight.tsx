import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { Colors, Radius } from '../constants/theme';
import { Text } from './Text';

/**
 * LYR-537: the pieces of the meaning guess move into its result. Just before answering, `captureFlight` notes where
 * they are inside the quiz; the result's matching pieces then start there and glide to their own places. Positions
 * are kept relative to the quiz, so the sheet moving under them (the keyboard going) doesn't throw them off.
 */

export type Piece = 'box' | 'word' | 'button' | 'meaning' | 'bar' | 'total' | 'totalBar';
interface Rect { x: number; y: number; width: number; height: number }
type Node = View | null | undefined;

export const FLIGHT_MS = 350;
const SHAKE_MS = 45;
/** How long the typed word shakes before it moves off a wrong answer */
const SHAKE_TOTAL = SHAKE_MS * 5;
const easing = Easing.out(Easing.cubic);
// The result mounts right after the answer; anything later is another showing of it, which doesn't move
const FRESH_MS = 600;

let flight: { root: Node; from: Partial<Record<Piece, Rect>>; at: number } | null = null;

const measure = (node: Node) =>
  new Promise<Rect | null>((resolve) => {
    if (!node?.measureInWindow) resolve(null);
    else node.measureInWindow((x, y, width, height) => resolve(width || height ? { x, y, width, height } : null));
  });

/** Where `node` is inside the quiz */
async function within(root: Node, node: Node): Promise<Rect | null> {
  const [outer, inner] = await Promise.all([measure(root), measure(node)]);
  return outer && inner ? { ...inner, x: inner.x - outer.x, y: inner.y - outer.y } : null;
}

export async function captureFlight(root: Node, nodes: Partial<Record<Piece, Node>>) {
  const from: Partial<Record<Piece, Rect>> = {};
  await Promise.all((Object.keys(nodes) as Piece[]).map(async (piece) => {
    const rect = await within(root, nodes[piece]);
    if (rect) from[piece] = rect;
  }));
  flight = { root, from, at: Date.now() };
}

/** A piece's way from where it was in the question to where it's laid out now. `active` false when there's none */
function useFlight(piece: Piece | undefined, delay: number) {
  const reduced = useReducedMotion();
  const [start] = useState(() => (!reduced && piece && flight && Date.now() - flight.at < FRESH_MS && flight.from[piece] ? { root: flight.root, from: flight.from[piece]! } : null));
  const ref = useRef<View>(null);
  const [ready, setReady] = useState(!start);
  const progress = useSharedValue(start ? 0 : 1);
  // Centre to centre, and the size it starts at
  const way = useSharedValue({ dx: 0, dy: 0, fromWidth: 0, fromHeight: 0, width: 0, height: 0 });
  const measured = useRef(false);
  const onLayout = () => {
    if (!start || measured.current) return;
    measured.current = true;
    void within(start.root, ref.current).then((to) => {
      if (to) {
        const { from } = start;
        way.value = {
          dx: from.x + from.width / 2 - (to.x + to.width / 2),
          dy: from.y + from.height / 2 - (to.y + to.height / 2),
          fromWidth: from.width,
          fromHeight: from.height,
          width: to.width,
          height: to.height,
        };
        progress.value = withDelay(delay, withTiming(1, { duration: FLIGHT_MS, easing }));
      } else progress.value = 1;
      setReady(true);
    });
  };
  return { ref, onLayout, ready, progress, way, active: !!start };
}

/** Glides in from where `piece` was; `stretch` also widens it from that piece's width (the Meaning bar) */
export function Fly({ piece, stretch = false, shake = false, style, children }: { piece?: Piece; stretch?: boolean; shake?: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { ref, onLayout, ready, progress, way, active } = useFlight(piece, shake ? SHAKE_TOTAL : 0);
  const jitter = useSharedValue(0);
  useEffect(() => {
    if (!shake || !active || !ready) return;
    const to = (x: number) => withTiming(x, { duration: SHAKE_MS });
    jitter.value = withSequence(to(-7), to(7), to(-5), to(4), to(0));
  }, [ready]);
  const moving = useAnimatedStyle(() => {
    const left = 1 - progress.value;
    const { dx, dy, fromWidth, width } = way.value;
    return {
      transform: [
        { translateX: dx * left + jitter.value },
        { translateY: dy * left },
        { scaleX: stretch && width ? 1 + (fromWidth / width - 1) * left : 1 },
      ],
    };
  });
  return (
    <Animated.View ref={ref} collapsable={false} onLayout={onLayout} style={[style, moving, !ready && styles.hidden]}>
      {children}
    </Animated.View>
  );
}

/**
 * A box drawn behind `children` that grows from where `piece` was, its colors turning into the new ones (the input into
 * the verdict, Check into Look up). `label` is the old piece's text, fading out as the new content fades in
 */
export function Morph({ piece, color, border, fromColor, fromBorder, radius = Radius.tile, label, style, contentStyle, children }: {
  piece: Piece;
  color: string;
  border?: string;
  fromColor: string;
  fromBorder?: string;
  radius?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const { ref, onLayout, ready, progress, way, active } = useFlight(piece, 0);
  const box = useAnimatedStyle(() => {
    const p = progress.value;
    const { dx, dy, fromWidth, fromHeight, width, height } = way.value;
    const borderColor = interpolateColor(p, [0, 1], [fromBorder ?? fromColor, border ?? color]);
    const backgroundColor = interpolateColor(p, [0, 1], [fromColor, color]);
    if (p >= 1 || !width) return { left: 0, top: 0, right: 0, bottom: 0, borderColor, backgroundColor };
    const w = fromWidth + (width - fromWidth) * p;
    const h = fromHeight + (height - fromHeight) * p;
    return { left: (width - w) / 2 + dx * (1 - p), top: (height - h) / 2 + dy * (1 - p), width: w, height: h, borderColor, backgroundColor };
  });
  // The content rides in the box's middle
  const content = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: way.value.dx * (1 - progress.value) }, { translateY: way.value.dy * (1 - progress.value) }],
  }));
  const old = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [{ translateX: way.value.dx * (1 - progress.value) }, { translateY: way.value.dy * (1 - progress.value) }],
  }));
  return (
    <View ref={ref} collapsable={false} onLayout={onLayout} style={[style, !ready && styles.hidden]}>
      <Animated.View pointerEvents="none" style={[styles.box, { borderRadius: radius, borderWidth: border ? 1 : 0 }, box]} />
      {!!label && active && (
        <Animated.View pointerEvents="none" style={[styles.old, old]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.oldText}>{label}</Text>
        </Animated.View>
      )}
      <Animated.View style={[contentStyle, content]}>{children}</Animated.View>
    </View>
  );
}

/** The typed answer struck through: after its shake, a line draws across it as it moves to its place */
export function Struck({ children, style }: { children: string; style: StyleProp<object> }) {
  const reduced = useReducedMotion();
  const [animated] = useState(() => !reduced && !!flight?.from.word && Date.now() - flight.at < FRESH_MS);
  const [drawn, setDrawn] = useState(!animated);
  const line = useSharedValue(animated ? 0 : 1);
  useEffect(() => {
    if (!animated) return;
    line.value = withDelay(SHAKE_TOTAL, withTiming(1, { duration: FLIGHT_MS, easing }));
    // Then the text's own line-through, which also strikes every line of a long answer
    const timer = setTimeout(() => setDrawn(true), SHAKE_TOTAL + FLIGHT_MS + 50);
    return () => clearTimeout(timer);
  }, []);
  const drawing = useAnimatedStyle(() => ({ width: `${line.value * 100}%` }));
  return (
    <Fly piece="word" shake style={styles.struck}>
      <Text style={[style, drawn && styles.through]}>{children}</Text>
      {!drawn && <Animated.View style={[styles.line, drawing]} />}
    </Fly>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  box: { position: 'absolute' },
  old: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  oldText: { color: Colors.white, fontSize: 14, fontWeight: '600' },
  struck: { alignSelf: 'center' },
  through: { textDecorationLine: 'line-through' },
  line: { position: 'absolute', left: 0, top: '52%', height: 1, backgroundColor: Colors.textMuted },
});
