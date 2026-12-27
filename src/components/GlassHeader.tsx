import React from 'react';
import { Platform, ScrollView, StyleSheet, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Colors } from '../constants/theme';
import { useGlassRoom, type GlassHeader } from '../hooks/useGlassHeader';
import { Glass } from '../navigation/floatingTabBar';
import { GLASS_BAR_GAP, GLASS_BAR_HEIGHT, GLASS_FADE_BELOW, GLASS_ICON, glassFade, glassFadeOpacity, glassHiddenAfter } from '../utils/glassHeader';
import { gradientStyle } from '../utils/gradientStyle';
import { scrolledTo } from '../utils/hidingRows';

/**
 * The pieces of Read's and Song's Liquid Glass header (LYR-566, useGlassHeader). Each takes the `glass` of its screen,
 * and without one draws what the screen drew before.
 */

/** Plain rows of the header: over the text on a background of their own, and slid up behind the glass as it scrolls */
export function GlassRows({ glass, first = false, bleed = 0, style, children }: { glass: GlassHeader | null; /** The top rows, whose background reaches up to the screen's edge, under the clock */ first?: boolean; /** How far the header sits in from the screen's sides */ bleed?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (!glass) return <>{children}</>;
  return <SlidingRows glass={glass} first={first} bleed={bleed} style={style}>{children}</SlidingRows>;
}

function SlidingRows({ glass, first, bleed, style, children }: { glass: GlassHeader; first: boolean; bleed: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { hidden, on, top } = glass;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: on ? -hidden.value : 0 }] }), [on]);
  return (
    <Animated.View style={[style, styles.rows, slide]} pointerEvents="box-none">
      {on && <View style={[styles.ground, { top: first ? -top : 0, left: -bleed, right: -bleed }]} />}
      {children}
    </Animated.View>
  );
}

/** Keeps the glass's place at the top of the plain rows */
export const GlassGap = () => <View style={styles.gap} pointerEvents="none" />;

