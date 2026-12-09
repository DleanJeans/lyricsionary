import { Ionicons } from '@expo/vector-icons';
import AccountCard from '../components/AccountCard';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import VersionInfo from '../components/VersionInfo';
import DataTransfer from '../components/DataTransfer';
import SpotifyConnect from '../components/SpotifyConnect';
import BrowserExtension from '../components/BrowserExtension';
import SidebarStreaks from '../components/SidebarStreaks';
import { Colors } from '../constants/theme';
import { useSidebarWidth, WIDE_BREAKPOINT } from '../hooks/useLayout';
import Constants from 'expo-constants';
import { useStore } from '../store/useStore';

// The Web tab's icon: the current site's favicon (the globe when it has none), with a spinning ring
// around it while DeepL translates
function WebTabIcon({ focused, size }: { focused: boolean; size: number }) {
  const site = useStore((s) => s.webSite);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [site.favicon]);
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!site.translating) return;
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [site.translating, spin]);

  if (!site.favicon || failed) {
    return (
      <Ionicons
        name={focused ? 'globe' : 'globe-outline'}
        size={size}
        color={focused ? Colors.primary : Colors.textMuted}
      />
    );
  }
  const ring = size + 8;
  return (
    <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
      <Image
        source={{ uri: site.favicon }}
        onError={() => setFailed(true)}
        style={{ width: size - 4, height: size - 4, borderRadius: 4, opacity: focused ? 1 : 0.6 }}
      />
      {site.translating && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: ring,
            height: ring,
            borderRadius: ring / 2,
            borderWidth: 2,
            borderColor: `${Colors.primary}33`,
            borderTopColor: Colors.primary,
            transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
          }}
        />
      )}
    </View>
  );
}

type IoniconName = keyof typeof Ionicons.glyphMap;

const TAB_META: Record<
  string,
  {
    icon: IoniconName;
    iconFocused: IoniconName;
    label: string;
  }
> = {
  Editor: {
    icon: 'create-outline',
    iconFocused: 'create',
    label: 'Editor',
  },
  Web: {
    icon: 'globe-outline',
    iconFocused: 'globe',
    label: 'Web',
  },
  Learn: {
    icon: 'school-outline',
    iconFocused: 'school',
    label: 'Learn',
  },
  Songs: {
    icon: 'musical-notes-outline',
    iconFocused: 'musical-notes',
    label: 'Songs',
  },
  Words: {
    icon: 'book-outline',
    iconFocused: 'book',
    label: 'Words',
  },
};

