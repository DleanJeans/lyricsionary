import { usePerfRender } from '../utils/perfLog';
import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text } from '../components/Text';
import { DrawerContentComponentProps, useDrawerStatus } from '@react-navigation/drawer';
import { StoreHiddenContext } from '../hooks/useStoreWhileShown';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import VersionInfo from '../components/VersionInfo';
import PerfLogPanel from '../components/PerfLogPanel';
import DataTransfer from '../components/DataTransfer';
import BackupNudge from '../components/BackupNudge';
import AccountCard from '../components/AccountCard';
import ProgressStats from '../components/ProgressStats';
import LevelButtonSkills from '../components/LevelButtonSkills';
import UsageTime from '../components/UsageTime';
import WordOfTheDay from '../components/WordOfTheDay';
import SpotifyConnect from '../components/SpotifyConnect';
import Constants from 'expo-constants';

export default function DrawerContent(props: DrawerContentComponentProps) {
  usePerfRender('Sidebar');
  const insets = useSafeAreaInsets();
  // While closed, the progress and word of the day don't count every saved word again on each answer
  const closed = useDrawerStatus() === 'closed';
  return (
    <StoreHiddenContext.Provider value={closed}>
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 20), paddingBottom: 20 + insets.bottom }]}>
        {/* Logo */}
        <View style={styles.logoRow}>
          <Ionicons name="musical-notes" size={26} color={Colors.primary} />
          <Text style={styles.appName}>{Constants.expoConfig?.name ?? 'Lyricsionary'}</Text>
        </View>

        <View style={styles.divider} />

        <AccountCard />
        <ProgressStats />
        <LevelButtonSkills />
        <UsageTime />
        <BackupNudge />
        <WordOfTheDay
          onOpen={(songId, focus) => {
            props.navigation.closeDrawer();
            props.navigation.navigate('Tabs', { screen: 'Learn', params: { songId, focus } });
          }}
        />

        <View style={styles.divider} />

        <SpotifyConnect />

        <View style={styles.divider} />

        {/* Version Info */}
        <VersionInfo />
        <PerfLogPanel />

        <View style={styles.divider} />

        <DataTransfer />
      </ScrollView>
    </View>
    </StoreHiddenContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scrollContent: {
    padding: 20,
    gap: 20,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appName: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
});
