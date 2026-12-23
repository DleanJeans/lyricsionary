import { Ionicons } from '@expo/vector-icons';
import { DrawerStatusContext } from '@react-navigation/drawer';
import { RouteProp, useFocusEffect, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import React from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import AccountCard from '../components/AccountCard';
import AutoUpdateRow from '../components/AutoUpdateRow';
import BrowserExtension from '../components/BrowserExtension';
import AnkiExport from '../components/AnkiExport';
import DataTransfer from '../components/DataTransfer';
import DriveBooksSettings from '../components/DriveBooksSettings';
import LevelButtonSkills from '../components/LevelButtonSkills';
import NativeLanguages from '../components/NativeLanguages';
import NotificationSettings from '../components/NotificationSettings';
import PerfLogPanel from '../components/PerfLogPanel';
import PushTokenRow from '../components/PushTokenRow';
import ScreenWrapper, { SCREEN_PADDING } from '../components/ScreenWrapper';
import SpotifyConnect from '../components/SpotifyConnect';
import TabPane from '../components/TabPane';
import { TabSwitch } from '../components/TabSwitch';
import { Text } from '../components/Text';
import VersionInfo from '../components/VersionInfo';
import { Colors } from '../constants/theme';
import { sidebarWidthOf, useIsWide, useSidebarWidth } from '../hooks/useLayout';
import { usePersistedState } from '../hooks/usePersistedState';
import type { RootTabParamList } from '../types';
import { isSettingsTab, SETTINGS_TAB_KEY, SETTINGS_TABS, settingsTabsAsPills, type SettingsTab } from '../utils/panelTabs';
import { settingsBackTarget } from '../utils/settingsNav';
import { useBooks } from '../store/useBooks';
import { useSettingsTabAsk } from '../store/useSettingsTabAsk';

/** One group of settings in a card, with its title when the part inside doesn't have one */
function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      {title && <Text style={styles.title}>{title}</Text>}
      {children}
    </View>
  );
}

/**
 * Tells the parts inside (Storage in Your data) whether Settings shows. Only this reads the focus, so
 * leaving Settings redraws just those parts, not all of Settings.
 */
function ShownStatus({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  return <DrawerStatusContext.Provider value={focused ? 'open' : 'closed'}>{children}</DrawerStatusContext.Provider>;
}

/** The six tabs: pills with their icons beside the names where there's room, else each icon above its name */
function SettingsTabs({ selected, onSelect }: { selected: SettingsTab; onSelect: (tab: SettingsTab) => void }) {
  const { width } = useWindowDimensions();
  const sidebar = useSidebarWidth(sidebarWidthOf);
  const pills = settingsTabsAsPills(width - (useIsWide() ? sidebar : 0) - SCREEN_PADDING * 2);
  return (
    <View style={[styles.tabs, pills && styles.tabsPills]}>
      <TabSwitch options={[...SETTINGS_TABS]} selected={selected} onSelect={onSelect} underline={!pills} stacked={!pills} />
    </View>
  );
}

/** One tab's cards, scrolling under the tabs. Storage in Data reads itself again each time its tab opens */
function Pane({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  const screen = React.useContext(DrawerStatusContext);
  return (
    <DrawerStatusContext.Provider value={shown ? screen : 'closed'}>
      <TabPane shown={shown}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </TabPane>
    </DrawerStatusContext.Provider>
  );
}

/**
 * Settings, opened from the sidebar's cog or avatar, in tabs that stay under the title (LYR-306): General (account
 * and app), Learning (languages, quiz, notifications), Songs (Spotify and the browser extension), Books, Anki and
 * Data. The sidebar keeps only progress (plus Updates and Restart).
 */
export default function SettingsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Settings'>>();
  const back = () => navigation.navigate(settingsBackTarget(route.params?.from, useBooks.getState().appMode));

  // Android's back goes where the arrow does, not to the first tab. A focus effect, not the focus hook,
  // which drew all of Settings again on leaving it
  useFocusEffect(
    React.useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => sub.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [route.params?.from]),
  );

  const [tab, setTab] = usePersistedState<SettingsTab>(SETTINGS_TAB_KEY, 'general', isSettingsTab);
  // The sidebar's name asks for General
  const ask = useSettingsTabAsk((s) => s.ask);
  React.useLayoutEffect(() => {
    if (!ask) return;
    setTab(ask);
    useSettingsTabAsk.setState({ ask: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  const version = Constants.expoConfig?.version;
  return (
    // Storage in Your data reads itself only while its sidebar is open; here, while Settings and its tab are shown
    <ShownStatus>
      <ScreenWrapper>
        <View style={styles.header}>
          <TouchableOpacity onPress={back} style={styles.back} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.heading} accessibilityRole="header">
            Settings
          </Text>
        </View>
        <SettingsTabs selected={tab} onSelect={setTab} />
        <Pane shown={tab === 'general'}>
          <Section title="Account">
            <AccountCard />
          </Section>
          <Section title="App">
            {version && <Text style={styles.rowHint}>{`${Constants.expoConfig?.name ?? 'Lyricsionary'} ${version}`}</Text>}
            <AutoUpdateRow />
            <VersionInfo />
            <PerfLogPanel />
            {Platform.OS !== 'web' && <PushTokenRow />}
          </Section>
        </Pane>
        <Pane shown={tab === 'learning'}>
          <Section title="Languages">
            <NativeLanguages />
          </Section>
          <Section title="Quiz">
            <LevelButtonSkills />
          </Section>
          {Platform.OS !== 'web' && (
            <Section title="Notifications">
              <NotificationSettings />
            </Section>
          )}
        </Pane>
        <Pane shown={tab === 'songs'}>
          <Section>
            <SpotifyConnect />
          </Section>
          {Platform.OS === 'web' && (
            <Section>
              <BrowserExtension />
            </Section>
          )}
        </Pane>
        <Pane shown={tab === 'books'}>
          <Section title="Books">
            <DriveBooksSettings />
          </Section>
        </Pane>
        <Pane shown={tab === 'anki'}>
          <Section>
            <AnkiExport />
          </Section>
        </Pane>
        <Pane shown={tab === 'data'}>
          <Section>
            <DataTransfer />
          </Section>
        </Pane>
      </ScreenWrapper>
    </ShownStatus>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
  tabs: { maxWidth: 640 },
  tabsPills: { alignItems: 'flex-start' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.text },
  content: { gap: 16, paddingTop: 16, paddingBottom: 40, maxWidth: 640, width: '100%' },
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
