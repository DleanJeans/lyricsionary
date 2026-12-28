import { shortcut } from '../utils/webShortcuts';
import { tabBarHiddenFor, useReadingFocus } from '../store/useReadingFocus';
import { isLibraryFilter, isLibraryRoute, libraryRouteOf, litTab, SIDEBAR_CHILDREN, tabsOf, type LibraryFilter } from '../utils/navTabs';
import { usePersistedState } from '../hooks/usePersistedState';
import { LIBRARY_FILTER_KEY } from '../store/useLibrary';
import { Ionicons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { DrawerActions } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import VersionInfo from '../components/VersionInfo';
import ProgressPanel from '../components/ProgressPanel';
import SidebarAccountRow from '../components/SidebarAccountRow';
import SidebarAvatar from '../components/SidebarAvatar';
import SidebarSpotify from '../components/SidebarSpotify';
import { openSettings } from './navigationRef';
import { Glass } from './floatingTabBar';
import { GLASS_ICON } from '../utils/glassHeader';
import { BARLESS_ROUTES, FLOATING_BAR_HEIGHT, FLOATING_BAR_SIDE, floatingBarBottom, hasFloatingTabBar } from '../utils/floatingTabBar';
import { currentLastText } from '../hooks/useLiveTexts';
import { learnTarget, type LearnRoute } from '../utils/lastTexts';
import { Colors, Radius, Tint } from '../constants/theme';
import { isSidebarCollapsed, sidebarWidthOf, useSidebarTransition, useSidebarWidth, WIDE_BREAKPOINT } from '../hooks/useLayout';
import { useResizeDrag } from '../hooks/useResizeDrag';
import Constants from 'expo-constants';
import { useStore } from '../store/useStore';
import { launchHidesTabBar, useLaunchPhase } from './launchLoading';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';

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
      Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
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
    key: string;
  }
> = {
  Editor: {
    icon: 'create-outline',
    iconFocused: 'create',
    label: 'Editor',
    key: 'E',
  },
  Web: {
    icon: 'globe-outline',
    iconFocused: 'globe',
    label: 'Web',
    key: '',
  },
  Learn: {
    icon: 'school-outline',
    iconFocused: 'school',
    label: 'Learn',
    key: 'L',
  },
  Words: {
    icon: 'book-outline',
    iconFocused: 'book',
    label: 'Words',
    key: 'W',
  },
  Library: {
    icon: 'library-outline',
    iconFocused: 'library',
    label: 'Library',
    key: 'B',
  },
};

