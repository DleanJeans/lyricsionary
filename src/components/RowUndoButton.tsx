import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors } from '../constants/theme';

const SIZE = 26;
const RADIUS = 11;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function prefersReducedMotion(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Web Words table (LYR-188): the deleted word's trash button turns into Undo, with a ring that
 * empties over the wait. The ring stops while paused (the pointer is on the row) */
export default function RowUndoButton({ word, durationMs, paused, onUndo }: { word: string; durationMs: number; paused: boolean; onUndo: () => void }) {
  const [left, setLeft] = useState(durationMs);
  const ref = useRef<any>(null);
  // Focus moves from the trash button, which is gone, to Undo, so Enter brings the word back
  useEffect(() => {
    ref.current?.focus?.();
  }, []);
  useEffect(() => {
    if (paused) return;
    // A second at a time when motion is reduced, so the ring steps instead of sweeping
    const tick = prefersReducedMotion() ? 1000 : 100;
    const timer = setInterval(() => setLeft((l) => Math.max(0, l - tick)), tick);
    return () => clearInterval(timer);
  }, [paused]);
  const offset = CIRCUMFERENCE * (1 - left / durationMs);
  const seconds = Math.ceil(left / 1000);
  return (
    <Pressable
      ref={ref}
      onPress={onUndo}
      style={({ hovered, focused }: any) => [styles.button, (hovered || focused) && styles.buttonActive]}
      accessibilityRole="button"
      accessibilityLabel={`Undo delete of ${word}, ${seconds} ${seconds === 1 ? 'second' : 'seconds'} left`}
    >
      <View style={styles.ring}>
        {Platform.OS === 'web' && (
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, transform: 'rotate(-90deg)' }}>
            <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={Colors.border} strokeWidth={2.5} />
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={Colors.primaryLight}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={offset}
            />
          </svg>
        )}
        <Ionicons name="arrow-undo" size={13} color={Colors.text} />
      </View>
      <Text style={styles.label}>Undo</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingLeft: 4,
    paddingRight: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceLight,
  },
  buttonActive: { backgroundColor: '#34345A' },
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  label: { color: Colors.text, fontSize: 14, fontWeight: '600' },
});
