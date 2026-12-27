import React, { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, LayoutChangeEvent, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, KeyboardState, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Colors } from '../constants/theme';
import { useSheetKeyboard } from '../hooks/useSheetKeyboard';
import { draggedHeight, keyboardVisible, releasedHeight, visibleHeight } from '../utils/sheetDrag';
import { sheetInset } from '../utils/sheetInset';
import { SheetFoldContext } from './SheetFold';
import { useSafeAreaFrame } from 'react-native-safe-area-context';

// How much of the screen the sheet can take, resting and dragged up
const RESTING = 0.45;
const EXPANDED = 0.8;
// Sliding up into place takes a second; closing, and settling after a drag or a tap on the handle, is quicker
const SLIDE_MS = 1000;
const CLOSE_MS = 250;
const SETTLE_MS = 250;
const easing = Easing.out(Easing.cubic);
// How far the finger moves on the handle before it's a drag and not a tap
const DRAG_START = 6;
// What a keyboard is taken to cover, as a share of the screen, until one has opened
const GUESSED_COVER = 0.4;
// What the last one covered
let lastCover = 0;
// The handle's row and the sheet's top border, above the content
const HANDLE_HEIGHT = 18;
const CHROME = HANDLE_HEIGHT + 1;
// The display settings' sheets (LYR-258). Lyrics never goes past half the screen; the book's opens at half, so
// what it changes stays in sight, and its handle pulls it up to the chapter select
export const SETTINGS_SHEET = { resting: 0.35, expandedTo: 0.5 };
// The reading session's panel (LYR-357): all of it in sight, if the screen has the room
export const SESSION_SHEET = { resting: 0.75, expandedTo: 0.8 };
export const BOOK_SETTINGS_SHEET = { resting: 0.5, expandedTo: 'full' } as const;

/**
 * Learn on a phone: the word card sits in a sheet over the bottom of the lyrics instead of above them, so
 * nothing above the lyrics moves and they keep most of the screen. It slides up into place over the
 * lyrics (moving, not resizing them, so it stays smooth) and tells onHeight how much it covers once it
 * settles, for the lyrics to scroll clear of it. It takes at most about half the screen and scrolls
 * inside; dragging its handle resizes it under the finger, and dragging it down past resting closes it. With
 * closing, it slides back down and calls onClosed. It sits in from the screen's sides as far as the screen's
 * content (the slimmer frame the reader's sheet had, LYR-224), so a song's and a book's sheets look the same.
 *
 * While the keyboard is up (typing a meaning on the card, LYR-335, LYR-416) the sheet moves with it, frame by frame, to
 * sit on top of it as tall as its content needs, or with only what's above its SheetFold showing (LYR-537).
 *
 * The sheet is always laid out at its biggest and hangs below the bottom edge, cut off there; resizing only
 * moves it up and down on the UI thread, so a drag lays out and renders nothing (LYR-272).
 */