export default function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const [libraryFilter] = usePersistedState<LibraryFilter>(LIBRARY_FILTER_KEY, 'all', isLibraryFilter);
  const readingHidden = useReadingFocus((s) => s.hidden);
  const lookupOnLeft = useReadingFocus((s) => s.lookupOnLeft);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= WIDE_BREAKPOINT;
  const sidebarWidth = useSidebarWidth(sidebarWidthOf);
  const collapsed = useSidebarWidth(isSidebarCollapsed);
  const animating = useSidebarWidth((s) => s.animating);
  const setCollapsed = useSidebarWidth((s) => s.setCollapsed);
  const widthTransition = useSidebarTransition('width');
  const appName = Constants.expoConfig?.name ?? 'Lyricsionary';
  const dragStart = useRef(0);
  // Dragging the sidebar's right edge resizes it (mouse on web)
  const resizer = useResizeDrag({
    onStart: () => {
      dragStart.current = useSidebarWidth.getState().width;
    },
    onMove: (dx) => useSidebarWidth.getState().setWidth(dragStart.current + dx),
    onEnd: () => useSidebarWidth.getState().save(),
  });

  const current = state.routes[state.index].name;
  // Which of Learn and the reader showed last this session: the Learn tab goes back to it
  const learnShown = useRef<LearnRoute | null>(null);
  if (current === 'Learn' || current === 'Read') learnShown.current = current;
  const lit = litTab(current, isWide);
  // The bar's items, each with the route it opens: Library opens the filter picked last (LYR-494)
  const items = tabsOf(isWide).flatMap((name) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return [];
    const target = name === 'Library' ? state.routes.find((r) => r.name === libraryRouteOf(libraryFilter)) ?? route : route;
    // Already there: any Library route for Library, the reader for Learn
    const there = name === 'Library' ? isLibraryRoute(current) : name === 'Learn' ? lit === 'Learn' : current === name;
    return [{ route, target, focused: lit === name, there }];
  });

  const handlePress = ({ route, target, there }: (typeof items)[number]) => {
    const event = navigation.emit({
      type: 'tabPress',
      target: target.key,
      canPreventDefault: true,
    });
    if (there || event.defaultPrevented) return;
    if (route.name === 'Learn') {
      const to = learnTarget(learnShown.current, currentLastText());
      // With nothing to say, the screen keeps what it was showing (its address too)
      navigation.navigate(to.name, to.params ?? state.routes.find((r) => r.name === to.name)?.params);
    } else navigation.navigate(target.name);
  };

  // While the app starts (LYR-158): the loading screen stands alone, without the tab bar
  const launchPhase = useLaunchPhase();
  // Hide reading UI (LYR-214): the Read screen alone, without the tab bar or the sidebar
  if (tabBarHiddenFor(state.routes[state.index]?.name, readingHidden, isWide && lookupOnLeft)) return null;
  if (!isWide && launchHidesTabBar(launchPhase)) return null;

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
          collapsed && styles.sidebarCollapsed,
          animating && styles.clip,
          widthTransition,
        ]}
      >
        {/* Logo */}
        <View style={[styles.logoRow, collapsed && styles.logoColumn]}>
          <Ionicons
            name="musical-notes"
            size={26}
            color={Colors.primary}
          />
          {/* A narrow sidebar gets a smaller name, so it stays whole beside the button */}
          {!collapsed && <Text style={[styles.appName, sidebarWidth < 215 && styles.appNameSmall]}>{appName}</Text>}
          <Pressable
            {...shortcut('\\')}
            style={({ pressed }) => [styles.collapseButton, pressed && styles.itemPressed]}
            onPress={() => setCollapsed(!collapsed)}
            accessibilityRole="button"
            accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-back'} size={18} color={Colors.primaryLight} />
          </Pressable>
        </View>

        <View style={styles.divider} />

        {/* Nav items */}
        {items.map((item) => {
          const { route, focused } = item;
          const meta = TAB_META[route.name];
          const child = SIDEBAR_CHILDREN.includes(route.name);
          return (
            <Pressable
              key={route.key}
              {...(meta.key && shortcut(meta.key))}
              style={({ pressed }) => [
                styles.sideItem,
                child && styles.sideItemChild,
                collapsed && styles.sideItemCollapsed,
                child && collapsed && styles.sideItemChildCollapsed,
                focused && styles.sideItemActive,
                pressed && styles.itemPressed,
              ]}
              onPress={() => handlePress(item)}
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
                  size={child ? 17 : 20}
                  color={focused ? Colors.primary : Colors.textMuted}
                />
              )}
              {!collapsed && (
                <Text
                  style={[
                    styles.sideLabel,
                    child && styles.sideLabelChild,
                    focused && styles.sideLabelActive,
                  ]}
                >
                  {meta.label}
                </Text>
              )}
            </Pressable>
          );
        })}

        {/* Progress under the nav: its tabs stay, what's under them scrolls (LYR-306); settings live on their own screen.
            Collapsed (LYR-248): no progress, only the space */}
        {collapsed ? (
          <View style={styles.sideScroll} />
        ) : (
          <View style={styles.progress}>
            <ProgressPanel inset={4} onOpenWord={(songId, focus) => navigation.navigate('Learn', { songId, focus })} />
          </View>
        )}
        {/* Updates and Reload stay at hand for a quick reload, then the account with the Settings cog */}
        <View style={styles.sideFooter}>
          <SidebarSpotify compact={collapsed} />
          <VersionInfo compact={collapsed} />
          <View style={styles.divider} />
          <SidebarAccountRow onOpenSettings={openSettings} compact={collapsed} listAbove />
        </View>
        {!collapsed && <View {...resizer} style={styles.resizeHandle} />}
      </View>
    );
  }

  /* ─── Narrow: bottom bar ─────────────────────────────────────── */
  // Word detail has its own back and Save, and the bar would cover its bottom sections; Settings has its own back
  if (BARLESS_ROUTES.includes(state.routes[state.index].name)) return null;

  // iPhone (LYR-527): a pill floating over the screens, in Liquid Glass where the phone has it
  const floating = hasFloatingTabBar(Platform.OS, isWide);
  const glass = floating && !!Glass;
  const tabButtons = items.map((item) => {
        const { route, focused } = item;
        const meta = TAB_META[route.name];
        return (
          <Pressable
            key={route.key}
            {...(meta.key && shortcut(meta.key))}
            style={({ pressed }) => [
              styles.bottomItem,
              floating && styles.floatingItem,
              focused && (glass ? styles.glassItemActive : styles.bottomItemActive),
              pressed && styles.itemPressed,
            ]}
            onPress={() => handlePress(item)}
            accessibilityRole="tab"
            accessibilityLabel={meta.label}
            accessibilityHint={`Switch to ${meta.label}`}
            accessibilityState={{
              selected: focused,
            }}
          >
            <Ionicons
              name={focused ? meta.iconFocused : meta.icon}
              size={22}
              color={focused ? (glass ? Colors.primaryLight : Colors.primary) : glass ? GLASS_ICON : Colors.textMuted}
            />
            <Text
              style={[
                styles.bottomLabel,
                glass && styles.glassLabel,
                focused && styles.bottomLabelActive,
                focused && glass && styles.glassLabelActive,
              ]}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      });

  // The sidebar's button, on the side it opens from (LYR-609): swiping for it is easy to miss. Not a tab, so it never lights up
  const sidebarButton = (
    <Pressable
      key="sidebar"
      style={({ pressed }) => [styles.bottomItem, floating && styles.floatingItem, pressed && styles.itemPressed]}
      onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
      accessibilityRole="button"
      accessibilityLabel="Open sidebar"
    >
      <SidebarAvatar size={22} />
      <Text style={[styles.bottomLabel, glass && styles.glassLabel]}>You</Text>
    </Pressable>
  );

  if (floating) {
    const place = [styles.floatingBar, { bottom: floatingBarBottom(insets.bottom) }];
    return Glass ? (
      <Glass style={place} colorScheme="dark" glassEffectStyle="regular">
        {tabButtons}
        {sidebarButton}
      </Glass>
    ) : (
      <View style={[place, styles.floatingSolid]}>
        {tabButtons}
        {sidebarButton}
      </View>
    );
  }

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
      {tabButtons}
      {sidebarButton}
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
  sidebarCollapsed: {
    paddingHorizontal: 8,
  },
  clip: {
    overflow: 'hidden',
  },
  resizeHandle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: -4,
    width: 8,
    zIndex: 101,
    ...({ cursor: 'col-resize', touchAction: 'none', userSelect: 'none' } as object),
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
    paddingBottom: 16,
  },
  logoColumn: {
    flexDirection: 'column',
    gap: 10,
    paddingLeft: 0,
  },
  appName: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  appNameSmall: {
    fontSize: 13,
  },
  collapseButton: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: Radius.tile,
    gap: 12,
    marginBottom: 4,
  },
  sideItemChild: {
    marginLeft: 28,
    minHeight: 40,
    paddingVertical: 4,
  },
  sideItemChildCollapsed: {
    marginLeft: 12,
  },
  sideLabelChild: {
    fontSize: 14,
  },
  sideItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  // An even fill: a bar on one side tapers around the rounded corners (LYR-328)
  sideItemActive: {
    backgroundColor: Tint.selected,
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
  progress: {
    flex: 1,
    minHeight: 0,
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  sideFooter: {
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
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
  floatingBar: {
    position: 'absolute',
    left: FLOATING_BAR_SIDE,
    right: FLOATING_BAR_SIDE,
    height: FLOATING_BAR_HEIGHT,
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: FLOATING_BAR_HEIGHT / 2,
  },
  // Before iOS 26, or before a build that has the glass
  floatingSolid: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 3,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 8 },
  },
  floatingItem: {
    minHeight: 0,
    borderRadius: FLOATING_BAR_HEIGHT / 2,
    gap: 2,
  },
  glassItemActive: {
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  glassLabel: {
    color: GLASS_ICON,
  },
  glassLabelActive: {
    color: Colors.primaryLight,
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
