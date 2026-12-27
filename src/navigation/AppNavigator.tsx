import React, { useContext, useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createDrawerNavigator, DrawerStatusContext, type DrawerNavigationProp } from '@react-navigation/drawer';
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
import { useWebShortcuts } from '../hooks/useWebShortcuts';
import CustomTabBar from './CustomTabBar';
import DrawerContent from './DrawerContent';
import { RootTabParamList } from '../types';
import { useIsWide } from '../hooks/useLayout';
import { drawerScreenOptions } from './layoutNav';
import { HAS_WEB_TAB } from '../utils/webTab';
import { useBooks } from '../store/useBooks';
import { counterpartTab, modeOfTab, webAddressKeepsTab } from '../utils/appMode';
import { navigationRef } from './navigationRef';
import { getHostedReview, useIsReviewHosted } from './reviewHost';

const Tab = createBottomTabNavigator<RootTabParamList>();
const Drawer = createDrawerNavigator();

function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      // The app opens on Learn (where the launch review runs too), so Songs never flashes first
      initialRouteName="Learn"
      screenOptions={{ headerShown: false }}
      // Tabs stay attached behind the one shown, so DeepL's page in Web keeps running while Learn is open
      detachInactiveScreens={false}
    >
      <Tab.Screen name="Editor" component={EditorScreen} />
      {HAS_WEB_TAB && <Tab.Screen name="Web" component={WebScreen} />}
      <Tab.Screen name="Learn" component={LearnScreen} />
      {/* The Library (LYR-494): All, Songs, Books and Snippets, under one header */}
      <Tab.Screen name="Library" component={LibraryScreen} />
      {/* Drawn out of sight as the app opens, not on the first tap (tabs are lazy by default), so its
          song cards are counted behind Learn and show whole the first time Songs is opened */}
      <Tab.Screen name="Songs" component={SongsScreen} options={{ lazy: false }} />
      <Tab.Screen name="Books" component={BooksScreen} />
      <Tab.Screen name="Snippets" component={SnippetsScreen} />
      <Tab.Screen name="Read" component={ReadScreen} />
      <Tab.Screen name="Words" component={WordsScreen} />
      <Tab.Screen
        name="WordLookup"
        component={WordLookupScreen}
        options={{
          tabBarButton: () => null, // Hide from tab bar
        }}
      />
      {/* Opened by the sidebar's cog or avatar, not a tab of its own */}
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ tabBarButton: () => null }} />
      {/* Opened from Review setup and Review done, not a tab of its own */}
      <Tab.Screen name="ReviewHistory" component={ReviewHistoryScreen} options={{ tabBarButton: () => null }} />
    </Tab.Navigator>
  );
}

/**
 * Books mode (LYR-187): the mode follows the tab shown, so opening Books, the reader, or a song from a word's
 * context switches to its mode. Only as the app opens does it go the other way: Learn gives way to the reader
 * when the app was left in Books mode (not while a review is hosted, whose dialog lives in the tab it opened in).
 */
function useModeFollowsTab() {
  const loaded = useBooks((s) => s.loaded);
  const reviewHosted = useIsReviewHosted();
  const opened = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    const check = () => {
      if (!navigationRef.isReady()) return;
      const name = navigationRef.getCurrentRoute()?.name;
      if (!name) return;
      const { appMode, setAppMode } = useBooks.getState();
      const tabMode = modeOfTab(name);
      // A review hosted as the app opens holds Learn in place; on any other tab the mode follows it
      if (!opened.current && getHostedReview()) {
        if (name === 'Learn') return;
        opened.current = true;
      }
      if (!opened.current) {
        opened.current = true;
        // A web reload at /read or /books stays there, and the mode follows the page (LYR-222)
        const target = webAddressKeepsTab(typeof window !== 'undefined' ? window.location?.pathname : undefined) ? undefined : counterpartTab(name, appMode);
        if (target) (navigationRef as any).navigate('Tabs', { screen: target });
        else if (tabMode && tabMode !== appMode) setAppMode(tabMode);
        return;
      }
      if (tabMode && tabMode !== appMode) setAppMode(tabMode);
    };
    check();
    // The first check can come before the navigation is ready, with no state change after it
    const retry = setInterval(() => (opened.current ? clearInterval(retry) : check()), 300);
    const unsubscribe = navigationRef.addListener('state', check);
    return () => {
      clearInterval(retry);
      unsubscribe();
    };
  }, [loaded, reviewHosted]);
}

// The drawer's one screen: the tabs. On wide layouts the drawer stays closed and the tab bar's sidebar
// counts as open (its storage bar measures when shown)
function TabsScreen() {
  useModeFollowsTab();
  const navigation = useNavigation<DrawerNavigationProp<Record<string, undefined>>>();
  const isWide = useIsWide();
  const status = useContext(DrawerStatusContext);
  useEffect(() => {
    if (isWide) navigation.closeDrawer();
  }, [isWide, navigation]);
  return (
    <DrawerStatusContext.Provider value={isWide ? 'open' : status}>
      <TabNavigator />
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
      screenOptions={drawerScreenOptions(isWide)}
    >
      <Drawer.Screen name="Tabs" component={TabsScreen} />
    </Drawer.Navigator>
  );
}
