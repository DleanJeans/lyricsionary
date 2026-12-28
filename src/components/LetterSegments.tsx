import React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';

function Fill({ on, color }: { on: boolean; color: string }) {
  const width = useSharedValue(on ? 1 : 0);
  React.useEffect(() => {
    width.value = withTiming(on ? 1 : 0, { duration: 350 });
  }, [on, width]);
  const style = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return <Animated.View style={[{ height: '100%', borderRadius: 2, backgroundColor: color }, style]} />;
}

/** Thin bars in a row, filling as they're done: a lesson, a round, a letter's four steps. `false` is a miss, `null` not done */
export default function LetterSegments({ done, height = 4 }: { done: (boolean | null)[]; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3, alignSelf: 'stretch' }}>
      {done.map((d, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: 2, backgroundColor: 'rgba(255, 255, 255, 0.12)' }}>
          <Fill on={d !== null} color={d === false ? Colors.danger : Colors.success} />
        </View>
      ))}
    </View>
  );
}
