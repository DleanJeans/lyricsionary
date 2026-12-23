import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, Platform, ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { sheetInset } from '../utils/sheetInset';
import { dragSheet, settlesUp, takesDrag } from '../utils/sheetDrag';

// How much of the screen the sheet can take, resting and dragged up
const RESTING = 0.45;
const EXPANDED = 0.8;
// How far the handle is dragged before it counts
const DRAG = 40;
// Sliding up into place, and growing or shrinking, takes a second; closing is quicker
const SLIDE_MS = 1000;
const CLOSE_MS = 250;
const easing = Easing.out(Easing.cubic);
// The handle area and the top border, above the scrolling content
const HANDLE_HEIGHT = 19;

/**
 * Learn on a phone: the word card sits in a sheet over the bottom of the lyrics instead of above them, so
 * nothing above the lyrics moves and they keep most of the screen. It slides up into place over the
 * lyrics (moving, not resizing them, so it stays smooth) and tells onHeight how much it covers once it
 * settles, for the lyrics to scroll clear of it. It takes at most about half the screen and scrolls
 * inside; dragging its handle up gives it more room, and dragging it down closes it. With closing, it
 * slides back down and calls onClosed. It sits in from the screen's sides as far as the screen's content
 * (the slimmer frame the reader's sheet had, LYR-224), so a song's and a book's sheets look the same.
 *
 * With growOnScroll (the display settings, LYR-258) a swipe up on the content pulls the sheet up before it
 * scrolls, and a swipe down from the content's top brings it back down.
 */
