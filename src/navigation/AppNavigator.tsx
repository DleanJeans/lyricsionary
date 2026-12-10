import React from 'react';
import { useWindowDimensions } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createDrawerNavigator } from '@react-navigation/drawer';
import EditorScreen from '../screens/EditorScreen';
import WebScreen from '../screens/WebScreen';
import LearnScreen from '../screens/LearnScreen';
import SongsScreen from '../screens/SongsScreen';
import WordsScreen from '../screens/WordsScreen';
import WordLookupScreen from '../screens/WordLookupScreen';
import SettingsScreen from '../screens/SettingsScreen';
import CustomTabBar from './CustomTabBar';
import DrawerContent from './DrawerContent';
import { RootTabParamList } from '../types';
import { WIDE_BREAKPOINT } from '../hooks/useLayout';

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
      <Tab.Screen name="Web" component={WebScreen} />
      <Tab.Screen name="Learn" component={LearnScreen} />
      <Tab.Screen name="Songs" component={SongsScreen} />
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
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;

  // On wide screens, use tab navigator with built-in sidebar
  // On narrow screens, wrap with drawer navigator
  if (isWide) {
    return <TabNavigator />;
  }

  return (
    <Drawer.Navigator
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: 'front',
        drawerPosition: 'right',
        drawerStyle: {
          width: 280,
        },
        swipeEdgeWidth: 60,
        // The overlay is always mounted (even when closed) and accessibility apps
        // read its default "Close drawer" label on every tap; keep it blank.
        overlayAccessibilityLabel: '',
      }}
    >
      <Drawer.Screen name="Tabs" component={TabNavigator} />
    </Drawer.Navigator>
  );
}