export default function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= WIDE_BREAKPOINT;
  const sidebarWidth = useSidebarWidth((s) => s.width);
  const dragStart = useRef(0);
  // Dragging the sidebar's right edge resizes it (mouse on web)
  const resizer = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragStart.current = useSidebarWidth.getState().width;
      },
      onPanResponderMove: (_e, g) => useSidebarWidth.getState().setWidth(dragStart.current + g.dx),
      onPanResponderRelease: () => useSidebarWidth.getState().save(),
      onPanResponderTerminate: () => useSidebarWidth.getState().save(),
    }),
  ).current;

  const handlePress = (routeName: string, routeKey: string, focused: boolean) => {
    const event = navigation.emit({
      type: 'tabPress',
      target: routeKey,
      canPreventDefault: true,
    });
    if (!focused && !event.defaultPrevented) {
      navigation.navigate(routeName);
    }
  };

  /* ─── Wide: left sidebar ─────────────────────────────────────── */
  if (isWide) {
    return (
      <View
        style={[
          styles.sidebar,
          {
            width: sidebarWidth,
            paddingTop: Math.max(insets.top, 20),
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {/* Logo */}
        <View style={styles.logoRow}>
          <Ionicons
            name="musical-notes"
            size={26}
            color={Colors.primary}
          />
          <Text style={styles.appName}>{Constants.expoConfig?.name ?? 'Lyricsionary'}</Text>
        </View>

        <View style={styles.divider} />

        {/* Nav items */}
        {state.routes.map((route, index) => {
          const meta = TAB_META[route.name];
          if (!meta) return null;
          const focused = index === state.index;
          return (
            <Pressable
              key={route.key}
              style={({ pressed }) => [
                styles.sideItem,
                focused && styles.sideItemActive,
                pressed && styles.itemPressed,
              ]}
              onPress={() => handlePress(route.name, route.key, focused)}
              accessibilityRole="tab"
              accessibilityLabel={meta.label}
              accessibilityHint={`Switch to ${meta.label}`}
              accessibilityState={{
                selected: focused,
              }}
            >
              {route.name === 'Web' ? (
                <WebTabIcon focused={focused} size={20} />
              ) : (
                <Ionicons
                  name={focused ? meta.iconFocused : meta.icon}
                  size={20}
                  color={focused ? Colors.primary : Colors.textMuted}
                />
              )}
              <Text
                style={[
                  styles.sideLabel,
                  focused && styles.sideLabelActive,
                ]}
              >
                {meta.label}
              </Text>
            </Pressable>
          );
        })}

        {/* Account, Spotify (sign-in and Song mode) and version at the bottom; scrolls when the window is short */}
        <ScrollView style={styles.sideScroll} contentContainerStyle={styles.sideScrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.versionInfoContainer}>
          <View style={styles.divider} />
          <SidebarStreaks />
          <View style={styles.divider} />
          <AccountCard />
          <View style={styles.divider} />
          <SpotifyConnect />
          {Platform.OS === 'web' && <View style={styles.divider} />}
          <BrowserExtension />
          <View style={styles.divider} />
          <VersionInfo />
          <View style={styles.divider} />
          <DataTransfer />
        </View>
        </ScrollView>
        <View {...resizer.panHandlers} style={styles.resizeHandle} />
      </View>
    );
  }

  /* ─── Narrow: bottom bar ─────────────────────────────────────── */
  // Word detail has its own back and Save, and the bar would cover its bottom sections
  if (state.routes[state.index].name === 'WordLookup') return null;

  return (
    <View
      style={[
        styles.bottomBar,
        {
          // Extra space under the tabs as padding, since a margin shows the window behind the bar
          paddingBottom: Math.max(insets.bottom, 8) + 8,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const meta = TAB_META[route.name];
        if (!meta) return null;
        const focused = index === state.index;
        return (
          <Pressable
            key={route.key}
            style={({ pressed }) => [
              styles.bottomItem,
              focused && styles.bottomItemActive,
              pressed && styles.itemPressed,
            ]}
            onPress={() => handlePress(route.name, route.key, focused)}
            accessibilityRole="tab"
            accessibilityLabel={meta.label}
            accessibilityHint={`Switch to ${meta.label}`}
            accessibilityState={{
              selected: focused,
            }}
          >
            {route.name === 'Web' ? (
              <WebTabIcon focused={focused} size={22} />
            ) : (
              <Ionicons
                name={focused ? meta.iconFocused : meta.icon}
                size={22}
                color={focused ? Colors.primary : Colors.textMuted}
              />
            )}
            <Text
              style={[
                styles.bottomLabel,
                focused && styles.bottomLabelActive,
              ]}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  /* Sidebar */
  sidebar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: Colors.surface,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    paddingHorizontal: 12,
    zIndex: 100,
  },
  resizeHandle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: -4,
    width: 8,
    zIndex: 101,
    ...({ cursor: 'col-resize' } as object),
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 16,
  },
  appName: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginBottom: 12,
    marginHorizontal: 4,
  },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
    gap: 12,
    marginBottom: 4,
  },
  sideItemActive: {
    backgroundColor: `${Colors.primary}22`,
    borderLeftColor: Colors.primary,
  },
  sideLabel: {
    fontSize: 15,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  sideLabelActive: {
    color: Colors.primary,
    fontWeight: '600',
  },
  sideScroll: {
    flex: 1,
  },
  sideScrollContent: {
    flexGrow: 1,
  },
  versionInfoContainer: {
    marginTop: 'auto',
    paddingTop: 12,
    gap: 12,
  },

  /* Bottom bar */
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: 8,
    paddingTop: 8,
    gap: 4,
  },
  bottomItem: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    gap: 3,
  },
  bottomItemActive: {
    backgroundColor: `${Colors.primary}22`,
  },
  itemPressed: {
    opacity: 0.72,
  },
  bottomLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  bottomLabelActive: {
    color: Colors.primary,
    fontWeight: '600',
  },
});
