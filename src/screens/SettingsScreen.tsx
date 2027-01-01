import AlphabetSettings from '../components/AlphabetSettings';
import { DrawerStatusContext } from '@react-navigation/drawer';
import { RouteProp, useFocusEffect, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import React from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { appBack } from '../utils/appBack';
import BackHeader from '../components/BackHeader';
import AccountCard from '../components/AccountCard';
import AutoUpdateRow from '../components/AutoUpdateRow';
import AnkiExport from '../components/AnkiExport';
import DataTransfer from '../components/DataTransfer';
import DriveBooksSettings from '../components/DriveBooksSettings';
import KeyboardTestPanel from '../components/KeyboardTestPanel';
import LoadTimerPanel from '../components/LoadTimerPanel';
import LearnFromSettings from '../components/LearnFromSettings';
import LearningLanguages from '../components/LearningLanguages';
import NativeLanguages from '../components/NativeLanguages';
import NotificationSettings from '../components/NotificationSettings';
import PerfLogPanel from '../components/PerfLogPanel';
import ProfilesCard from '../components/ProfilesCard';
import PushTokenRow from '../components/PushTokenRow';
import ScreenWrapper, { SCREEN_PADDING } from '../components/ScreenWrapper';
import TabPane from '../components/TabPane';
import { TabSwitch } from '../components/TabSwitch';
import { Text } from '../components/Text';
import VersionInfo from '../components/VersionInfo';
import NewApkLink from '../components/NewApkLink';
import { useNewApk } from '../store/useNewApk';
import { canUseProfiles } from '../services/profiles/switchProfile';
import { Colors } from '../constants/theme';
import { sidebarWidthOf, useIsWide, useSidebarWidth } from '../hooks/useLayout';
import { usePersistedState } from '../hooks/usePersistedState';
import type { RootTabParamList } from '../types';
import { isSettingsTab, SETTINGS_TAB_KEY, SETTINGS_TABS, settingsTabsAsPills, type SettingsTab } from '../utils/panelTabs';
import { settingsBackTarget } from '../utils/settingsNav';
import { currentLastText } from '../hooks/useLiveTexts';
import { learnTarget } from '../utils/lastTexts';
import { useBooks } from '../store/useBooks';
import { useSettingsTabAsk } from '../store/useSettingsTabAsk';
import { startLoad } from '../utils/loadTimer';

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
  // The APK's link is in Dev (LYR-668)
  const newApk = useNewApk();
  const pills = settingsTabsAsPills(width - (useIsWide() ? sidebar : 0) - SCREEN_PADDING * 2);
  return (
    <View style={[styles.tabs, pills && styles.tabsPills]}>
      <TabSwitch options={SETTINGS_TABS.map((t, i) => ({ ...t, shortcut: String(i + 1), newDot: t.key === 'dev' && newApk ? 'new app build' : undefined }))} selected={selected} onSelect={onSelect} underline={!pills} stacked={!pills} />
    </View>
  );
}

/** One tab's cards, scrolling under the tabs. Storage in Data reads itself again each time its tab opens */
function Pane({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  const screen = React.useContext(DrawerStatusContext);
  return (
    <DrawerStatusContext.Provider value={shown ? screen : 'closed'}>
      <TabPane shown={shown}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets>
          {children}
        </ScrollView>
      </TabPane>
    </DrawerStatusContext.Provider>
  );
}

/**
 * Settings, opened from the sidebar's cog or avatar, in tabs that stay under the title (LYR-306): General (account
 * and app), Learning (languages, quiz, notifications), Books, Anki, Data and Dev (the loading timer, quiz
 * timing and push token, LYR-491). The Songs settings are in the sidebar's Songs tab (LYR-368).
 */
export default function SettingsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Settings'>>();
  const back = () => {
    const to = settingsBackTarget(route.params?.from, learnTarget(null, currentLastText()));
    navigation.navigate(to.name, to.params);
  };

  // Android's back goes where the arrow does, not to the first tab. A focus effect, not the focus hook,
  // which drew all of Settings again on leaving it
  useFocusEffect(
    React.useCallback(() => {
      const sub = appBack.addEventListener('hardwareBackPress', () => {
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

  // The loading timer times a switch of tabs too, until the tab's cards are drawn
  const selectTab = (next: SettingsTab) => {
    if (next === tab) return;
    const end = startLoad(`Settings, ${SETTINGS_TABS.find((t) => t.key === next)?.label} tab`);
    setTab(next);
    end();
  };

  const version = Constants.expoConfig?.version;
  return (
    // Storage in Your data reads itself only while its sidebar is open; here, while Settings and its tab are shown
    <ShownStatus>
      <ScreenWrapper>
        <BackHeader title="Settings" onBack={back} />
        <SettingsTabs selected={tab} onSelect={selectTab} />
        <Pane shown={tab === 'general'}>
          {canUseProfiles && (
            <Section title="Profiles">
              <ProfilesCard />
            </Section>
          )}
          <Section title="Account">
            <AccountCard />
          </Section>
          <Section title="App">
            {version && <Text style={styles.rowHint}>{`${Constants.expoConfig?.name ?? 'Lyricsionary'} ${version}`}</Text>}
            <AutoUpdateRow />
            <VersionInfo />
          </Section>
        </Pane>
        <Pane shown={tab === 'learning'}>
          <Section title="Languages">
            <NativeLanguages />
            <View style={styles.divider} />
            <LearningLanguages />
            <View style={styles.divider} />
            <LearnFromSettings />
          </Section>
          <Section title="Alphabets">
            <AlphabetSettings />
          </Section>
          {Platform.OS !== 'web' && (
            <Section title="Notifications">
              <NotificationSettings />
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
        <Pane shown={tab === 'dev'}>
          <NewApkLink shown={tab === 'dev'} />
          {Platform.OS !== 'web' && (
            <Section title="Keyboard test">
              <KeyboardTestPanel />
            </Section>
          )}
          <Section>
            <LoadTimerPanel />
            <PerfLogPanel />
            {Platform.OS !== 'web' && <PushTokenRow />}
          </Section>
        </Pane>
      </ScreenWrapper>
    </ShownStatus>
  );
}

const styles = StyleSheet.create({
  tabs: { maxWidth: 640 },
  tabsPills: { alignItems: 'flex-start' },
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
  divider: { height: 1, backgroundColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  flex: { flex: 1 },
  rowLabel: { fontSize: 15, color: Colors.text },
  rowHint: { fontSize: 12, color: Colors.textSecondary },
  rowValue: { fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
});
