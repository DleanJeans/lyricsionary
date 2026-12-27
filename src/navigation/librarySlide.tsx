import React, { useLayoutEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { TAB_SLIDE_MS } from '../hooks/useTabSlide';
import { librarySeeThrough, librarySlideBetween, libraryPlace, type LibrarySlide } from '../utils/librarySlide';
import type { LibraryRoute } from '../utils/navTabs';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { tabSlideRange } from '../utils/tabSlide';

/** How far the slide has gone */
const progress = new Animated.Value(1);

const useSlide = create<{ slide: LibrarySlide | null; width: number }>(() => ({ slide: null, width: 0 }));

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
    progress.setValue(0);
    useSlide.setState({ slide });
    const run = Animated.timing(progress, { toValue: 1, duration: TAB_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (finished) setShown((s) => ({ route: s.route, slide: null }));
    });
    return () => {
      run.stop();
      useSlide.setState({ slide: null });
    };
  }, [slide]);

  return slide ? { [slide.fromKey]: 0, [slide.toKey]: 1 } : undefined;
}

/** Whether this screen's background makes way for the list sliding under it */
export const useLibrarySeeThrough = (route: string) => useSlide((s) => librarySeeThrough(s.slide, route, Platform.OS));

/** Whether this list is sliding away: its header hides, as the picked list's stays put in the same place */
export const useLibraryLeaving = (route: LibraryRoute) => useSlide((s) => s.slide?.from === route);

/** What a Library screen shows under the header: the part that slides */
export function LibrarySlideBody({ route, children }: { route: LibraryRoute; children: React.ReactNode }) {
  const slide = useSlide((s) => (s.slide?.from === route || s.slide?.to === route ? s.slide : null));
  const width = useSlide((s) => s.width);
  const translateX =
    slide && width
      ? progress.interpolate({ inputRange: [0, 1], outputRange: tabSlideRange(libraryPlace(slide.from), libraryPlace(slide.to), libraryPlace(route), width) })
      : 0;
  return (
    <View
      style={styles.body}
      collapsable={false}
      pointerEvents={slide?.from === route ? 'none' : 'auto'}
      // The four are the same size, so one width does: a screen not yet drawn has none
      onLayout={(e) => e.nativeEvent.layout.width > 0 && useSlide.setState({ width: e.nativeEvent.layout.width })}
    >
      <Animated.View style={[styles.fill, { transform: [{ translateX }] }]}>{children}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Cuts off what slides past the sides, e.g. over the sidebar. LibraryBody makes it as wide as the screen, so the padding is
  // the lists' own (LYR-553)
  body: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1, paddingHorizontal: SCREEN_PADDING },
});
