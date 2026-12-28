import { useRef } from 'react';
import { PanResponder, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors } from '../constants/theme';
import { sidewaysTouch } from '../utils/sidewaysTouch';

const HANDLE = 22;

interface SliderTrackProps {
  /** Where the handle sits, 0 (left) to 1 (right) */
  position: number;
  /** The finger's place on the track, 0 to 1, on each move */
  onSlide: (position: number) => void;
  /** The finger let go, or the drag was taken over */
  onRelease?: () => void;
  label: string;
  min: number;
  max: number;
  value: number;
  style?: StyleProp<ViewStyle>;
}

/** The track and handle every slider draws and drags; what a position means is up to the slider using it */
export default function SliderTrack({ position, onSlide, onRelease, label, min, max, value, style }: SliderTrackProps) {
  const width = useRef(1);
  const startX = useRef(0);
  const slide = useRef(onSlide);
  slide.current = onSlide;
  const release = useRef(onRelease);
  release.current = onRelease;
  const at = (x: number) => slide.current(Math.max(0, Math.min(1, (x - HANDLE / 2) / Math.max(1, width.current - HANDLE))));
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      // locationX is relative to whatever the finger is over, so follow the drag from where it started
      onPanResponderGrant: (e) => { startX.current = e.nativeEvent.locationX; at(startX.current); },
      onPanResponderMove: (_e, g) => at(startX.current + g.dx),
      onPanResponderRelease: () => release.current?.(),
      onPanResponderTerminate: () => release.current?.(),
    })
  ).current;
  return (
    <View
      style={[{ height: 28, justifyContent: 'center' }, style]}
      onLayout={(e) => { width.current = Math.max(1, e.nativeEvent.layout.width); }}
      {...pan.panHandlers}
      {...sidewaysTouch}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      pointerEvents="box-only"
    >
      <View style={{ marginHorizontal: HANDLE / 2, height: HANDLE, justifyContent: 'center' }} pointerEvents="none">
        <View style={{ height: 4, borderRadius: 2, backgroundColor: Colors.border }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: Colors.primary, width: `${position * 100}%` }} />
        </View>
        <View style={{ position: 'absolute', left: `${position * 100}%`, marginLeft: -HANDLE / 2, width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, backgroundColor: Colors.primary, borderWidth: 3, borderColor: Colors.white }} />
      </View>
    </View>
  );
}