export default function WordSheet({
  children,
  onClose,
  resetKey,
  closing = false,
  onClosed,
  onHeight,
  name = 'word card',
  parentInset = 0,
  bottomInset = 0,
  resting = RESTING,
  expandedTo = EXPANDED,
  topInset = 0,
  growOnScroll = false,
}: {
  children: ReactNode;
  /** What the sheet holds, for screen readers on its handle */
  name?: string;
  onClose?: () => void;
  resetKey?: string | null;
  closing?: boolean;
  onClosed?: () => void;
  onHeight?: (height: number) => void;
  /** How far the sheet's parent already sits in from the screen's sides, e.g. a padded ScreenWrapper's SCREEN_PADDING */
  parentInset?: number;
  /** Room under the content when nothing sits below the sheet (e.g. the tab bar is hidden), so buttons clear the system navbar */
  bottomInset?: number;
  /** How much of the screen the sheet takes resting */
  resting?: number;
  /** How much of the screen it takes pulled up; 'full' covers everything its parent shows */
  expandedTo?: number | 'full';
  growOnScroll?: boolean;
  /** With expandedTo 'full', how much of the parent's top stays in sight, e.g. down to a book's chapter select */
  topInset?: number;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  // A new word opens resting
  useEffect(() => setExpanded(false), [resetKey]);

  // Off screen until its height is known, then slides up from just below
  const translateY = useSharedValue(windowHeight);
  const sheetHeight = useRef(0);
  const shown = useRef(false);
  // The parent's height, for a sheet that covers all of it
  const [parentHeight, setParentHeight] = useState(0);
  const fullHeight = expandedTo === 'full' ? (parentHeight ? parentHeight - topInset - HANDLE_HEIGHT : windowHeight * EXPANDED) : windowHeight * expandedTo;
  const restHeight = Math.min(windowHeight * resting, fullHeight);
  const maxHeight = useSharedValue(restHeight);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const contentHeight = useRef(0);
  const settle = (up: boolean) => {
    maxHeight.value = withTiming(up ? fullHeight : restHeight, { duration: growOnScroll ? CLOSE_MS : SLIDE_MS, easing });
  };
  useEffect(() => {
    settle(expanded);
    if (growOnScroll && !expanded) scrollRef.current?.scrollTo({ y: 0, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, restHeight, fullHeight]);

  const content = useRef({ expanded, restHeight, fullHeight, settle });
  content.current = { expanded, restHeight, fullHeight, settle };
  // Where a drag over the content started from, and where it has got to
  const drag = useRef({ start: 0, height: 0 });
  const contentPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => takesDrag(g, content.current.expanded, scrollY.current),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const { expanded: up, restHeight: rest, fullHeight: full } = content.current;
        const start = Math.min(up ? full : rest, contentHeight.current || full);
        drag.current = { start, height: start };
      },
      onPanResponderMove: (_e, g) => {
        const { restHeight: rest, fullHeight: full } = content.current;
        const limit = Math.min(full, contentHeight.current || full);
        const next = dragSheet(drag.current.start, g.dy, Math.min(rest, limit), limit);
        drag.current.height = next.height;
        maxHeight.value = next.height;
        scrollRef.current?.scrollTo({ y: next.scroll, animated: false });
      },
      onPanResponderRelease: (_e, g) => {
        const { restHeight: rest, fullHeight: full } = content.current;
        const limit = Math.min(full, contentHeight.current || full);
        const up = settlesUp(drag.current.height, g.vy, Math.min(rest, limit), limit);
        setExpanded(up);
        content.current.settle(up);
      },
      onPanResponderTerminate: () => content.current.settle(content.current.expanded),
    })
  ).current;
  // A mouse wheel on the web pulls it up too: the content doesn't scroll until then
  const wheel = Platform.OS === 'web' && growOnScroll
    ? { onWheel: (e: { deltaY: number }) => { if (!content.current.expanded && e.deltaY > 0) setExpanded(true); } }
    : null;

  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  useEffect(() => {
    if (!closing) {
      if (shown.current) translateY.value = withTiming(0, { duration: CLOSE_MS, easing });
      return;
    }
    translateY.value = withTiming(sheetHeight.current, { duration: CLOSE_MS, easing });
    const timer = setTimeout(() => onClosedRef.current?.(), CLOSE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  // The height it covers goes out once it stops changing, not on every frame of growing
  const heightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (heightTimer.current) clearTimeout(heightTimer.current);
    onHeightRef.current?.(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onHeightRef = useRef(onHeight);
  onHeightRef.current = onHeight;
  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    sheetHeight.current = h;
    if (!shown.current && !closing) {
      shown.current = true;
      translateY.value = h;
      translateY.value = withTiming(0, { duration: SLIDE_MS, easing });
    }
    if (heightTimer.current) clearTimeout(heightTimer.current);
    heightTimer.current = setTimeout(() => onHeightRef.current?.(sheetHeight.current), 150);
  };

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const scrollStyle = useAnimatedStyle(() => ({ maxHeight: maxHeight.value }));

  const latest = useRef({ expanded, onClose });
  latest.current = { expanded, onClose };
  const pan = useRef(
    PanResponder.create({
      // A tap goes to the handle's button; a drag is taken from it
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dy) > 6,
      onPanResponderRelease: (_e, g) => {
        const { expanded: up, onClose: close } = latest.current;
        if (g.dy < -DRAG) setExpanded(true);
        else if (g.dy > DRAG) {
          if (up) setExpanded(false);
          else close?.();
        }
      },
    })
  ).current;

  return (
    <>
    {expandedTo === 'full' && (
      <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setParentHeight(e.nativeEvent.layout.height)} />
    )}
    <Animated.View style={[styles.sheet, sheetInset(parentInset), sheetStyle]} onLayout={onLayout}>
      <View {...pan.panHandlers}>
        <TouchableOpacity
          onPress={() => setExpanded((v) => !v)}
          style={styles.handleArea}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={expanded ? `Make the ${name} smaller` : `Make the ${name} bigger`}
        >
          <View style={styles.handle} />
        </TouchableOpacity>
      </View>
      <View {...(growOnScroll ? contentPan.panHandlers : null)} {...(wheel as object)}>
      <Animated.ScrollView
        ref={scrollRef as never}
        scrollEnabled={!growOnScroll || expanded}
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        onContentSizeChange={(_w, h) => { contentHeight.current = h; }}
        style={scrollStyle}
        contentContainerStyle={[styles.content, bottomInset ? { paddingBottom: 8 + bottomInset } : null]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        {children}
      </Animated.ScrollView>
      </View>
    </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  handleArea: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceLight,
  },
  content: {
    paddingBottom: 8,
  },
});
