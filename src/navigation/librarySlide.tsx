import React, { createContext, useContext, useLayoutEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import SlidingView, { slideFrom } from '../components/SlidingView';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { TAB_SLIDE_MS } from '../hooks/useTabSlide';
import { librarySeeThrough, librarySlideBetween, libraryPlace, type LibrarySlide } from '../utils/librarySlide';
import { isLibraryRoute, LIBRARY_ROUTES, type LibraryRoute } from '../utils/navTabs';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { tabSlideRange } from '../utils/tabSlide';

interface Running extends LibrarySlide {
  /** 0 to 1: one for both lists, or one can move a frame before the other */
  progress: Animated.Value;
  /** The lists that have it on the screen */
  placed: Set<LibraryRoute>;
}

/** Longer than a slide takes: ends one whose list never said it had arrived */
const GIVE_UP_MS = 1000;

/** The four lists are the same size, so one width does: a screen not yet drawn has none */
let width = 0;

type TabsState = { index: number; routes: { key: string; name: string }[] };

const CurrentSlide = createContext<Running | null>(null);
/** The slide as each list sees it: null unless it is one of the two, so the others aren't drawn again */
const ListSlides = Object.fromEntries(LIBRARY_ROUTES.map((route) => [route, createContext<Running | null>(null)])) as Record<LibraryRoute, React.Context<Running | null>>;
const NoSlide = createContext<Running | null>(null);

/**
 * Slides the Library's lists left and right when another pill is picked (LYR-549). It is around the tabs, so the render
 * that shows the picked list also draws it where it starts from; told a moment later, it was seen in its place first
 * (LYR-584)
 */
export function LibrarySlides({ state, children }: { state: TabsState; children: React.ReactNode }) {
  const focused = state.routes[state.index];
  const [shown, setShown] = useState<{ route: TabsState['routes'][number]; slide: Running | null }>({ route: focused, slide: null });
  if (shown.route.key !== focused.key) {
    const between = librarySlideBetween(shown.route, focused);
    setShown({ route: focused, slide: between && { ...between, progress: slideFrom(0), placed: new Set() } });
  }

  const slide = shown.slide;
  useLayoutEffect(() => {
    if (!slide) return;
    const end = () => setShown((s) => (s.slide === slide ? { route: s.route, slide: null } : s));
    // After both lists' own effects, as this is around them: started before they had the value, Android's native
    // driver never moved them
    if (!width || slide.placed.size < 2) {
      end();
      return;
    }
    const run = Animated.timing(slide.progress, { toValue: 1, duration: TAB_SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER });
    run.start(({ finished }) => {
      if (finished) end();
    });
    const timer = setTimeout(end, GIVE_UP_MS);
    return () => {
      clearTimeout(timer);
      run.stop();
    };
  }, [slide]);

  return LIBRARY_ROUTES.reduce<React.ReactElement>((inside, route) => {
    const { Provider } = ListSlides[route];
    return <Provider value={slide?.from === route || slide?.to === route ? slide : null}>{inside}</Provider>;
  }, <CurrentSlide.Provider value={slide}>{children}</CurrentSlide.Provider>);
}

/** While the lists slide, the layers of the two screens to draw (our bottom-tabs patch, `useRaisedScreens`) */
export function useLibraryLayers(): Record<string, number> | undefined {
  const slide = useContext(CurrentSlide);
  return slide ? { [slide.fromKey]: 0, [slide.toKey]: 1 } : undefined;
}

/** Whether this screen's background makes way for the list sliding under it */
export const useLibrarySeeThrough = (route: string) =>
  librarySeeThrough(useContext(isLibraryRoute(route) ? ListSlides[route as LibraryRoute] : NoSlide), route, Platform.OS);

/** Whether this list is sliding away: its header hides, as the picked list's stays put in the same place */
export const useLibraryLeaving = (route: LibraryRoute) => useContext(ListSlides[route])?.from === route;

/** Where a list is while `slide` runs, from its start, or its own place with no slide. A new value each time (slideFrom) */
function placeIn(slide: Running | null, route: LibraryRoute) {
  const translateX = slide
    ? slide.progress.interpolate({ inputRange: [0, 1], outputRange: tabSlideRange(libraryPlace(slide.from), libraryPlace(slide.to), libraryPlace(route), width) })
    : slideFrom(0);
  return { slide, style: [styles.fill, { transform: [{ translateX }] }] };
}

/** What a Library screen shows under the header: the part that slides */
export function LibrarySlideBody({ route, children }: { route: LibraryRoute; children: React.ReactNode }) {
  const slide = useContext(ListSlides[route]);
  const [at, setAt] = useState(() => placeIn(slide, route));
  if (at.slide !== slide) setAt(placeIn(slide, route));
  useLayoutEffect(() => {
    slide?.placed.add(route);
  }, [slide, route]);
  return (
    <View
      style={styles.body}
      collapsable={false}
      pointerEvents={slide?.from === route ? 'none' : 'auto'}
      onLayout={(e) => {
        width = e.nativeEvent.layout.width || width;
      }}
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
