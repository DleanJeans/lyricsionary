import { usePerfRender } from '../utils/perfLog';
import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { DrawerContentComponentProps, useDrawerStatus } from '@react-navigation/drawer';
import { StoreHiddenContext } from '../hooks/useStoreWhileShown';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import VersionInfo from '../components/VersionInfo';
import ProgressPanel from '../components/ProgressPanel';
import SidebarAccountRow from '../components/SidebarAccountRow';
import { openSettings } from './navigationRef';

/** The phone's sidebar: progress only, with the account and Settings cog on top and Updates and Restart docked at the bottom */
export default function DrawerContent(props: DrawerContentComponentProps) {
  usePerfRender('Sidebar');
  const insets = useSafeAreaInsets();
  // While closed, the progress and word of the day don't count every saved word again on each answer
  const closed = useDrawerStatus() === 'closed';
  return (
    <StoreHiddenContext.Provider value={closed}>
    <View style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 20), paddingBottom: 20 }]}>
        <SidebarAccountRow
          onOpenSettings={() => {
            openSettings();
            props.navigation.closeDrawer();
          }}
        />

        <ProgressPanel
          onOpenWord={(songId, focus) => {
            props.navigation.closeDrawer();
            props.navigation.navigate('Tabs', { screen: 'Learn', params: { songId, focus } });
          }}
        />
      </ScrollView>
      {/* Outside the scroll, clear of the system navigation bar */}
      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 20,
  },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
