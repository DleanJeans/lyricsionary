import { usePerfRender } from '../utils/perfLog';
import React, { useDeferredValue, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { DrawerContentComponentProps, useDrawerStatus } from '@react-navigation/drawer';
import { StoreHiddenContext } from '../hooks/useStoreWhileShown';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import TimedSpinner from '../components/TimedSpinner';
import VersionInfo from '../components/VersionInfo';
import ProgressPanel from '../components/ProgressPanel';
import SidebarAccountRow from '../components/SidebarAccountRow';
import SidebarSpotify from '../components/SidebarSpotify';
import { openSettings } from './navigationRef';

/** The phone's sidebar: progress only (Today | Progress), with the account and Settings cog on top and Updates and Restart docked at the bottom */
export default function DrawerContent(props: DrawerContentComponentProps) {
  usePerfRender('Sidebar');
  const insets = useSafeAreaInsets();
  // While closed, the progress and word of the day don't count every saved word again on each answer
  const closed = useDrawerStatus() === 'closed';
  // The progress is first built when the sidebar is first opened, then kept: building it as the app started kept
  // the screen waiting for seconds, since it counts every saved word (LYR-497). The sidebar itself shows at once
  const opened = useRef(false);
  if (!closed) opened.current = true;
  const built = useDeferredValue(opened.current, false);
  return (
    <StoreHiddenContext.Provider value={closed}>
    <View style={styles.container}>
      <View style={[styles.account, { paddingTop: Math.max(insets.top, 20) }]}>
        <SidebarAccountRow
          onOpenSettings={(tab) => {
            openSettings(tab);
            props.navigation.closeDrawer();
          }}
        />
      </View>
      {built ? (
        <ProgressPanel
          inset={20}
          onLeave={() => props.navigation.closeDrawer()}
          onOpenWord={(songId, focus) => {
            props.navigation.closeDrawer();
            props.navigation.navigate('Tabs', { screen: 'Learn', params: { songId, focus } });
          }}
        />
      ) : (
        <View style={styles.building}>{!closed && <TimedSpinner label="Opening the sidebar" color={Colors.primary} />}</View>
      )}
      {/* Outside the scroll, clear of the system navigation bar */}
      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <SidebarSpotify paused={closed} onLeave={() => props.navigation.closeDrawer()} />
        <VersionInfo />
      </View>
    </View>
    </StoreHiddenContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  building: {
    flex: 1,
    justifyContent: 'center',
  },
  account: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  footer: {
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
