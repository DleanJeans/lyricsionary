import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { sidebarWidthOf, useIsWide, useSidebarWidth } from '../hooks/useLayout';
import { useReadyToCount } from '../hooks/useReadyToCount';
import { usePersistedState } from '../hooks/usePersistedState';
import { useStore } from '../store/useStore';
import { MUSIC_SOURCES, musicReady } from '../utils/musicSources';
import { isSidebarTab, SIDEBAR_TAB_ICONS_WIDTH, SIDEBAR_TAB_KEY, SIDEBAR_TABS, type SidebarTab } from '../utils/panelTabs';
import ProgressStats from './ProgressStats';
import KeptScrollView from './KeptScrollView';
import QuickQuiz from './QuickQuiz';
import SidebarStreaks from './SidebarStreaks';
import SongsSettings from './SongsSettings';
import TabPane from './TabPane';
import { TabSwitch } from './TabSwitch';
import UsageTime from './UsageTime';
import WordOfTheDay from './WordOfTheDay';

type OpenWord = React.ComponentProps<typeof WordOfTheDay>['onOpen'];

/** Today | Progress | Songs; its own part, so dragging the web sidebar's edge redraws only the tabs */
function SidebarTabs({ selected, onSelect }: { selected: SidebarTab; onSelect: (tab: SidebarTab) => void }) {
  const isWide = useIsWide();
  const width = useSidebarWidth(sidebarWidthOf);
  // The phone's drawer is too narrow for three icons beside the names
  const names = !isWide || width < SIDEBAR_TAB_ICONS_WIDTH;
  const connected = useStore(musicReady);
  const sourceName = useStore((s) => MUSIC_SOURCES[s.musicSource].name);
  const options = SIDEBAR_TABS.map(({ key, label, icon }) => ({
    key,
    label,
    icon: names ? undefined : icon,
    ...(key === 'songs' && !connected && { warning: true, accessibilityLabel: `Songs, ${sourceName} disconnected` }),
  }));
  return (
    <TabSwitch
      fill
      fit
      compact={isWide}
      options={options}
      selected={selected}
      onSelect={onSelect}
    />
  );
}

/**
 * The sidebar's tabs, the same on the phone's drawer and the wide sidebar (LYR-306): Today has each language's streak,
 * the Quick quiz and the word of the day; Progress has the week, words by score, vocabulary level and time in the app; Songs has the
 * Songs settings (LYR-368). The tabs stay in place and only what's under them scrolls. Other settings live on their
 * own screen.
 */
export default function ProgressPanel({ onOpenWord, onLeave, inset }: { onOpenWord: OpenWord; /** The phone's drawer closes before another screen opens */ onLeave?: () => void; /** Room left and right */ inset: number }) {
  const [tab, setTab] = usePersistedState<SidebarTab>(SIDEBAR_TAB_KEY, 'today', isSidebarTab);
  const content = [styles.content, { paddingHorizontal: inset }];
  // The other tabs, left open last time, wait for the sidebar to be on screen
  const ready = useReadyToCount();
  return (
    <View style={styles.panel}>
      <View style={{ paddingHorizontal: inset }}>
        <SidebarTabs selected={tab} onSelect={setTab} />
      </View>
      <TabPane shown={tab === 'today'}>
        {/* The Quick quiz's next question is often shorter than the answered one: the scroll stays put (LYR-658) */}
        <KeptScrollView style={styles.scroll} contentContainerStyle={content} showsVerticalScrollIndicator={false}>
          <SidebarStreaks />
          <QuickQuiz onLeave={onLeave} />
          <WordOfTheDay onOpen={onOpenWord} />
        </KeptScrollView>
      </TabPane>
      <TabPane shown={tab === 'progress'}>
        <ScrollView style={styles.scroll} contentContainerStyle={content} showsVerticalScrollIndicator={false}>
          {ready && (
            <>
              <ProgressStats onLeave={onLeave} />
              <UsageTime />
            </>
          )}
        </ScrollView>
      </TabPane>
      <TabPane shown={tab === 'songs'}>
        <ScrollView style={styles.scroll} contentContainerStyle={content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {ready && <SongsSettings />}
        </ScrollView>
      </TabPane>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  scroll: { flex: 1 },
  content: { gap: 12, paddingTop: 16, paddingBottom: 16 },
});
