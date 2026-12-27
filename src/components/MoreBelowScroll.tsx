import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent, type GestureResponderEvent, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { asksPanelBack, cardsOnScreen, followTo, isAtEnd, isStillBelow, pointsBelow, showsWhole, SWIPE_UP, type CardsPlace } from '../utils/moreBelow';
import { Text } from './Text';

const BOB_MS = 650;
const BOB_PX = 6;
/** The arrow's own row: 4 below it, its 36, and the bob */
const ARROW_ROW = 4 + 36 + BOB_PX;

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
/** How long the cards must be off screen to count as gone: a scroll event can come before the view's new height */
const GONE_MS = 250;
/** The skills panel's slide back up is over by then */
const PANEL_MS = 260;
/** The arrow waits this long, so it doesn't flash while cards change and before the scroll follows them */
const APPEAR_MS = 200;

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
} | null>(null);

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
function FloatingArrow({ bonus, inset, onPress }: { bonus: number | null; inset: number; onPress: () => void }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withRepeat(withTiming(-BOB_PX, { duration: BOB_MS, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [lift]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.spot, inset > 0 && { bottom: styles.spot.bottom + inset }]} pointerEvents="box-none">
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
  /** Gives the arrow a row of its own under the scroll, so it covers nothing (LYR-439); the number is the
   * navigation bar's height that the row also has to clear */
  arrowRow?: number;
  /** Told when the FollowedCards are scrolled onto the screen and when they leave it (LYR-413) */
  onCardsShown?: (shown: boolean) => void;
  handle?: React.Ref<MoreBelowHandle>;
};

export interface MoreBelowHandle {
  /** While the arrow shows, scrolls to the bottom and says so; else does nothing (LYR-418) */
  toBottomIfMore: () => boolean;
  /** Back to the top at once, for what takes the content's place (LYR-427) */
  toTop: () => void;
}

/** A ScrollView with a floating arrow over its bottom edge while an element is still wholly below it (LYR-399, LYR-409) */
export default function MoreBelowScroll({ arrow, arrowRow, wrapStyle, onCardsShown, handle, children, ...props }: Props) {
  const scroll = useRef<ScrollView>(null);
  const sizes = useRef({ offset: 0, viewport: 0, content: 0 });
  // Each marked element's top in the content, once measured; scrolling doesn't change it
  const marks = useRef(new Map<Mark, number | undefined>());
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cards = useRef<{ node: View; place?: CardsPlace } | null>(null);
  const cardsShown = useRef(false);
  const gone = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Swiped back up by hand: the panel stays until the cards are tapped or others take their place (LYR-575)
  const panelAsked = useRef(false);
  const atEnd = useRef(false);
  // Scrolled by hand to where the cards' bottom doesn't show: they're left alone until pressed
  const away = useRef(false);
  // Until when a scroll counts as done by hand: the content shrinking and our own scrolls send scroll events too
  const handUntil = useRef(0);
  // When the cards last changed size
  const changedAt = useRef(0);
  const rising = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const following = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const appear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [bonus, setBonus] = useState<number | null>(null);
  const pointing = arrow && more;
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
        atEnd.current = false;
        away.current = false;
        panelAsked.current = false;
        changedAt.current = 0;
        sizes.current.offset = 0;
        scroll.current?.scrollTo({ y: 0, animated: false });
      },
    }),
    [pointing],
  );
  const showCards = useCallback(
    (shown: boolean) => {
      clearTimeout(gone.current);
      gone.current = undefined;
      if (cardsShown.current === shown || (shown && panelAsked.current)) return;
      cardsShown.current = shown;
      onCardsShown?.(shown);
    },
    [onCardsShown],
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
    if (at && cardsShown.current) {
      if (cardsOnScreen(at, sizes.current)) {
        clearTimeout(gone.current);
        gone.current = undefined;
      } else gone.current ??= setTimeout(() => showCards(false), GONE_MS);
    }
    if (isAtEnd(sizes.current)) atEnd.current = true;
    if (at && showsWhole(at, sizes.current)) away.current = false;
    // No arrow for what the scroll is already on its way to
    if (following.current) return;
    const placed = [...marks.current].filter((m): m is [Mark, number] => m[1] !== undefined);
    point(pointsBelow(placed.map(([, top]) => top), sizes.current));
    setBonus(placed.find(([mark, top]) => mark.points !== undefined && isStillBelow(top, sizes.current))?.[0].points ?? null);
  }, [point, showCards]);
  const follow = useCallback(() => {
    const at = cards.current?.place;
    if (!at || away.current || !cardsOnScreen(at, sizes.current)) return;
    const y = followTo(at, atEnd.current, sizes.current);
    if (y === null) return;
    scroll.current?.scrollTo({ y, animated: true });
    showCards(true);
    point(false);
    clearTimeout(following.current);
    following.current = setTimeout(() => {
      following.current = undefined;
      check();
    }, FOLLOW_MS);
  }, [check, point, showCards]);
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
    card?.node.measureLayout(content, (_x, top, _w, height) => {
      if (cards.current !== card) return;
      card.place = { top, height };
      check();
      then?.();
    });
  }, [check]);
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
  useEffect(
    () => () => {
      clearTimeout(settle.current);
      clearTimeout(following.current);
      clearTimeout(appear.current);
      clearTimeout(gone.current);
      clearTimeout(rising.current);
    },
    [],
  );
  const update = (next: Partial<typeof sizes.current>) => {
    const s = Object.assign(sizes.current, next);
    // What Android does by itself when the content gets shorter, not always saying so
    if (next.offset === undefined) s.offset = Math.min(s.offset, Math.max(0, s.content - s.viewport));
    check();
  };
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
        panelAsked.current = false;
        if (node) locate();
        else showCards(false);
      },
      cardsChanged: () => {
        changedAt.current = Date.now();
        locate();
      },
      cardsPressed: () => {
        away.current = false;
        handUntil.current = 0;
        // In use without having scrolled to them: they need the room as much
        const at = cards.current?.place;
        if (at && !showsWhole(at, sizes.current)) showCards(true);
      },
      cardsTapped: () => {
        if (!panelAsked.current) return;
        panelAsked.current = false;
        const at = cards.current?.place;
        if (at && !showsWhole(at, sizes.current)) showCards(true);
      },
    }),
    [check, locate, showCards],
  );
  const asksNow = () => asksPanelBack(cardsShown.current, sizes.current);
  // The panel slides up and the content rides up with it, so nothing that was in sight ends up under it (LYR-575)
  const panelBack = useCallback(() => {
    panelAsked.current = true;
    showCards(false);
    clearTimeout(rising.current);
    rising.current = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), PANEL_MS);
  }, [showCards]);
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
            fromEnd.current = asksPanelBack(cardsShown.current, sizes.current);
          })
          .onStart(() => {
            if (fromEnd.current) panelBack();
          }),
      ),
    [panelBack],
  );
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { y } = e.nativeEvent.contentOffset;
    // iOS bounces past the end even when everything fits, which is the swipe itself
    if (Platform.OS === 'ios' && y > Math.max(0, sizes.current.content - sizes.current.viewport) + SWIPE_UP && asksNow()) panelBack();
    update({ offset: y });
    const at = cards.current?.place;
    if (!at) return;
    if (sizes.current.offset > 0 && cardsOnScreen(at, sizes.current)) showCards(true);
    if (Date.now() > handUntil.current) return;
    atEnd.current = isAtEnd(sizes.current);
    away.current = !showsWhole(at, sizes.current);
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
            if (touch.current.fromEnd && touch.current.y - finger(e).pageY > SWIPE_UP) {
              touch.current.fromEnd = false;
              panelBack();
            }
          },
        }
      : undefined;
  // To the Speaking quiz's top when that's what's pointed at, else to the end
  const onArrow = () => {
    const quiz = bonus === null ? undefined : [...marks.current].find(([mark]) => mark.points !== undefined)?.[1];
    if (quiz === undefined) scroll.current?.scrollToEnd({ animated: true });
    else scroll.current?.scrollTo({ y: quiz - 8, animated: true });
  };
  const view = (
    <ScrollView
      {...props}
      style={[Platform.OS === 'web' && WEB_STYLE, props.style]}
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
      onContentSizeChange={(_, content) => {
        update({ content });
        locate();
      }}
    >
      <BelowContext.Provider value={below}>{children}</BelowContext.Provider>
    </ScrollView>
  );
  return (
    <View {...webHand} style={[styles.wrap, arrowRow !== undefined && { paddingBottom: ARROW_ROW + arrowRow }, wrapStyle]}>
      {Platform.OS === 'android' ? <GestureDetector gesture={swipe}>{view}</GestureDetector> : view}
      {pointing ? <FloatingArrow bonus={bonus} inset={arrowRow ?? 0} onPress={onArrow} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // What a ScrollView takes on its own, so wrapping one doesn't change the layout
  wrap: { flexGrow: 1, flexShrink: 1 },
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
