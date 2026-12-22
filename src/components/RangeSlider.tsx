import { useRef } from 'react';
import { PanResponder, View } from 'react-native';
import { Colors } from '../constants/theme';

const HANDLE = 22;

/** A draggable slider from min to max in steps; onChange gets each new value while dragging (LYR-234) */
export default function RangeSlider({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (n: number) => void; label: string }) {
  const width = useRef(1);
  const startX = useRef(0);
  const change = useRef(onChange);
  change.current = onChange;
  const at = (x: number) => {
    const t = Math.max(0, Math.min(1, (x - HANDLE / 2) / Math.max(1, width.current - HANDLE)));
    change.current(Math.round((min + t * (max - min)) / step) * step);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => { startX.current = e.nativeEvent.locationX; at(startX.current); },
      onPanResponderMove: (_e, g) => at(startX.current + g.dx),
    })
  ).current;
  const t = (value - min) / (max - min);
  return (
    <View
      style={{ flex: 1, height: 28, justifyContent: 'center' }}
      onLayout={(e) => { width.current = Math.max(1, e.nativeEvent.layout.width); }}
      {...pan.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      pointerEvents="box-only"
    >
      <View style={{ marginHorizontal: HANDLE / 2, height: HANDLE, justifyContent: 'center' }} pointerEvents="none">
        <View style={{ height: 4, borderRadius: 2, backgroundColor: Colors.border }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: Colors.primary, width: `${t * 100}%` }} />
        </View>
        <View style={{ position: 'absolute', left: `${t * 100}%`, marginLeft: -HANDLE / 2, width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, backgroundColor: Colors.primary, borderWidth: 3, borderColor: Colors.white }} />
      </View>
    </View>
  );
}
