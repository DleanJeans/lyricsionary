import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { useIsWide } from '../hooks/useLayout';
import type { HidingRows } from '../hooks/useHidingRows';
import { LibrarySlideBody, useLibraryLeaving } from '../navigation/librarySlide';
import { GLASS_BAR_HEIGHT } from '../utils/glassHeader';
import { LIBRARY_FILTERS, libraryRouteOf, pillsFill, type LibraryFilter } from '../utils/navTabs';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { TabSwitch } from './TabSwitch';

interface Props {
  filter: LibraryFilter;
  hiding: HidingRows;
  children: React.ReactNode;
}

/**
 * What a Library screen shows under its title: the filter pills, which stay put while another one's list slides in
 * (LYR-549), and the list. Both the pills and the list's rows slide up out of this as it scrolls (LYR-553)
 */
export default function LibraryBody({ filter, hiding, children }: Props) {
  const navigation = useNavigation<any>();
  const wide = useIsWide();
  const route = libraryRouteOf(filter);
  const leaving = useLibraryLeaving(route);
  const { hidden, glassTop } = hiding;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -hidden.value }] }));
  return (
    // In glass, up behind the header to the screen's top
    <View style={[styles.body, glassTop !== null && { marginTop: -(glassTop + GLASS_BAR_HEIGHT) }]}>
      <LibrarySlideBody route={route}>
        {/* Unpadded, for LibraryRows to line up with the list */}
        <View style={styles.list}>{children}</View>
      </LibrarySlideBody>
      {glassTop !== null ? (
        // The pills are in the glass: only their background comes and goes with the rows
        <Animated.View style={[styles.ground, { height: hiding.tabsHeight }, leaving && styles.leaving, slide]} pointerEvents="none" />
      ) : (
      <Animated.View style={[styles.tabs, leaving && styles.leaving, slide]} onLayout={hiding.onTabsLayout}>
        <View style={!pillsFill(Platform.OS, wide) && styles.narrowPills}>
          <TabSwitch
            options={LIBRARY_FILTERS}
            selected={filter}
            onSelect={(key) => navigation.navigate(libraryRouteOf(key))}
            fill={pillsFill(Platform.OS, wide)}
            // Equal widths would squeeze "Snippets" on a narrow phone with large text
            fit={pillsFill(Platform.OS, wide)}
            cycleKey="X"
          />
        </View>
      </Animated.View>
      )}
    </View>
  );
}

/** A screen's own filter rows, under the pills and over its list: they slide away with them */
export function LibraryRows({ hiding, children }: { hiding: HidingRows; children: React.ReactNode }) {
  const { hidden } = hiding;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -hidden.value }] }));
  return (
    <Animated.View style={[styles.rows, { top: hiding.tabsHeight }, slide]} onLayout={hiding.onRowsLayout}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Cuts off what slides up, under the title
  // As wide as the screen, so it doesn't cut the sideways rows off at the padding
  body: { flex: 1, overflow: 'hidden', marginHorizontal: -SCREEN_PADDING },
  tabs: { position: 'absolute', top: 0, left: SCREEN_PADDING, right: SCREEN_PADDING, paddingBottom: 12, backgroundColor: Colors.background },
  ground: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: Colors.background },
  leaving: { opacity: 0 },
  narrowPills: { alignItems: 'flex-start' },
  list: { flex: 1 },
  // Above the list, which would otherwise draw over them and take their taps
  rows: { position: 'absolute', zIndex: 1, left: 0, right: 0, backgroundColor: Colors.background },
});
