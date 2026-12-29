import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Dimensions, Platform, ScrollView, StyleSheet, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent, type GestureResponderEvent, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedRef, useAnimatedStyle, useDerivedValue, useScrollOffset, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { asksPanelBack, cardsOnScreen, followTo, hasMoreBelow, isAtEnd, isStillBelow, pointsBelow, showsWhole, SWIPE_UP, type CardsPlace, type ShownArea } from '../utils/moreBelow';
import { endRoom, offsetShowing, panelHidden, type PanelScroll } from '../utils/panelSlide';
import { Text } from './Text';

const BOB_MS = 650;
const BOB_PX = 6;

/** Layout animations (the options growing, the cards popping in) are over by then */
const SETTLE_MS = 700;
/** A scroll that follows the cards is over by then */
const FOLLOW_MS = 500;
/** How long after a wheel or touch move, or the end of a drag, a scroll still comes from it */
const HAND_MS = 300;
// The browser would move the scroll by itself, without a tween, when the cards grow
const WEB_STYLE = { overflowAnchor: 'none' } as unknown as ViewStyle;
/** After the cards change size, how long layout news still coming in (on a phone it can be late, in any order) makes the scroll follow again */
const LATE_MS = 2000;
/** The skills panel's slide, when it isn't the scroll or a finger that moves it */
const PANEL_MS = 260;
/** The arrow waits this long, so it doesn't flash while cards change and before the scroll follows them */
const APPEAR_MS = 200;
/** What the floating arrow covers of the view's bottom: its circle, its gap and its bobbing */
const ARROW_ROOM = 36 + 4 + BOB_PX;

/** An element of the scroll view that may start under its bottom edge; `points` for a bonus Speaking quiz */
type Mark = { node: View; points?: number };

/** Lets the elements inside the scroll view say where they are (LYR-400, LYR-409) */
const BelowContext = createContext<{
  add: (mark: Mark) => () => void;
  locate: () => void;
  /** The cards to follow, null once they're gone */
  setCards: (node: View | null) => void;
  /** They changed size */
  cardsChanged: () => void;
  /** They were pressed */
  cardsPressed: () => void;
  /** They were tapped, not swiped over */
  cardsTapped: () => void;
  shownArea: () => Promise<ShownArea | null>;
} | null>(null);

/**
 * What of the window the scroll around an element shows, above the arrow and whatever lies over its bottom;
 * the whole window outside a MoreBelowScroll, null while the scroll isn't laid out
 */
export function useShownArea(): () => Promise<ShownArea | null> {
  const scroll = useContext(BelowContext);
  return useCallback(() => scroll?.shownArea() ?? Promise.resolve({ top: 0, bottom: Dimensions.get('window').height }), [scroll]);
}

/**
 * For an element's own View: the arrow shows only while an element marked with this is wholly off screen.
 * With `points`, for the Speaking quiz's box, the arrow then widens into a pill naming them.
 */
export function useBelowMark(points?: number) {
  const scroll = useContext(BelowContext);
  const remove = useRef<(() => void) | undefined>(undefined);
  const ref = useCallback(
    (node: View | null) => {
      remove.current?.();
      remove.current = node ? scroll?.add({ node, points }) : undefined;
    },
    [scroll, points],
  );
  return { ref, onLayout: scroll?.locate, collapsable: false };
}

/** Marks the element it's put in, at its top. Any element that can be the last one in a MoreBelowScroll needs it. */
export function BelowMark() {
  return <View {...useBelowMark()} style={styles.mark} pointerEvents="none" />;
}

/** Where the finger is: the web's touch events have it only in their list of touches */
const finger = (e: GestureResponderEvent) => (e.nativeEvent.changedTouches?.[0] as unknown as { pageX: number; pageY: number } | undefined) ?? e.nativeEvent;

/**
 * The cards at the bottom that shrink and expand as they're used (the bonus Speaking quiz and what comes after it):
 * the scroll follows them, so they don't end up cut off (LYR-412). One per MoreBelowScroll.
 */
