import React, { useContext, useDeferredValue, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createDrawerNavigator, DrawerStatusContext, getDrawerStatusFromState, type DrawerNavigationProp } from '@react-navigation/drawer';
import EditorScreen from '../screens/EditorScreen';
import WebScreen from '../screens/WebScreen';
import LearnScreen from '../screens/LearnScreen';
import SongsScreen from '../screens/SongsScreen';
import WordsScreen from '../screens/WordsScreen';
import BooksScreen from '../screens/BooksScreen';
import LibraryScreen from '../screens/LibraryScreen';
import SnippetsScreen from '../screens/SnippetsScreen';
import ReadScreen from '../screens/ReadScreen';
import WordLookupScreen from '../screens/WordLookupScreen';
import SettingsScreen from '../screens/SettingsScreen';
import ReviewHistoryScreen from '../screens/ReviewHistoryScreen';
import ChangelogScreen from '../screens/ChangelogScreen';
import { useWebShortcuts } from '../hooks/useWebShortcuts';
import CustomTabBar from './CustomTabBar';
import { TabScene } from './floatingTabBar';
import { PullUpScene, useRaisedScreens } from './pullUp';
import { LibrarySlides, useLibraryLayers } from './librarySlide';
import { PULL_UP_ROUTE } from '../utils/pullUp';
import { currentLastText } from '../hooks/useLiveTexts';
import { learnTarget } from '../utils/lastTexts';
import DrawerContent from './DrawerContent';
import { StoreHiddenContext } from '../hooks/useStoreWhileShown';
import { RootTabParamList } from '../types';
import { useIsWide } from '../hooks/useLayout';
import { drawerScreenOptions } from './layoutNav';
import { closedSidebarGesture, openSidebarGesture } from './sidebarGesture';
import { HAS_WEB_TAB } from '../utils/webTab';

const Tab = createBottomTabNavigator<RootTabParamList>();
const Drawer = createDrawerNavigator();

const webScreen = <WebScreen />;
// Read by our bottom-tabs patch, so the navigator's types don't know it
const raisedScreens: object = {
  useRaisedScreens(state: Parameters<typeof useRaisedScreens>[0]) {
    const pulled = useRaisedScreens(state);
    const slid = useLibraryLayers();
    return pulled ?? slid;
  },
};
// The Library's lists draw their own background, which makes way for the list sliding under it (LYR-549)
const libraryOptions = { sceneStyle: { backgroundColor: 'transparent' } };

// Android's hidden tabs keep their layout (the bottom-tabs patch, LYR-524). Not this one: a web page that counts as shown
// would go on drawing behind the other tabs, where it only has to keep running. Not so on iPhone: display: none takes the
// web view out of the window, where iOS suspends its page and DeepL never translated (LYR-634). The patch moves the tab
// off the screen there instead
function WebTab() {
  const hidden = !useIsFocused() && Platform.OS !== 'ios';
  return <View style={[{ flex: 1 }, hidden && { display: 'none' }]}>{webScreen}</View>;
}

function TabNavigator() {
  // The app opens on the text opened last: Learn for a song (where the launch review runs too, so Songs never
  // flashes first), the reader for a book or snippet (LYR-494)
  const [start] = useState(() => learnTarget(null, currentLastText()));
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      initialRouteName={start.name}
      screenOptions={{ headerShown: false }}
      // Tabs stay attached behind the one shown, so DeepL's page in Web keeps running while Learn is open
      detachInactiveScreens={false}
      layout={({ state, children }) => <LibrarySlides state={state}>{children}</LibrarySlides>}
      screenLayout={({ children, route }) => {
        const scene = <TabScene name={route.name}>{children}</TabScene>;
        return route.name === PULL_UP_ROUTE ? <PullUpScene>{scene}</PullUpScene> : scene;
      }}
      {...raisedScreens}
    >
      <Tab.Screen name="Editor" component={EditorScreen} />
      {HAS_WEB_TAB && <Tab.Screen name="Web" component={WebTab} />}
      <Tab.Screen name="Learn" component={LearnScreen} />
      {/* The Library (LYR-494): All, Songs, Books and Snippets, under one header */}
      <Tab.Screen name="Library" component={LibraryScreen} options={libraryOptions} />
      <Tab.Screen name="Songs" component={SongsScreen} options={libraryOptions} />
      <Tab.Screen name="Books" component={BooksScreen} options={libraryOptions} />
      <Tab.Screen name="Snippets" component={SnippetsScreen} options={libraryOptions} />
      <Tab.Screen name="Read" component={ReadScreen} initialParams={start.name === 'Read' ? start.params : undefined} />
      <Tab.Screen name="Words" component={WordsScreen} />
      {/* Opened by the sidebar's cog or avatar, not a tab of its own */}
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ tabBarButton: () => null }} />
      {/* Opened from Review setup and Review done, not a tab of its own */}
      <Tab.Screen name="ReviewHistory" component={ReviewHistoryScreen} options={{ tabBarButton: () => null }} />
      {/* Opened from the "No updates" bubble (LYR-644), not a tab of its own */}
      <Tab.Screen name="Changelog" component={ChangelogScreen} options={{ tabBarButton: () => null }} />
      {/* Pulled up over the screen it was opened from (LYR-544). Last, so it is drawn over all of them */}
      <Tab.Screen
        name="WordLookup"
        component={WordLookupScreen}
        options={{
          tabBarButton: () => null, // Hide from tab bar
          sceneStyle: { backgroundColor: 'transparent' },
        }}
      />
    </Tab.Navigator>
  );
}

const tabs = <TabNavigator />;

// The drawer's one screen: the tabs. On wide layouts the drawer stays closed and the tab bar's sidebar
// counts as open (its storage bar measures when shown)
function TabsScreen() {
  const navigation = useNavigation<DrawerNavigationProp<Record<string, undefined>>>();
  const isWide = useIsWide();
  const status = useContext(DrawerStatusContext);
  useEffect(() => {
    if (isWide) navigation.closeDrawer();
  }, [isWide, navigation]);
  // Under the phone's open sidebar the screen keeps its words, so a Quick quiz answer doesn't draw it again too. It
  // catches up after the sidebar closes, a piece at a time (LYR-513)
  const covered = useDeferredValue(!isWide && status === 'open');
  return (
    <DrawerStatusContext.Provider value={isWide ? 'open' : status}>
      <StoreHiddenContext.Provider value={covered}>{tabs}</StoreHiddenContext.Provider>
    </DrawerStatusContext.Provider>
  );
}

export default function AppNavigator() {
  const isWide = useIsWide();
  useWebShortcuts();
  // One tree for every width (see layoutNav): swapping navigators at the breakpoint would rebuild every
  // screen, losing the open tab and an ongoing review or Write session
  return (
    <Drawer.Navigator
      drawerContent={(props) => (isWide ? null : <DrawerContent {...props} />)}
      screenOptions={({ navigation }) => ({
        ...drawerScreenOptions(isWide),
        configureGestureHandler: getDrawerStatusFromState(navigation.getState()) === 'open' ? openSidebarGesture : closedSidebarGesture,
      })}
    >
      <Drawer.Screen name="Tabs" component={TabsScreen} />
    </Drawer.Navigator>
  );
}
