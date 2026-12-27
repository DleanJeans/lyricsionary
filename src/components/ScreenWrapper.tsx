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
}

export default function ScreenWrapper({ children, noPadding, row, sidebarHidden }: Props) {
  const insets = useSafeAreaInsets();
  const isWide = useIsWide();
  const sidebarWidth = useSidebarWidth(sidebarWidthOf);
  const transition = useSidebarTransition('padding-left');

  const paddingTop = isWide ? 20 : headerTop(Math.max(insets.top, 20));
  const paddingLeft = screenPaddingLeft({ isWide, sidebarWidth, noPadding, sidebarHidden });

  return (
    <View
      style={[
        styles.outer,
        {
          paddingTop,
          paddingLeft,
          paddingRight: noPadding ? 0 : SCREEN_PADDING,
        },
        transition,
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
  inner: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
  },
});
