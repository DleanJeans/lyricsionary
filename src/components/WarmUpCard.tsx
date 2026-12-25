import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { Colors, Radius, Tint, ui } from '../constants/theme';
import { WARM_UP_SIZE } from '../utils/warmUp';
import BusyTouchable from './BusyTouchable';
import { Text } from './Text';

/** Slides up over the bottom of a song or chapter just opened (LYR-370): 5 of its due words first, or Skip */
export default function WarmUpCard({ due, where, side = 0, onSkip, onStart }: {
  due: number;
  where: 'song' | 'chapter';
  /** The screen's side padding, which the card reaches over */
  side?: number;
  onSkip: () => void;
  onStart: () => void;
}) {
  const skip = useRef(onSkip);
  skip.current = onSkip;
  // Dragged down, it's skipped
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 30 || g.vy > 0.3) skip.current();
        },
      }),
    []
  );
  return (
    <View style={[styles.wrap, { left: -side, right: -side }]} pointerEvents="box-none">
      <Animated.View
        style={styles.card}
        entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
        exiting={SlideOutDown.duration(180)}
        {...drag.panHandlers}
      >
        <View style={styles.handle} />
        <View style={styles.row}>
          <View style={styles.icon}>
            <Ionicons name="flash" size={20} color={Colors.primaryLight} />
          </View>
          <View style={styles.texts}>
            <Text style={styles.title}>{`Warm up with ${WARM_UP_SIZE} words`}</Text>
            <Text style={styles.detail}>{`${due} words due in this ${where}`}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[ui.outlineButton, styles.skip]} onPress={onSkip} accessibilityRole="button" accessibilityLabel="Skip the warm-up">
            <Text style={ui.outlineText}>Skip</Text>
          </TouchableOpacity>
          <BusyTouchable spinnerColor={Colors.white} style={[ui.buttonCompact, styles.start]} onPress={onStart} accessibilityRole="button" accessibilityLabel="Start warm-up">
            <Text style={ui.buttonCompactText}>Start warm-up</Text>
          </BusyTouchable>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Cut off at its own bottom edge, so it slides out from behind the tab bar
  wrap: { position: 'absolute', bottom: 0, alignItems: 'center', overflow: 'hidden', paddingTop: 24, zIndex: 20 },
  card: {
    width: '100%',
    maxWidth: 520,
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: Radius.tile, alignItems: 'center', justifyContent: 'center', backgroundColor: Tint.selected },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 17, fontWeight: '700', color: Colors.text },
  detail: { fontSize: 13, color: Colors.textSecondary },
  skip: { flex: 1, minHeight: 48 },
  start: { flex: 2, minHeight: 48 },
});
