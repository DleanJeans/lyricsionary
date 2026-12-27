import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headerTop } from '../utils/headerTop';
import { sidebarWidthOf, useIsWide, useSidebarTransition, useSidebarWidth } from '../hooks/useLayout';
import { Colors } from '../constants/theme';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { screenPaddingLeft } from '../utils/screenPadding';

export { SCREEN_PADDING };

interface Props {
  children: React.ReactNode;
  /** Skip the default horizontal padding (for full-bleed screens like Web) */
  noPadding?: boolean;
  /** Make this wrapper flex: 1 row so children can split horizontally */
  row?: boolean;
  /** The sidebar is hidden, so its room is given back (Read screen with the menus hidden, LYR-244) */
  sidebarHidden?: boolean;
  /** No background, so what's under the screen shows: a Library list sliding (LYR-549) */
  seeThrough?: boolean;
}

export default function ScreenWrapper({ children, noPadding, row, sidebarHidden, seeThrough }: Props) {
  const insets = useSafeAreaInsets();
  const isWide = useIsWide();
  const sidebarWidth = useSidebarWidth(sidebarWidthOf);
  const transition = useSidebarTransition('padding-left');

  const paddingTop = isWide ? 20 : headerTop(Math.max(insets.top, 20));
  const paddingLeft = screenPaddingLeft({ isWide, sidebarWidth, noPadding, sidebarHidden });

  return (
    <View
      // Kept in the native tree whether it has a background or not
      collapsable={false}
      style={[
        styles.outer,
        {
          paddingTop,
          paddingLeft,
          paddingRight: noPadding ? 0 : SCREEN_PADDING,
        },
        transition,
        seeThrough && styles.seeThrough,
      ]}
    >
      <View style={[styles.inner, row && styles.row]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  seeThrough: {
    backgroundColor: 'transparent',
  },
  inner: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
  },
});