/** The glass row, which stays while the text and the plain rows pass behind it, with a soft fade up to the screen's top */
export function GlassBar({ glass, side, children }: { glass: GlassHeader; /** In from the edges of the header it's in */ side: number; children: React.ReactNode }) {
  const { hidden, top } = glass;
  const shown = useAnimatedStyle(() => ({ opacity: glassFadeOpacity(hidden.value) }));
  return (
    <View style={styles.over} pointerEvents="box-none">
      <Animated.View
        pointerEvents="none"
        style={[styles.fade, { top: -top, height: top + GLASS_BAR_HEIGHT + GLASS_FADE_BELOW, left: side - 16, right: side - 16 }, gradientStyle(Platform.OS, glassFade(top)), shown]}
      />
      <View style={[styles.bar, { left: side, right: side }]} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

/** One piece of glass, as tall as the bar */
export function GlassPill({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (!Glass) return null;
  return (
    <Glass style={[styles.pill, style]} colorScheme="dark" glassEffectStyle="regular">
      {children}
    </Glass>
  );
}

export interface GlassAction {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** A plain fill, never glass on glass */
  on?: boolean;
  onPress: () => void;
  /** For a popover that points at the button */
  anchor?: React.RefObject<View | null>;
}

/** The header's round buttons in one shared piece of glass */
export function GlassActions({ actions }: { actions: GlassAction[] }) {
  return (
    <GlassPill style={styles.actions}>
      {actions.map(({ key, icon, label, on, onPress, anchor }) => (
        <View key={key} ref={anchor} collapsable={false} style={styles.actionRoom}>
          <TouchableOpacity style={[styles.action, on && styles.actionOn]} hitSlop={ACTION_SLOP} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }}>
            <Ionicons name={icon} size={18} color={on ? Colors.white : GLASS_ICON} />
          </TouchableOpacity>
        </View>
      ))}
    </GlassPill>
  );
}
const ACTION_SLOP = { top: 6, bottom: 8, left: 0, right: 0 };

/** Right before the text, or around it: tells the header where that is */
export function GlassPlace({ glass, part = 'list' }: { glass: GlassHeader | null; part?: string }) {
  return glass ? <View collapsable={false} pointerEvents="none" onLayout={(e) => glass.place(part, e.nativeEvent.layout.y)} /> : null;
}

type GlassScrollProps = ScrollViewProps & { glass: GlassHeader | null | undefined; ref?: React.Ref<ScrollView> };

/** The text's ScrollView. Under a glass header it reaches up to the screen's top, and the header follows its scrolling */
export function GlassScroll({ glass, ref, ...props }: GlassScrollProps) {
  return glass ? <FollowedScroll glass={glass} scrollRef={ref} {...props} /> : <ScrollView ref={ref} {...props} />;
}

function FollowedScroll({ glass, scrollRef, style, children, onScroll, onScrollBeginDrag, ...props }: ScrollViewProps & { glass: GlassHeader; scrollRef?: React.Ref<ScrollView> }) {
  const room = useGlassRoom(glass);
  const { hidden, pinned, height } = glass;
  const last = useSharedValue(0);
  const byHand = useSharedValue(false);
  const latest = React.useRef({ onScroll, onScrollBeginDrag });
  latest.current = { onScroll, onScrollBeginDrag };
  const tellScroll = React.useCallback((nativeEvent: NativeScrollEvent) => latest.current.onScroll?.({ nativeEvent } as NativeSyntheticEvent<NativeScrollEvent>), []);
  const tellDrag = React.useCallback((nativeEvent: NativeScrollEvent) => latest.current.onScrollBeginDrag?.({ nativeEvent } as NativeSyntheticEvent<NativeScrollEvent>), []);
  const follow = useAnimatedScrollHandler(
    {
      onBeginDrag: (e) => {
        byHand.value = true;
        scheduleOnRN(tellDrag, e);
      },
      onScroll: (e) => {
        const y = scrolledTo(e.contentOffset.y, e.contentSize.height, e.layoutMeasurement.height);
        if (!pinned.value) hidden.value = glassHiddenAfter(hidden.value, last.value, y, height.value, byHand.value);
        last.value = y;
        scheduleOnRN(tellScroll, e);
      },
      onEndDrag: (e) => {
        // A finger lifted without a throw: nothing says when that scroll ended
        if (Math.abs(e.velocity?.y ?? 0) < 0.05) byHand.value = false;
      },
      onMomentumEnd: () => {
        byHand.value = false;
      },
    },
    [tellScroll, tellDrag],
  );
  return (
    <Animated.ScrollView ref={scrollRef as React.Ref<Animated.ScrollView>} {...props} style={[style, room > 0 && { marginTop: -room }]} onScroll={follow} scrollEventThrottle={16}>
      <View collapsable={false} style={{ height: room }} />
      {children as ViewProps['children']}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  // Over the text, which comes after it
  rows: { zIndex: 2 },
  ground: { position: 'absolute', bottom: 0, backgroundColor: Colors.background },
  gap: { height: GLASS_BAR_HEIGHT + GLASS_BAR_GAP },
  over: { position: 'absolute', top: 0, left: 0, right: 0, height: GLASS_BAR_HEIGHT, zIndex: 3 },
  fade: { position: 'absolute' },
  bar: { position: 'absolute', top: 0, height: GLASS_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pill: { height: GLASS_BAR_HEIGHT, borderRadius: GLASS_BAR_HEIGHT / 2 },
  // Narrower on a small iPhone, where the switch with its review count leaves less room
  actions: { flexDirection: 'row', padding: 4, flexShrink: 1 },
  actionRoom: { width: 36, minWidth: 28, flexShrink: 1 },
  action: { height: GLASS_BAR_HEIGHT - 8, borderRadius: GLASS_BAR_HEIGHT / 2, alignItems: 'center', justifyContent: 'center' },
  actionOn: { backgroundColor: Colors.primary },
});
