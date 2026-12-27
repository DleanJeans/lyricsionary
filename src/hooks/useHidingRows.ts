import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OVER_TEXT_BARS } from '../navigation/floatingTabBar';
import { GLASS_BAR_GAP, GLASS_BAR_HEIGHT } from '../utils/glassHeader';
import { headerTop } from '../utils/headerTop';
import { useIsWide } from './useLayout';
import { hiddenAfter, scrolledTo } from '../utils/hidingRows';
import type { LibraryRoute } from '../utils/navTabs';

/** Last measured heights, so a screen drawn again starts its list in the right place */
const measured: { tabs: number; rows: Partial<Record<LibraryRoute, number>> } = { tabs: 0, rows: {} };

/**
 * The pills and filter rows over a Library list, which slide away as it scrolls down and back as it scrolls up
 * (LYR-553). They lie over the list, which keeps `top` of room for them: nothing is laid out again while scrolling.
 *
 * In Liquid Glass (an iPhone from iOS 26, LYR-566) and in Android's solid bar the pills are in the bar, which stays. The
 * list then starts at the screen's top, behind the bar, and the bar's place counts as the pills' height
 */
export function useHidingRows(route: LibraryRoute) {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  /** From the screen's top to the bar that stays; null where there's none */
  const glassTop = OVER_TEXT_BARS && !wide ? headerTop(Math.max(insets.top, 20)) : null;
  const [pillsHeight, setTabs] = useState(measured.tabs);
  const tabsHeight = glassTop === null ? pillsHeight : glassTop + GLASS_BAR_HEIGHT + GLASS_BAR_GAP;
  const [rowsHeight, setRows] = useState(measured.rows[route] ?? 0);
  const top = tabsHeight + rowsHeight;
  const hidden = useSharedValue(0);
  const last = useSharedValue(0);
  const height = useSharedValue(top);
  const shownHeight = useRef(0);

  useEffect(() => {
    height.value = top;
    hidden.value = Math.min(hidden.value, top);
  }, [top]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming to a list, its pills are where the ones just tapped were
  useLayoutEffect(() => {
    if (focused) hidden.value = 0;
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = useAnimatedScrollHandler((e) => {
    const y = scrolledTo(e.contentOffset.y, e.contentSize.height, e.layoutMeasurement.height);
    hidden.value = hiddenAfter(hidden.value, last.value, y, height.value);
    last.value = y;
  });

  /** Shows the rows, e.g. over a list just made, which is at its start */
  const reset = useCallback(() => {
    hidden.value = 0;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onTabsLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (!h) return;
    measured.tabs = h;
    setTabs(h);
  }, []);
  const onRowsLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      measured.rows[route] = h;
      setRows(h);
    },
    [route],
  );

  const listProps = useMemo(
    () => ({
      onScroll,
      scrollEventThrottle: 16,
      onLayout: (e: LayoutChangeEvent) => {
        shownHeight.current = e.nativeEvent.layout.height;
        reset();
      },
      // A list that got too short to scroll can't bring the rows back itself
      onContentSizeChange: (_: number, content: number) => {
        if (shownHeight.current && content <= shownHeight.current) reset();
      },
    }),
    [onScroll, reset],
  );

  return { top, tabsHeight, glassTop, hidden, reset, onTabsLayout, onRowsLayout, listProps };
}

export type HidingRows = ReturnType<typeof useHidingRows>;
