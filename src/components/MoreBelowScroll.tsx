import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { hasMoreBelow } from '../utils/moreBelow';

const BOB_MS = 650;
const BOB_PX = 6;

/** The circled down arrow, floating up and down */
function FloatingArrow({ onPress }: { onPress: () => void }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withRepeat(withTiming(-BOB_PX, { duration: BOB_MS, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [lift]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.spot} pointerEvents="box-none">
      <Animated.View style={bob}>
        <TouchableOpacity style={styles.circle} onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel="More below, scroll down">
          <Ionicons name="arrow-down" size={20} color={Colors.primaryLight} />
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
}

type Props = ScrollViewProps & {
  /** Whether to point at what's below; the arrow still shows only while something is */
  arrow: boolean;
  wrapStyle?: StyleProp<ViewStyle>;
};

/** A ScrollView with a floating arrow over its bottom edge while there's more to scroll to (LYR-399) */
export default function MoreBelowScroll({ arrow, wrapStyle, children, ...props }: Props) {
  const scroll = useRef<ScrollView>(null);
  const sizes = useRef({ offset: 0, viewport: 0, content: 0 });
  const [more, setMore] = useState(false);
  const update = useCallback((next: Partial<typeof sizes.current>) => {
    const s = Object.assign(sizes.current, next);
    setMore(hasMoreBelow(s.offset, s.viewport, s.content));
  }, []);
  return (
    <View style={[styles.wrap, wrapStyle]}>
      <ScrollView
        {...props}
        ref={scroll}
        scrollEventThrottle={32}
        onScroll={(e) => update({ offset: e.nativeEvent.contentOffset.y })}
        onLayout={(e) => update({ viewport: e.nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => update({ content })}
      >
        {children}
      </ScrollView>
      {arrow && more ? <FloatingArrow onPress={() => scroll.current?.scrollToEnd({ animated: true })} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // What a ScrollView takes on its own, so wrapping one doesn't change the layout
  wrap: { flexGrow: 1, flexShrink: 1 },
  spot: { position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
});