export function FollowedCards({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const scroll = useContext(BelowContext);
  const height = useRef<number | null>(null);
  const down = useRef({ x: 0, y: 0 });
  // A mouse on the web has no touches
  const webClick = Platform.OS === 'web' ? { onClick: () => scroll?.cardsTapped() } : undefined;
  return (
    <View
      ref={scroll?.setCards}
      collapsable={false}
      style={style}
      onLayout={(e) => {
        const was = height.current;
        height.current = e.nativeEvent.layout.height;
        // Not when they first show: the answer above them is what's read first
        if (was !== null && Math.abs(was - height.current) > 1) scroll?.cardsChanged();
      }}
      {...webClick}
      onTouchStart={(e) => {
        const { pageX, pageY } = finger(e);
        down.current = { x: pageX, y: pageY };
      }}
      // A scroll or swipe cancels the touch, or ends it away from where it began
      onTouchEnd={(e) => {
        const { pageX, pageY } = finger(e);
        if (Math.hypot(pageX - down.current.x, pageY - down.current.y) < SWIPE_UP / 2) scroll?.cardsTapped();
      }}
      // Only listens: the press goes on to what's in the cards
      onStartShouldSetResponderCapture={() => {
        scroll?.cardsPressed();
        return false;
      }}
    >
      {children}
    </View>
  );
}

/** The circled down arrow, floating up and down; a pill when it points at a bonus Speaking quiz */
function FloatingArrow({ bonus, onPress, covered }: { bonus: number | null; onPress: () => void; covered: SharedValue<number> }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withRepeat(withTiming(-BOB_PX, { duration: BOB_MS, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [lift]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  // Above what lies over the scroll's bottom
  const above = useAnimatedStyle(() => ({ bottom: 4 + covered.value }));
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.spot, above]} pointerEvents="box-none">
      <Animated.View style={bob}>
        <Animated.View layout={LinearTransition.duration(200)}>
          <TouchableOpacity
            style={[styles.circle, bonus !== null && styles.pill]}
            onPress={onPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={bonus !== null ? `Say it below for ${bonus} Speaking points, scroll to it` : 'More below, scroll down'}
          >
            {bonus !== null ? (
              <>
                <Ionicons name="mic-outline" size={18} color={Colors.primaryLight} />
                <Text style={styles.pillText}>Say it</Text>
                <Text style={styles.pillPoints}>+{bonus}</Text>
              </>
            ) : null}
            <Ionicons name="arrow-down" size={bonus !== null ? 18 : 20} color={Colors.primaryLight} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

type Props = ScrollViewProps & {
  /** Whether to point at what's below; the arrow still shows only while an element is wholly below */
  arrow: boolean;
  wrapStyle?: StyleProp<ViewStyle>;
  handle?: React.Ref<MoreBelowHandle>;
  /** What sits under the scroll: the progress bar and Look up / Next */
  footer?: React.ReactNode;
  /**
   * The Skills panel, under the footer. While there are FollowedCards it goes down with them as far as the quiz is
   * scrolled, the footer riding on it (LYR-413, LYR-621)
   */
  panel?: React.ReactNode;
  /** A hook saying to keep the panel up whatever the scroll, while something plays on it */
  usePanelHeld?: () => boolean;
  /** The column's gap, between the scroll and the footer and within it */
  columnGap?: number;
  /** Whether the footer keeps that gap above it */
  footerGap?: boolean;
  /** Behind the footer and panel, which lie over the scroll */
  dockColor?: string;
  dockStyle?: StyleProp<ViewStyle>;
};

export interface MoreBelowHandle {
  /** While the arrow shows, scrolls to the bottom and says so; else does nothing (LYR-418) */
  toBottomIfMore: () => boolean;
  /** Back to the top at once, for what takes the content's place (LYR-427) */
  toTop: () => void;
}

const neverHeld = () => false;

/** A ScrollView with a floating arrow over its bottom edge while an element is still wholly below it (LYR-399, LYR-409) */
export default function MoreBelowScroll({ arrow, wrapStyle, handle, children, footer, panel, usePanelHeld = neverHeld, columnGap = 0, footerGap = true, dockColor, dockStyle, contentContainerStyle, ...props }: Props) {
  const scroll = useAnimatedRef<Animated.ScrollView>();
  // The scroll view's offset and heights; `content` is without the room left at its end
  const sizes = useRef({ offset: 0, viewport: 0, content: 0 });
  // Each marked element's top in the content, once measured; scrolling doesn't change it
  const marks = useRef(new Map<Mark, number | undefined>());
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cards = useRef<{ node: View; place?: CardsPlace } | null>(null);
  const atEnd = useRef(false);
  // Scrolled by hand to where the cards' bottom doesn't show: they're left alone until pressed
  const away = useRef(false);
  // Until when a scroll counts as done by hand: the content shrinking and our own scrolls send scroll events too
  const handUntil = useRef(0);
  // When the cards last changed size
  const changedAt = useRef(0);
  const rising = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const risen = useRef(false);
  const following = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const appear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [bonus, setBonus] = useState<number | null>(null);
  const pointing = arrow && more;
  const pointingNow = useRef(pointing);
  pointingNow.current = pointing;
  // Around the scroll, to tell where on the window it shows
  const frame = useRef<View>(null);

  // The panel's height, whether there are cards for it to make room for, and whether it was swiped back up over them
  const [panelHeight, setPanelHeight] = useState(0);
  const [hasCards, setHasCards] = useState(false);
  const [asked, setAsked] = useState(false);
  const [measured, setMeasured] = useState({ viewport: 0, content: 0 });
  const height = panel ? panelHeight : 0;
  const panelHeld = usePanelHeld();
  // Pulled back up by the swipe: the panel stays until the cards are tapped or others take their place (LYR-575)
  const moves = hasCards && !panelHeld && !asked && height > 0;
  const room = endRoom({ ...measured, panel: height }, moves);
  const applied = useRef(0);
  applied.current = room;
  const geometry = useRef<PanelScroll & { moves: boolean }>({ viewport: 0, content: 0, panel: 0, moves: false });
  geometry.current = { viewport: sizes.current.viewport, content: sizes.current.content, panel: height, moves };

  // The same on the UI thread, where the panel follows the scroll without waiting for JavaScript
  const offset = useScrollOffset(scroll);
  const shared = useSharedValue<PanelScroll>({ viewport: 0, content: 0, panel: 0 });
  const synced = useSharedValue(0);
  // How far a finger has pulled the panel back up
  const pull = useSharedValue(0);
  useEffect(() => {
    shared.value = { ...measured, panel: height };
  }, [measured, height, shared]);
  useEffect(() => {
    // Slides to where the scroll has it, then moves with it
    synced.value = moves ? withTiming(1, { duration: PANEL_MS, easing: Easing.out(Easing.cubic) }) : 0;
  }, [moves, synced]);
  const hidden = useDerivedValue(() => Math.max(0, panelHidden(offset.value, shared.value) * synced.value - pull.value));
  const covered = useDerivedValue(() => shared.value.panel - hidden.value);
  const dockSlide = useAnimatedStyle(() => ({ transform: [{ translateY: hidden.value }] }));
  // The content rides up with a panel pulled back, so nothing that was in sight ends up under it
  const contentRide = useAnimatedStyle(() => ({ transform: [{ translateY: -pull.value }] }));

  const hiddenNow = useCallback(() => (geometry.current.moves ? panelHidden(sizes.current.offset, geometry.current) : 0), []);
  // What of the view shows above the footer
  const visible = useCallback(() => ({ ...sizes.current, viewport: Math.max(0, sizes.current.viewport - geometry.current.panel + hiddenNow()) }), [hiddenNow]);

  useImperativeHandle(
    handle,
    () => ({
      toBottomIfMore: () => {
        if (pointing) scroll.current?.scrollToEnd({ animated: true });
        return pointing;
      },
      toTop: () => {
        clearTimeout(following.current);
        following.current = undefined;
        clearTimeout(rising.current);
        atEnd.current = false;
        away.current = false;
        changedAt.current = 0;
        sizes.current.offset = 0;
        setAsked(false);
        pull.value = 0;
        scroll.current?.scrollTo({ y: 0, animated: false });
      },
    }),
    [pointing, pull, scroll],
  );
  const point = useCallback((down: boolean) => {
    if (down) {
      appear.current ??= setTimeout(() => {
        appear.current = undefined;
        setMore(true);
      }, APPEAR_MS);
      return;
    }
    clearTimeout(appear.current);
    appear.current = undefined;
    setMore(false);
  }, []);
  const check = useCallback(() => {
    const at = cards.current?.place;
    const seen = visible();
    if (isAtEnd(seen)) atEnd.current = true;
    if (at && showsWhole(at, seen)) away.current = false;
    // No arrow for what the scroll is already on its way to
    if (following.current) return;
    const placed = [...marks.current].filter((m): m is [Mark, number] => m[1] !== undefined);
    point(pointsBelow(placed.map(([, top]) => top), seen));
    setBonus(placed.find(([mark, top]) => mark.points !== undefined && isStillBelow(top, seen))?.[0].points ?? null);
  }, [point, visible]);
  const follow = useCallback(() => {
    const at = cards.current?.place;
    if (!at || away.current || !cardsOnScreen(at, visible())) return;
    const g = geometry.current;
    const end = Math.max(0, g.content + endRoom(g, g.moves) - g.viewport);
    const showing = g.moves ? offsetShowing(at.top + at.height, g) : at.top + at.height - g.viewport + g.panel;
    const y = followTo(at, atEnd.current, visible(), { end, showing });
    if (y === null) return;
    scroll.current?.scrollTo({ y, animated: true });
    point(false);
    clearTimeout(following.current);
    following.current = setTimeout(() => {
      following.current = undefined;
      check();
    }, FOLLOW_MS);
  }, [check, point, scroll, visible]);
  const place = useCallback((then?: () => void) => {
    const content = (scroll.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
    if (!content) return;
    for (const mark of marks.current.keys()) {
      mark.node.measureLayout(content, (_x, top) => {
        if (!marks.current.has(mark)) return;
        marks.current.set(mark, top);
        check();
      });
    }
    const card = cards.current;
    card?.node.measureLayout(content, (_x, top, _w, h) => {
      if (cards.current !== card) return;
      card.place = { top, height: h };
      check();
      then?.();
    });
  }, [check, scroll]);
  // Now, and again once what's animating has settled
  const locate = useCallback(() => {
    // A frame later the content's new height is mostly known too; when it comes later still, this runs again
    const then = () => {
      if (atEnd.current || Date.now() - changedAt.current < LATE_MS) requestAnimationFrame(follow);
    };
    place(then);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => place(then), SETTLE_MS);
  }, [follow, place]);
  useEffect(() => check(), [check, height, moves]);
  useEffect(
    () => () => {
      clearTimeout(settle.current);
      clearTimeout(following.current);
      clearTimeout(appear.current);
      clearTimeout(rising.current);
    },
    [],
  );
  const update = (next: Partial<typeof sizes.current>) => {
    const s = Object.assign(sizes.current, next);
    // What Android does by itself when the content gets shorter, not always saying so
    if (next.offset === undefined) s.offset = Math.min(s.offset, Math.max(0, s.content + applied.current - s.viewport));
    Object.assign(geometry.current, { viewport: s.viewport, content: s.content });
    if (next.offset === undefined) setMeasured((was) => (was.viewport === s.viewport && was.content === s.content ? was : { viewport: s.viewport, content: s.content }));
    check();
  };
  const shownArea = useCallback(
    () =>
      new Promise<ShownArea | null>((done) => {
        if (!frame.current?.measureInWindow) return done(null);
        frame.current.measureInWindow((_x, top, _w, h) => {
          const covered = geometry.current.panel - hiddenNow() + (pointingNow.current ? ARROW_ROOM : 0);
          done(h > 0 ? { top, bottom: top + h - covered } : null);
        });
      }),
    [hiddenNow],
  );
  const below = useMemo(
    () => ({
      add: (mark: Mark) => {
        marks.current.set(mark, undefined);
        locate();
        return () => {
          marks.current.delete(mark);
          check();
        };
      },
      locate,
      setCards: (node: View | null) => {
        cards.current = node ? { node } : null;
        atEnd.current = false;
        away.current = false;
        clearTimeout(rising.current);
        setHasCards(!!node);
        setAsked(false);
        pull.value = 0;
        if (node) locate();
      },
      cardsChanged: () => {
        changedAt.current = Date.now();
        locate();
      },
      cardsPressed: () => {
        away.current = false;
        handUntil.current = 0;
      },
      cardsTapped: () => {
        changedAt.current = Date.now();
        setAsked(false);
        locate();
      },
      shownArea,
    }),
    [check, locate, pull, shownArea],
  );
  const asksNow = () => asksPanelBack(hiddenNow() > 0, visible());
  // The panel slides up, or on from where a finger left it, and the content rides up with it (LYR-575). Then the
  // room at the end grows to the whole panel and the scroll takes over the ride
  const panelBack = useCallback(() => {
    const to = hiddenNow();
    if (!to) return;
    pull.value = withTiming(to, { duration: PANEL_MS, easing: Easing.out(Easing.cubic) });
    clearTimeout(rising.current);
    rising.current = setTimeout(() => {
      risen.current = true;
      setAsked(true);
    }, PANEL_MS);
  }, [hiddenNow, pull]);
  const pulled = useCallback((by: number) => {
    pull.value = Math.min(Math.max(0, by), hiddenNow());
  }, [hiddenNow, pull]);
  const letGo = useCallback(() => {
    if (pull.value > SWIPE_UP) panelBack();
    else pull.value = withTiming(0, { duration: PANEL_MS });
  }, [panelBack, pull]);
  // Android tells JS nothing of a drag it can't scroll with, or takes the touch for its scroll, so a gesture
  // running beside the scroll's own watches for the swipe
  const fromEnd = useRef(false);
  const swipe = useMemo(
    () =>
      Gesture.Simultaneous(
        Gesture.Native(),
        Gesture.Pan()
          .runOnJS(true)
          .activeOffsetY(-SWIPE_UP)
          .onBegin(() => {
            fromEnd.current = asksPanelBack(hiddenNow() > 0, visible());
          })
          .onUpdate((e) => {
            if (fromEnd.current) pulled(-e.translationY);
          })
          .onEnd(() => {
            if (fromEnd.current) letGo();
          }),
      ),
    [hiddenNow, letGo, pulled, visible],
  );
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { y } = e.nativeEvent.contentOffset;
    // iOS bounces past the end even when everything fits, which is the swipe itself
    const end = Math.max(0, sizes.current.content + applied.current - sizes.current.viewport);
    const bounced = Platform.OS === 'ios' && y > end + SWIPE_UP && geometry.current.moves && sizes.current.offset >= end;
    update({ offset: y });
    if (bounced && !hasMoreBelow(visible())) {
      // The bounce has already pulled the panel as far as it went
      update({ offset: end });
      panelBack();
      update({ offset: y });
    }
    const at = cards.current?.place;
    if (!at || Date.now() > handUntil.current) return;
    atEnd.current = isAtEnd(visible());
    away.current = !showsWhole(at, visible());
  };
  const grabbed = (ms: number) => {
    handUntil.current = Date.now() + ms;
    changedAt.current = 0;
    clearTimeout(following.current);
    following.current = undefined;
  };
  // Web has no drag events; React Native's types don't know its wheel
  // Watched on the view around the scroll: a ScrollView on the web drops the start of a touch
  const touch = useRef({ y: 0, fromEnd: false });
  const wheeledAt = useRef(0);
  const webHand =
    Platform.OS === 'web'
      ? {
          onWheel: (e: { deltaY?: number; nativeEvent?: { deltaY?: number } }) => {
            // Only a new turn of the wheel: the one that scrolled the cards on doesn't bring the panel straight back
            const fresh = Date.now() - wheeledAt.current > HAND_MS;
            wheeledAt.current = Date.now();
            grabbed(HAND_MS);
            if (fresh && (e.nativeEvent?.deltaY ?? e.deltaY ?? 0) > 0 && asksNow()) panelBack();
          },
          onTouchStart: (e: GestureResponderEvent) => {
            touch.current = { y: finger(e).pageY, fromEnd: asksNow() };
          },
          onTouchMove: (e: GestureResponderEvent) => {
            grabbed(HAND_MS);
            if (touch.current.fromEnd) pulled(touch.current.y - finger(e).pageY);
          },
          onTouchEnd: () => {
            if (touch.current.fromEnd) letGo();
            touch.current.fromEnd = false;
          },
        }
      : undefined;
  // To the Speaking quiz's top when that's what's pointed at, else to the end
  const onArrow = () => {
    const quiz = bonus === null ? undefined : [...marks.current].find(([mark]) => mark.points !== undefined)?.[1];
    if (quiz === undefined) scroll.current?.scrollToEnd({ animated: true });
    else scroll.current?.scrollTo({ y: quiz - 8, animated: true });
  };
  const flat = StyleSheet.flatten(contentContainerStyle) as ViewStyle | undefined;
  const view = (
    <Animated.ScrollView
      {...props}
      style={[Platform.OS === 'web' && WEB_STYLE, props.style]}
      contentContainerStyle={contentContainerStyle}
      ref={scroll}
      scrollEventThrottle={16}
      onScroll={scrolled}
      onScrollBeginDrag={() => grabbed(Infinity)}
      onScrollEndDrag={(e) => {
        scrolled(e);
        handUntil.current = Date.now() + HAND_MS;
      }}
      // The fling that follows a drag is by hand too, an animated scroll isn't
      onMomentumScrollBegin={() => {
        if (Date.now() <= handUntil.current) handUntil.current = Infinity;
      }}
      onMomentumScrollEnd={(e) => {
        scrolled(e);
        handUntil.current = 0;
      }}
      onLayout={(e) => update({ viewport: e.nativeEvent.layout.height })}
      onContentSizeChange={(_, total) => {
        update({ content: total - applied.current });
        // The room for the panel pulled back is there: scrolled by as much as the content had ridden up
        if (risen.current) {
          risen.current = false;
          scroll.current?.scrollTo({ y: Math.max(0, total - sizes.current.viewport), animated: false });
          pull.value = 0;
        }
        locate();
      }}
    >
      <BelowContext.Provider value={below}>{children}</BelowContext.Provider>
      {/* The room for the panel over the end. A view, not padding: the web says nothing of padding that changes the height */}
      {height > 0 ? <View style={{ height: room, marginTop: -Number(flat?.gap ?? 0) }} pointerEvents="none" /> : null}
    </Animated.ScrollView>
  );
  const docked = !!footer || !!panel;
  return (
    <>
      <View {...webHand} ref={frame} collapsable={false} style={[styles.wrap, height > 0 && styles.clip, wrapStyle]}>
        <Animated.View style={[styles.wrap, contentRide]}>
          {Platform.OS === 'android' ? <GestureDetector gesture={swipe}>{view}</GestureDetector> : view}
        </Animated.View>
        {pointing ? <FloatingArrow bonus={bonus} onPress={onArrow} covered={covered} /> : null}
      </View>
      {docked ? (
        // Over the scroll's bottom by the panel's height, where it slides down and out of sight
        <View style={[{ marginTop: -(height + columnGap) }, dockStyle]} pointerEvents="box-none">
          <View style={styles.clip} pointerEvents="box-none">
            <Animated.View style={[{ gap: columnGap, paddingTop: footerGap ? columnGap : 0, backgroundColor: dockColor }, dockSlide]}>
              {footer}
              {panel ? <View onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}>{panel}</View> : null}
            </Animated.View>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // What a ScrollView takes on its own, so wrapping one doesn't change the layout
  wrap: { flexGrow: 1, flexShrink: 1 },
  clip: { overflow: 'hidden' },
  mark: { position: 'absolute', top: 0, left: 0, width: 1, height: 1 },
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
  pill: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  pillText: { fontSize: 14, fontWeight: '700', color: Colors.text },
  pillPoints: { fontSize: 14, fontWeight: '700', color: Colors.primaryLight },
});
