import { Ionicons } from '@expo/vector-icons';
import { DrawerStatusContext } from '@react-navigation/drawer';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import React, { useEffect } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import AccountCard from '../components/AccountCard';
import BrowserExtension from '../components/BrowserExtension';
import DataTransfer from '../components/DataTransfer';
import LevelButtonSkills from '../components/LevelButtonSkills';
import NotificationSettings from '../components/NotificationSettings';
import PerfLogPanel from '../components/PerfLogPanel';
import ScreenWrapper from '../components/ScreenWrapper';
import SpotifyConnect from '../components/SpotifyConnect';
import { Text } from '../components/Text';
import VersionInfo from '../components/VersionInfo';
import { Colors } from '../constants/theme';
import { useDailyGoal } from '../hooks/useDailyGoal';
import type { RootTabParamList } from '../types';
import { nextDailyGoal } from '../utils/activity';
import { settingsBackTarget } from '../utils/settingsNav';

/** One group of settings in a card, with its title when the part inside doesn't have one */
function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      {title && <Text style={styles.title}>{title}</Text>}
      {children}
    </View>
  );
}

/** Daily goals: quiz answers a day to aim for, the same goal the sidebar's progress bar shows */
function AnswersADay() {
  const [goal, setGoal] = useDailyGoal();
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => setGoal(nextDailyGoal(goal))}
      accessibilityRole="button"
      accessibilityLabel={goal ? `Daily goal: ${goal} answers. Tap to change it` : 'Daily goal off. Tap to set one'}
    >
      <View style={styles.flex}>
        <Text style={styles.rowLabel}>Answers a day</Text>
        <Text style={styles.rowHint}>Tap to change. Each language's streak goal is in the sidebar's Streaks.</Text>
      </View>
      <Text style={styles.rowValue}>{goal || 'Off'}</Text>
    </TouchableOpacity>
  );
}

/**
 * Settings, opened from the sidebar's cog or avatar: account, goals, quiz, notifications, Spotify, the
 * browser extension, your data and the app. The sidebar keeps only progress (plus Updates and Restart).
 */
export default function SettingsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Settings'>>();
  const focused = useIsFocused();
  const back = () => navigation.navigate(settingsBackTarget(route.params?.from));

  // Android's back goes where the arrow does, not to the first tab
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, route.params?.from]);

  const version = Constants.expoConfig?.version;
  return (
    // Storage in Your data reads itself only while its sidebar is open; here, while Settings is shown
    <DrawerStatusContext.Provider value={focused ? 'open' : 'closed'}>
      <ScreenWrapper>
        <View style={styles.header}>
          <TouchableOpacity onPress={back} style={styles.back} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.heading} accessibilityRole="header">
            Settings
          </Text>
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Section title="Account">
            <AccountCard />
          </Section>
          <Section title="Daily goals">
            <AnswersADay />
          </Section>
          <Section title="Quiz">
            <LevelButtonSkills />
          </Section>
          {Platform.OS !== 'web' && (
            <Section title="Notifications">
              <NotificationSettings />
            </Section>
          )}
          <Section>
            <SpotifyConnect />
          </Section>
          {Platform.OS === 'web' && (
            <Section>
              <BrowserExtension />
            </Section>
          )}
          <Section>
            <DataTransfer />
          </Section>
          <Section title="App">
            {version && <Text style={styles.rowHint}>{`${Constants.expoConfig?.name ?? 'Lyricsionary'} ${version}`}</Text>}
            <VersionInfo />
            <PerfLogPanel />
          </Section>
        </ScrollView>
      </ScreenWrapper>
    </DrawerStatusContext.Provider>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 12 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.text },
  content: { gap: 16, paddingBottom: 40, maxWidth: 640, width: '100%' },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  flex: { flex: 1 },
  rowLabel: { fontSize: 15, color: Colors.text },
  rowHint: { fontSize: 12, color: Colors.textSecondary },
  rowValue: { fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
});
