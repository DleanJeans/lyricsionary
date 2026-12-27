import React, { useLayoutEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import SlidingView, { slideFrom } from '../components/SlidingView';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { TAB_SLIDE_MS } from '../hooks/useTabSlide';
import { librarySeeThrough, librarySlideBetween, libraryPlace, type LibrarySlide } from '../utils/librarySlide';
import type { LibraryRoute } from '../utils/navTabs';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { tabSlideRange } from '../utils/tabSlide';

const useSlide = create<{ slide: LibrarySlide | null; width: number }>(() => ({ slide: null, width: 0 }));

/** Longer than a slide takes: ends one whose list never said it had arrived */
const GIVE_UP_MS = 1000;

/** Set by the tabs, called by the picked list when it has arrived */
let arrived = () => {};

type TabsState = { index: number; routes: { key: string; name: string }[] };

/**
 * Slides the Library's lists left and right when another pill is picked (LYR-549). The tabs call this as they draw
 * (our bottom-tabs patch, `useRaisedScreens`): while they move it returns the layers of the two screens to draw
 */
export function useLibrarySlide(state: TabsState): Record<string, number> | undefined {
  const focused = state.routes[state.index];
  const [shown, setShown] = useState<{ route: TabsState['routes'][number]; slide: LibrarySlide | null }>({ route: focused, slide: null });
  if (shown.route.key !== focused.key) setShown({ route: focused, slide: librarySlideBetween(shown.route, focused) });

  const slide = shown.slide;
  // Before the screens are painted, so the picked list isn't seen in its place first
  useLayoutEffect(() => {
    if (!slide) return;
    arrived = () => setShown((s) => ({ route: s.route, slide: null }));
    useSlide.setState({ slide });
    const timer = setTimeout(arrived, GIVE_UP_MS);
    return () => {
      clearTimeout(timer);
      useSlide.setState({ slide: null });
    };
  }, [slide]);

  return slide ? { [slide.fromKey]: 0, [slide.toKey]: 1 } : undefined;
}

/** Whether this screen's background makes way for the list sliding under it */
export const useLibrarySeeThrough = (route: string) => useSlide((s) => librarySeeThrough(s.slide, route, Platform.OS));

/** Whether this list is sliding away: its header hides, as the picked list's stays put in the same place */
export const useLibraryLeaving = (route: LibraryRoute) => useSlide((s) => s.slide?.from === route);

/** Where a list starts a slide from and goes to, or its own place with no slide */
function placed(slide: LibrarySlide | null, route: LibraryRoute) {
  const { width } = useSlide.getState();
  const [start, end] = slide && width ? tabSlideRange(libraryPlace(slide.from), libraryPlace(slide.to), libraryPlace(route), width) : [0, 0];
  const x = slideFrom(start);
  return { slide, x, end, style: [styles.fill, { transform: [{ translateX: x }] }] };
}

/** What a Library screen shows under the header: the part that slides */
export function LibrarySlideBody({ route, children }: { route: LibraryRoute; children: React.ReactNode }) {
  const slide = useSlide((s) => (s.slide?.from === route || s.slide?.to === route ? s.slide : null));
  // Each list moves a value of its own, started once it is on the screen: started by the tabs, before the lists had
  // the value, Android's native driver never moved them. A new one for each slide, and for the end of it, when the
  // list left goes back to its place after the tabs have hidden it (LYR-584)
  const [at, setAt] = useState(() => placed(slide, route));
  if (at.slide !== slide) setAt(placed(slide, route));
  useLayoutEffect(() => {
    if (!at.slide) return;
    const picked = at.slide.to === route;
    if (!useSlide.getState().width) {
      if (picked) arrived();
      return;
    }
    const run = Animated.timing(at.x, { toValue: at.end, duration: TAB_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (finished && picked) arrived();
    });
    return () => run.stop();
  }, [at, route]);
  return (
    <View
      style={styles.body}
      collapsable={false}
      pointerEvents={slide?.from === route ? 'none' : 'auto'}
      // The four are the same size, so one width does: a screen not yet drawn has none
      onLayout={(e) => e.nativeEvent.layout.width > 0 && useSlide.setState({ width: e.nativeEvent.layout.width })}
    >
      <SlidingView style={at.style}>{children}</SlidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Cuts off what slides past the sides, e.g. over the sidebar. LibraryBody makes it as wide as the screen, so the
  // padding is the lists' own (LYR-553)
  body: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1, paddingHorizontal: SCREEN_PADDING },
});
