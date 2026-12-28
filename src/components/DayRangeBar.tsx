import React, { useRef, useState } from 'react';
import { PanResponder, Platform, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Colors } from '../constants/theme';
import { dayLabel, dragRange, gainBars, spanLabel, type DayRange, type RangePart } from '../utils/levelHistory';
import { Text } from './Text';
import { sidewaysTouch } from '../utils/sidewaysTouch';

const HEIGHT = 52;
/** The handles sit outside the window, so they never cover each other however short it is */
const HANDLE = 18;

/**
 * The days the growth graphs show (LYR-432): all days as small bars of the words gained, with a window over
 * them. Dragging a handle changes its start or end, dragging the window moves it.
 */
export default function DayRangeBar({ days, lines, range, live, onChange }: { days: string[]; /** Words by day, one line per graph */ lines: number[][]; range: DayRange; /** The last day is today */ live: boolean; onChange: (range: DayRange) => void }) {
  const [width, setWidth] = useState(0);
  const count = days.length;
  const room = Math.max(1, width - 2 * HANDLE);
  const x = (i: number) => HANDLE + (room * i) / Math.max(1, count - 1);
  const latest = useRef({ range, count, room, x, onChange });
  latest.current = { range, count, room, x, onChange };
  const drag = useRef<{ part: RangePart; range: DayRange }>({ part: 'window', range });
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const at = e.nativeEvent.locationX;
        const now = latest.current;
        // A narrow window leaves room for a finger on each handle outside it
        const part = at <= now.x(now.range.from) ? 'from' : at >= now.x(now.range.to) ? 'to' : 'window';
        drag.current = { part, range: now.range };
      },
      onPanResponderMove: (_e, g) => {
        const now = latest.current;
        const next = dragRange(drag.current.range, drag.current.part, Math.round((g.dx / now.room) * (now.count - 1)), now.count);
        if (next.from !== now.range.from || next.to !== now.range.to) now.onChange(next);
      },
    })
  ).current;
  const bars = React.useMemo(() => gainBars(lines), [lines]);
  const span = range.to - range.from;
  const toToday = live && range.to === count - 1;
  const act = (e: AccessibilityActionEvent) => onChange(dragRange(range, 'from', e.nativeEvent.actionName === 'increment' ? -1 : 1, count));
  return (
    <View style={styles.wrap}>
      <View style={styles.labels}>
        <Text style={styles.span}>{toToday ? `Last ${spanLabel(span)}` : spanLabel(span)}</Text>
        <Text style={styles.dates}>{`${dayLabel(days[range.from])} to ${toToday ? 'today' : dayLabel(days[range.to])}`}</Text>
      </View>
      <View
        style={[styles.bar, Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none', cursor: 'ew-resize' } as object)]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        {...pan.panHandlers} {...sidewaysTouch}
        pointerEvents="box-only"
        accessibilityRole="adjustable"
        accessibilityLabel="Days shown in the graphs"
        accessibilityValue={{ text: spanLabel(span) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={act}
      >
        <View style={styles.bars}>
          {bars.map((h, i) => {
            const day = ((i + 0.5) * count) / bars.length;
            const inside = day > range.from && day <= range.to + 1;
            return <View key={i} style={[styles.gain, { height: Math.max(1, h * (HEIGHT - 10)) }, inside && styles.gainIn]} />;
          })}
        </View>
        {width > 0 && (
          <>
            <View style={[styles.window, { left: x(range.from), width: x(range.to) - x(range.from) }]} />
            <View style={[styles.handle, styles.handleFrom, { left: x(range.from) - HANDLE }]}>
              <View style={styles.grip} />
            </View>
            <View style={[styles.handle, styles.handleTo, { left: x(range.to) }]}>
              <View style={styles.grip} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 6 },
  labels: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8 },
  span: { fontSize: 14, fontWeight: '700', color: Colors.text },
  dates: { fontSize: 12, color: Colors.textSecondary },
  bar: { height: HEIGHT },
  bars: { position: 'absolute', left: HANDLE, right: HANDLE, top: 5, bottom: 5, flexDirection: 'row', alignItems: 'flex-end', gap: 1 },
  gain: { flex: 1, borderTopLeftRadius: 1, borderTopRightRadius: 1, backgroundColor: Colors.textMuted },
  gainIn: { backgroundColor: Colors.primaryLight },
  window: { position: 'absolute', top: 0, bottom: 0, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: Colors.primaryLight, backgroundColor: 'rgba(162, 155, 254, 0.13)' },
  handle: { position: 'absolute', top: 0, bottom: 0, width: HANDLE, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primaryLight },
  handleFrom: { borderTopLeftRadius: 6, borderBottomLeftRadius: 6 },
  handleTo: { borderTopRightRadius: 6, borderBottomRightRadius: 6 },
  grip: { width: 6, height: 14, borderLeftWidth: 2, borderRightWidth: 2, borderColor: Colors.surfaceLight },
});
