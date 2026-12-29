import React from 'react';
import { ActivityIndicator, FlatList, Platform, ScrollView, StyleSheet, TouchableOpacity, View, type NativeScrollEvent, type FlatListProps, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Colors } from '../constants/theme';
import { useGlassRoom, type GlassHeader } from '../hooks/useGlassHeader';
import { Glass, OVER_TEXT_BARS } from '../navigation/floatingTabBar';
import { GLASS_BAR_GAP, GLASS_BAR_HEIGHT, GLASS_FADE_BELOW, GLASS_ICON, SOLID_BAR_BELOW, SOLID_BAR_OVER, SOLID_PILL, glassFade, glassFadeOpacity, glassHiddenAfter } from '../utils/glassHeader';
import { useFullPageList } from '../services/fullPage';
import PageList from './PageList';
import { gradientStyle } from '../utils/gradientStyle';
import { scrolledTo } from '../utils/hidingRows';

/**
 * The pieces of the Liquid Glass headers of Read, Song, the Library and Words (LYR-566, useGlassHeader). Each takes the
 * `glass` of its screen, and without one draws what the screen drew before. On Android the glass is a solid bar.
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
export function GlassBar({ glass, side, children }: { glass: Pick<GlassHeader, 'hidden' | 'top'>; /** In from the edges of the header it's in */ side: number; children: React.ReactNode }) {
  const { hidden, top } = glass;
  const shown = useAnimatedStyle(() => ({ opacity: glassFadeOpacity(hidden.value) }));
  return (
    <View style={styles.over} pointerEvents="box-none">
      {OVER_TEXT_BARS === 'solid' ? (
        // Android: the full width, a little lighter with a line under it once the text runs behind. It starts a little
        // over the screen's edge: rounded to whole pixels, it left a row of text showing there
        <View style={[styles.solid, { top: -top - SOLID_BAR_OVER, height: SOLID_BAR_OVER + top + GLASS_BAR_HEIGHT + SOLID_BAR_BELOW, left: side - 16, right: side - 16 }]}>
          <Animated.View style={[styles.lifted, shown]} />
        </View>
      ) : (
        <Animated.View
          pointerEvents="none"
          style={[styles.fade, { top: -top, height: top + GLASS_BAR_HEIGHT + GLASS_FADE_BELOW, left: side - 16, right: side - 16 }, gradientStyle(Platform.OS, glassFade(top)), shown]}
        />
      )}
      <View style={[styles.bar, { left: side, right: side }]} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

/** One piece of glass, as tall as the bar; a plain lighter fill on a solid bar */
export function GlassPill({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (!Glass) return OVER_TEXT_BARS ? <View style={[styles.pill, styles.solidPill, style]}>{children}</View> : null;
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
  /** A spinner in the icon's place, and it can't be pressed */
  busy?: boolean;
  onPress: () => void;
  /** For a popover that points at the button */
  anchor?: React.RefObject<View | null>;
}

/** A round button on a piece of glass */
export function GlassButton({ icon, label, on, busy, onPress, anchor }: Omit<GlassAction, 'key'>) {
  return (
    <View ref={anchor} collapsable={false} style={styles.actionRoom}>
      <TouchableOpacity style={[styles.action, on && styles.actionOn]} hitSlop={ACTION_SLOP} onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on, busy: !!busy }}>
        {busy ? <ActivityIndicator size="small" color={GLASS_ICON} /> : <Ionicons name={icon} size={18} color={on ? Colors.white : GLASS_ICON} />}
      </TouchableOpacity>
    </View>
  );
}

/** The header's round buttons in one shared piece of glass, with a screen's own after them */
export function GlassActions({ actions, children }: { actions: GlassAction[]; children?: React.ReactNode }) {
  return (
    <GlassPill style={styles.actions}>
      {actions.map(({ key, ...action }) => (
        <GlassButton key={key} {...action} />
      ))}
      {children}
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

/** The header follows a finger's scrolling, and the screen still hears of it */
function useFollow(glass: GlassHeader, { onScroll, onScrollBeginDrag }: Pick<ScrollViewProps, 'onScroll' | 'onScrollBeginDrag'>) {
  const { hidden, pinned, height } = glass;
  const last = useSharedValue(0);
  const byHand = useSharedValue(false);
  const latest = React.useRef({ onScroll, onScrollBeginDrag });
  latest.current = { onScroll, onScrollBeginDrag };
  const tellScroll = React.useCallback((nativeEvent: NativeScrollEvent) => latest.current.onScroll?.({ nativeEvent } as NativeSyntheticEvent<NativeScrollEvent>), []);
  const tellDrag = React.useCallback((nativeEvent: NativeScrollEvent) => latest.current.onScrollBeginDrag?.({ nativeEvent } as NativeSyntheticEvent<NativeScrollEvent>), []);
  return useAnimatedScrollHandler(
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
}

function FollowedScroll({ glass, scrollRef, style, children, onScroll, onScrollBeginDrag, ...props }: ScrollViewProps & { glass: GlassHeader; scrollRef?: React.Ref<ScrollView> }) {
  const room = useGlassRoom(glass);
  const follow = useFollow(glass, { onScroll, onScrollBeginDrag });
  return (
    <Animated.ScrollView ref={scrollRef as React.Ref<Animated.ScrollView>} {...props} style={[style, room > 0 && { marginTop: -room }]} onScroll={follow} scrollEventThrottle={16}>
      <View collapsable={false} style={{ height: room }} />
      {children as ViewProps['children']}
    </Animated.ScrollView>
  );
}

type GlassListProps<T> = FlatListProps<T> & { glass: GlassHeader | null | undefined; /** Which of the screen's views it's in, each with a header of its own height */ view: string; ref?: React.Ref<FlatList<T>> };

/** A list inside a GlassPane: its rows start under the glass header, which follows its scrolling */
export function GlassList<T>({ glass, view, ref, ...props }: GlassListProps<T>) {
  return glass ? <FollowedList glass={glass} view={view} listRef={ref} {...props} /> : <PageList ref={ref} {...props} />;
}

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList) as unknown as typeof FlatList;

function FollowedList<T>({ glass, view, listRef, onScroll, onScrollBeginDrag, contentContainerStyle, ...props }: FlatListProps<T> & { glass: GlassHeader; view: string; listRef?: React.Ref<FlatList<T>> }) {
  const room = useGlassRoom(glass, view);
  const follow = useFollow(glass, { onScroll, onScrollBeginDrag });
  return <AnimatedFlatList<T> ref={listRef} {...props} contentContainerStyle={[contentContainerStyle, { paddingTop: room }]} onScroll={follow} scrollEventThrottle={16} {...useFullPageList()} />;
}

/** One view of a screen with a glass header. It reaches up behind the header, and what isn't a GlassList in it needs a GlassUnder */
export function GlassPane({ glass, view, style, children }: { glass: GlassHeader | null; view: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return glass ? <RaisedPane glass={glass} view={view} style={style}>{children}</RaisedPane> : <View style={style}>{children}</View>;
}

function RaisedPane({ glass, view, style, children }: { glass: GlassHeader; view: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const room = useGlassRoom(glass, view);
  return <View style={[style, { marginTop: -room }]}>{children}</View>;
}

/** What stays under a glass header, e.g. "No words found" */
export function GlassUnder({ glass, view, children }: { glass: GlassHeader | null; view: string; children: React.ReactNode }) {
  return glass ? <LoweredView glass={glass} view={view}>{children}</LoweredView> : <>{children}</>;
}

function LoweredView({ glass, view, children }: { glass: GlassHeader; view: string; children: React.ReactNode }) {
  return <View style={{ flex: 1, paddingTop: useGlassRoom(glass, view) }}>{children}</View>;
}

const styles = StyleSheet.create({
  // Over the text, which comes after it
  rows: { zIndex: 2 },
  ground: { position: 'absolute', bottom: 0, backgroundColor: Colors.background },
  gap: { height: GLASS_BAR_HEIGHT + GLASS_BAR_GAP },
  over: { position: 'absolute', top: 0, left: 0, right: 0, height: GLASS_BAR_HEIGHT, zIndex: 3 },
  fade: { position: 'absolute' },
  solid: { position: 'absolute', backgroundColor: Colors.background },
  lifted: { ...StyleSheet.absoluteFillObject, backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border },
  solidPill: { backgroundColor: SOLID_PILL },
  bar: { position: 'absolute', top: 0, height: GLASS_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pill: { height: GLASS_BAR_HEIGHT, borderRadius: GLASS_BAR_HEIGHT / 2 },
  // Narrower on a small iPhone, where the switch with its review count leaves less room
  actions: { flexDirection: 'row', padding: 4, flexShrink: 1 },
  actionRoom: { width: 36, minWidth: 28, flexShrink: 1 },
  action: { height: GLASS_BAR_HEIGHT - 8, borderRadius: GLASS_BAR_HEIGHT / 2, alignItems: 'center', justifyContent: 'center' },
  actionOn: { backgroundColor: Colors.primary },
});