export default function WordSheet({
  children,
  onClose,
  resetKey,
  closing = false,
  onClosed,
  onHeight,
  hidden,
  name = 'word card',
  parentInset = 0,
  bottomInset = 0,
  resting = RESTING,
  expandedTo = EXPANDED,
  topInset = 0,
  pulledUp = false,
}: {
  children: ReactNode;
  /** What the sheet holds, for screen readers on its handle */
  name?: string;
  onClose?: () => void;
  resetKey?: string | null;
  closing?: boolean;
  onClosed?: () => void;
  onHeight?: (height: number) => void;
  /** Out of sight but kept as it was, e.g. while the line menu is open (LYR-585) */
  hidden?: boolean;
  /** How far the sheet's parent already sits in from the screen's sides, e.g. a padded ScreenWrapper's SCREEN_PADDING */
  parentInset?: number;
  /** Room under the content when nothing sits below the sheet (e.g. the tab bar is hidden), so buttons clear the system navbar */
  bottomInset?: number;
  /** How much of the screen the sheet takes resting, and dragged up by its handle */
  resting?: number;
  expandedTo?: number | 'full';
  /** With expandedTo 'full', how much of the parent's top stays in sight, e.g. down to a book's chapter select */
  topInset?: number;
  /** Opens all the way up, e.g. while the card asks to guess a meaning (LYR-537); its handle still pulls it down */
  pulledUp?: boolean;
}) {
  const { height: windowHeight } = useWindowDimensions();
  // The parent's height, for a sheet that pulls up over all of it but the top inset
  const [parentHeight, setParentHeight] = useState(0);
  const biggest = expandedTo !== 'full' ? windowHeight * expandedTo : parentHeight ? parentHeight - topInset : windowHeight * EXPANDED;
  const restingHeight = Math.min(windowHeight * resting, biggest);
  const opensAt = pulledUp ? biggest : restingHeight;

  // The height it settled at, as a share of the screen so it survives a rotation or the keyboard
  const [settled, setSettled] = useState(resting);
  const settledHeight = Math.min(biggest, windowHeight * settled);
  const expanded = settled > resting + 0.005;

  // The height it's dragged to, what its content needs, and how far it has slid in (0 is out of sight)
  const height = useSharedValue(restingHeight);
  const natural = useSharedValue(0);
  const slidIn = useSharedValue(0);

  // The keyboard covers the bottom of the screen without resizing it. `gap` is what's under the sheet's room, `above`
  // what of the content goes over the keyboard: down to its SheetFold, else all of it
  const keyboard = useSheetKeyboard();
  const gap = useSharedValue(0);
  const above = useSharedValue(0);
  const fullCover = useSharedValue(lastCover || windowHeight * GUESSED_COVER);
  // The sheet as laid out: tall enough to sit on the keyboard with the most it can show
  const most = Math.max(biggest, parentHeight - topInset);
  const cover = useDerivedValue(() => Math.max(0, keyboard.height.value - gap.value));
  const visible = useDerivedValue(() => keyboardVisible(visibleHeight(height.value, natural.value), above.value, cover.value, fullCover.value, most), [most]);
  const [covered, setCovered] = useState(0);
  const openedTo = useCallback((to: number) => {
    lastCover = to;
    setCovered(to);
  }, []);
  useAnimatedReaction(
    () => ({ open: keyboard.state.value === KeyboardState.OPEN, to: cover.value }),
    ({ open, to }, before) => {
      if (open && to > 0 && (!before?.open || before.to !== to)) {
        fullCover.value = withTiming(to, { duration: SETTLE_MS, easing });
        scheduleOnRN(openedTo, to);
      } else if (to === 0 && before && before.to > 0) scheduleOnRN(setCovered, 0);
    },
  );
  const roomRef = useRef<View>(null);
  const frame = useSafeAreaFrame();
  const measureRoom = () => roomRef.current?.measure((_x, _y, _width, h, _pageX, pageY) => {
    gap.value = Math.max(0, frame.y + frame.height - pageY - h);
  });
  const foldRef = useRef<View | null>(null);
  const contentRef = useRef<View>(null);
  const glide = (to: number) => {
    above.value = shown.current ? withTiming(to, { duration: SETTLE_MS, easing }) : to;
  };
  const measureFold = () => {
    const fold = foldRef.current;
    if (!fold) glide(naturalRef.current);
    else contentRef.current?.measure((_x, _y, _w, _h, _pageX, top) => fold.measure((_a, _b, _c, _d, _e, y) => glide(y - top + CHROME)));
  };
  const measureFoldRef = useRef(measureFold);
  measureFoldRef.current = measureFold;
  const setFold = useCallback((node: View | null) => {
    foldRef.current = node;
    measureFoldRef.current();
  }, []);

  const settleAt = useCallback((to: number) => setSettled(to / windowHeight), [windowHeight]);
  const settleTo = useCallback((to: number) => {
    'worklet';
    height.value = withTiming(to, { duration: SETTLE_MS, easing }, (finished) => {
      if (finished) scheduleOnRN(settleAt, to);
    });
  }, [height, settleAt]);

  // A new word opens resting, or all the way up
  const settledRef = useRef(settledHeight);
  settledRef.current = settledHeight;
  const firstWord = useRef(true);
  useEffect(() => {
    if (!firstWord.current) settleTo(opensAt);
    firstWord.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  // The screen turned or changed size
  useEffect(() => {
    height.value = settledRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowHeight, resting, biggest]);
  // After the effect above, which would put a sheet that opens all the way up back to resting
  useEffect(() => {
    if (pulledUp) settleTo(biggest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulledUp]);

  // Dragged down to close: the parent usually answers with closing. If it keeps the sheet (another card takes
  // the place), it goes back to resting.
  const [closeAsked, setCloseAsked] = useState(0);
  const latest = useRef({ onClose, onClosed, onHeight });
  latest.current = { onClose, onClosed, onHeight };
  const askClose = useCallback(() => {
    latest.current.onClose?.();
    setCloseAsked((n) => n + 1);
  }, []);

  const shown = useRef(false);
  useEffect(() => {
    if (!closing) {
      if (shown.current) {
        slidIn.value = withTiming(1, { duration: CLOSE_MS, easing });
        settleTo(opensAt);
      }
      return;
    }
    slidIn.value = withTiming(0, { duration: CLOSE_MS, easing });
    const timer = setTimeout(() => latest.current.onClosed?.(), CLOSE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing, closeAsked]);

  // The height it covers goes out once it stops changing, not on every frame of growing
  const heightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const naturalRef = useRef(0);
  const reportHeight = () => {
    if (heightTimer.current) clearTimeout(heightTimer.current);
    heightTimer.current = setTimeout(() => latest.current.onHeight?.(visibleHeight(settledRef.current, naturalRef.current)), 150);
  };
  useEffect(() => {
    if (shown.current) reportHeight();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledHeight]);
  useEffect(() => () => {
    if (heightTimer.current) clearTimeout(heightTimer.current);
    latest.current.onHeight?.(0);
  }, []);
  const onContentLayout = (e: LayoutChangeEvent) => {
    naturalRef.current = e.nativeEvent.layout.height + CHROME;
    // Once up, it glides to what its content needs now, e.g. a guess turning into its result (LYR-537)
    natural.value = shown.current ? withTiming(naturalRef.current, { duration: SETTLE_MS, easing }) : naturalRef.current;
    measureFold();
    if (!shown.current && !closing) {
      shown.current = true;
      slidIn.value = withTiming(1, { duration: SLIDE_MS, easing });
    }
    reportHeight();
  };

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -visible.value * slidIn.value }] }));

  // Scrolled to its end, the content stays on the bottom edge while the sheet grows, instead of leaving a gap
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  useAnimatedReaction(
    () => natural.value - visible.value,
    (end) => {
      if (scrollY.value > end) scrollTo(scrollRef, 0, end, false);
    },
  );

  // On the web a drag also ends in a press of the handle, which must not count as a tap
  const dragged = useRef(false);
  const setDragged = useCallback((on: boolean) => {
    if (on) dragged.current = true;
    else setTimeout(() => (dragged.current = false), 100);
  }, []);
  const from = useSharedValue(0);
  const grabbedY = useSharedValue(0);
  const canClose = !!onClose;
  const pan = useMemo(
    () =>
      Gesture.Pan()
        // A tap goes to the handle's button; a drag is taken from it
        .activeOffsetY([-DRAG_START, DRAG_START])
        .onBegin((e) => {
          grabbedY.value = e.absoluteY;
        })
        .onStart((e) => {
          scheduleOnRN(setDragged, true);
          // The finger takes over from the keyboard
          if (cover.value > 0) scheduleOnRN(Keyboard.dismiss);
          // From where it is now, also when caught while it settles. Measured from where the finger went down, less
          // the few px that started the drag: translationY starts over here and would lose a quick swipe's first stretch.
          from.value = visibleHeight(height.value, natural.value);
          grabbedY.value += Math.max(-DRAG_START, Math.min(DRAG_START, e.absoluteY - grabbedY.value));
          height.value = draggedHeight(from.value, e.absoluteY - grabbedY.value, biggest);
        })
        .onUpdate((e) => {
          height.value = draggedHeight(from.value, e.absoluteY - grabbedY.value, biggest);
        })
        .onEnd((e) => {
          // Not visible.value: it's only worked out again on the next frame, so it can miss the last move
          const to = releasedHeight({ start: from.value, height: visibleHeight(height.value, natural.value), velocityY: e.velocityY, resting: restingHeight, biggest, natural: natural.value, canClose });
          if (to === null) scheduleOnRN(askClose);
          else settleTo(to);
        })
        .onFinalize(() => {
          scheduleOnRN(setDragged, false);
        }),
    [askClose, biggest, canClose, cover, from, grabbedY, height, natural, restingHeight, setDragged, settleTo],
  );

  return (
    <View ref={roomRef} style={[styles.clip, sheetInset(parentInset), hidden && { opacity: 0 }]} pointerEvents={hidden ? 'none' : 'box-none'} onLayout={(e) => { setParentHeight(e.nativeEvent.layout.height); measureRoom(); }}>
      <Animated.View style={[styles.sheet, { height: most }, sheetStyle]}>
        <GestureDetector gesture={pan}>
          <View>
            <TouchableOpacity
              onPress={() => {
                if (!dragged.current) settleTo(expanded ? restingHeight : biggest);
              }}
              style={styles.handleArea}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel={expanded ? `Make the ${name} smaller` : `Make the ${name} bigger`}
            >
              <View style={styles.handle} />
            </TouchableOpacity>
          </View>
        </GestureDetector>
        <Animated.ScrollView
          ref={scrollRef}
          style={styles.scroll}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <View ref={contentRef} collapsable={false} style={[styles.content, bottomInset ? { paddingBottom: 8 + bottomInset } : null]} onLayout={onContentLayout}>
            <SheetFoldContext.Provider value={setFold}>{children}</SheetFoldContext.Provider>
          </View>
          {/* As tall as the part of the sheet below the edge, so the content's end can scroll into sight */}
          <View style={{ height: Math.max(0, most - settledHeight) + covered }} />
        </Animated.ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The room the sheet slides in: cuts off what hangs below the bottom edge, so it never covers the tab bar
  clip: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    overflow: 'hidden',
    elevation: 12,
    // Over the reader's header (zIndex 10) and corner buttons (20) once it's pulled up to them (LYR-537)
    zIndex: 30,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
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
    height: HANDLE_HEIGHT,
    paddingTop: 8,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceLight,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingBottom: 8,
  },
});
