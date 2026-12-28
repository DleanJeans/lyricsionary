import React, { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { RUSSIAN_STROKES } from '../languages/russianStrokes';
import { traced, type Point } from '../utils/letters';
import { Text } from './Text';

/** A letter's strokes as written by hand, in units with y 0 on the baseline */
export const letterStrokes = (letter: string): Point[][] =>
  (RUSSIAN_STROKES[letter] ?? []).map((s) => Array.from({ length: s.length / 2 }, (_, i): Point => [s[i * 2], s[i * 2 + 1]]));

/** Lines drawn with Views, so they need no drawing library in the APK */
const Lines = memo(function Lines({ strokes, width, color }: { strokes: Point[][]; width: number; color: string }) {
  return (
    <>
      {strokes.map((stroke, s) =>
        (stroke.length === 1 ? [[stroke[0], stroke[0]]] : stroke.slice(1).map((p, i) => [stroke[i], p])).map(([[ax, ay], [bx, by]], i) => {
          const length = Math.hypot(bx - ax, by - ay) + width;
          return (
            <View
              key={`${s}-${i}`}
              style={{
                position: 'absolute',
                left: (ax + bx) / 2 - length / 2,
                top: (ay + by) / 2 - width / 2,
                width: length,
                height: width,
                borderRadius: width / 2,
                backgroundColor: color,
                transform: [{ rotate: `${Math.atan2(by - ay, bx - ax)}rad` }],
              }}
            />
          );
        })
      )}
    </>
  );
});

/** The letter written by hand, to look at */
export function HandLetter({ letter, size }: { letter: string; size: number }) {
  const scale = size / 100;
  const width = size;
  const strokes = useMemo(() => letterStrokes(letter).map((s) => s.map(([x, y]): Point => [width / 2 + x * scale, size * 0.8 + y * scale])), [letter, size]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ width, height: size * 1.2 }} accessible accessibilityLabel={`${letter} written by hand`}>
      <Lines strokes={strokes} width={2.5} color={Colors.text} />
    </View>
  );
}

const PAD_HEIGHT = 200;
const SCALE = 1.2;
const BASELINE = 128;
const NEAR = 11;

/** Trace the pale letter with a finger: says how much of it is covered */
export function LetterPad({ letter, onDrawing }: { letter: string; onDrawing?: (drawing: boolean) => void }) {
  const [width, setWidth] = useState(0);
  const [ink, setInk] = useState<Point[][]>([]);
  const drawing = useRef<Point[][]>([]);
  const ghost = useMemo(() => letterStrokes(letter).map((s) => s.map(([x, y]): Point => [width / 2 + x * SCALE, BASELINE + y * SCALE])), [letter, width]);
  const note = useMemo(() => {
    if (!ink.length) return { text: 'Trace it with your finger', good: false };
    const { covered, off } = traced(ghost, ink, NEAR);
    if (off) return { text: 'Off the letter. Clear and try again', good: false };
    if (covered >= 75) return { text: `Good, ${covered}% traced`, good: true };
    return { text: `${covered}% traced, keep going`, good: false };
  }, [ghost, ink]);
  const handlers = useMemo(() => {
    let last: Point = [0, 0];
    const show = () => setInk(drawing.current.map((s) => [...s]));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        onDrawing?.(true);
        last = [e.nativeEvent.locationX, e.nativeEvent.locationY];
        drawing.current = [...drawing.current, [last]];
        show();
      },
      onPanResponderMove: (e) => {
        const p: Point = [e.nativeEvent.locationX, e.nativeEvent.locationY];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 4) return;
        last = p;
        drawing.current[drawing.current.length - 1].push(p);
        show();
      },
      onPanResponderRelease: () => onDrawing?.(false),
      onPanResponderTerminate: () => onDrawing?.(false),
    }).panHandlers;
  }, [onDrawing]);
  const clear = () => {
    drawing.current = [];
    setInk([]);
  };
  return (
    <View style={styles.pad}>
      <View style={styles.surface} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...handlers} accessibilityLabel={`Trace the letter ${letter}`}>
        {/* The drawing takes no touches, so their place is always measured from the pad */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {width > 0 && <Lines strokes={ghost} width={16} color="#343060" />}
          <Lines strokes={ink} width={8} color={Colors.white} />
        </View>
      </View>
      <View style={styles.foot}>
        <Text style={[styles.note, note.good && { color: Colors.success, fontWeight: '700' }]}>{note.text}</Text>
        <TouchableOpacity onPress={clear} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear the drawing">
          <Text style={styles.clear}>Clear</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.primary, borderRadius: Radius.card, backgroundColor: Colors.surface, overflow: 'hidden' },
  surface: { height: PAD_HEIGHT, userSelect: 'none', cursor: 'pointer' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  note: { flex: 1, fontSize: 13, color: Colors.textSecondary },
  clear: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight },
});
