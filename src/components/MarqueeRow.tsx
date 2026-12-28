import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { sidewaysTouch } from '../utils/sidewaysTouch';

/**
 * A row that keeps its content on one line: when it's wider than the room it has, it slowly scrolls to
 * the end and back, so a long song and artist name can be read in full. It slides the content with a
 * transform on the native driver (scrolling a ScrollView from JS every frame was laggy)
 */
export default function MarqueeRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const offset = useRef(new Animated.Value(0)).current;
  const [room, setRoom] = useState(0);
  const [width, setWidth] = useState(0);
  const overflow = width - room;

  useEffect(() => {
    if (overflow <= 1) return;
    offset.setValue(0);
    const duration = Math.max(1500, overflow * 30);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1500),
        Animated.timing(offset, { toValue: -overflow, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(1200),
        Animated.timing(offset, { toValue: 0, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [overflow, offset]);

  // The ScrollView only measures the content (its size can exceed the room); the content slides by transform
  return (
    <ScrollView
      horizontal
      scrollEnabled={false}
      {...(overflow > 1 ? sidewaysTouch : {})}
      showsHorizontalScrollIndicator={false}
      style={[styles.scroll, style]}
      contentContainerStyle={styles.contentBox}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      onContentSizeChange={(w) => setWidth(w)}
    >
      <Animated.View style={[styles.content, { transform: [{ translateX: offset }] }]}>{children}</Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  contentBox: { alignItems: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
