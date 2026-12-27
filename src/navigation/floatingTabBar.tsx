import { requireOptionalNativeModule } from 'expo';
import type { GlassView } from 'expo-glass-effect';
import React, { useLayoutEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Colors } from '../constants/theme';
import { useIsWide } from '../hooks/useLayout';
import { tabBarHiddenFor, useReadingFocus } from '../store/useReadingFocus';
import { BARLESS_ROUTES, FLOWS_UNDER_BAR, floatingBarSpace } from '../utils/floatingTabBar';
import { launchHidesTabBar, useLaunchPhase } from './launchLoading';
import { useLibrarySeeThrough } from './librarySlide';

/**
 * Apple's Liquid Glass view (iOS 26), or null. An over-the-air update also reaches apps built before the glass
 * module was added, so the package is only loaded once the app is known to have it
 */
export const Glass: typeof GlassView | null = (() => {
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoGlassEffect')) return null;
  const glass = require('expo-glass-effect') as typeof import('expo-glass-effect');
  return glass.isGlassEffectAPIAvailable() && glass.isLiquidGlassAvailable() ? glass.GlassView : null;
})();

/**
 * What the bars that stay over the text are made of (LYR-566): Liquid Glass on the iPhones that have it, a plain fill on
 * Android, where blurring what scrolls behind is slow. Null: web, and other iPhones, whose headers are as before
 */
export const OVER_TEXT_BARS: 'glass' | 'solid' | null = Glass ? 'glass' : Platform.OS === 'android' ? 'solid' : null;

/** The room a list leaves at its end: over the floating bar, or over the home indicator where there's no such bar */
export function useListBottomInset() {
  const insets = useSafeAreaInsets();
  const isWide = useIsWide();
  return floatingBarSpace(Platform.OS, isWide, insets.bottom) || insets.bottom;
}

/** How much the floating bar covers, for things pinned to the bottom of a screen it lies over */
export function useFloatingBarSpace() {
  const insets = useSafeAreaInsets();
  return floatingBarSpace(Platform.OS, useIsWide(), insets.bottom);
}

/** The screens whose text runs behind the bar just now */
const useUnderBar = create<Record<string, boolean>>(() => ({}));

/**
 * Drawn by a screen while its text should run behind the bar; without it the screen ends above it, where its sheets
 * and buttons stay clear. The text then needs `useFloatingBarSpace` of room at its end
 */
export function RunsUnderBar({ name }: { name: string }) {
  useLayoutEffect(() => {
    useUnderBar.setState({ [name]: true });
    return () => useUnderBar.setState({ [name]: false });
  }, [name]);
  return null;
}

/** One tab's screen: ends above the floating bar, unless its list runs behind it or the bar isn't shown */
export function TabScene({ name, children }: { name: string; children: React.ReactNode }) {
  return Platform.OS === 'ios' ? <ClearOfBar name={name}>{children}</ClearOfBar> : <>{children}</>;
}

function ClearOfBar({ name, children }: { name: string; children: React.ReactNode }) {
  const space = useFloatingBarSpace();
  const readingHidden = useReadingFocus((s) => s.hidden);
  const launchPhase = useLaunchPhase();
  const runsUnder = useUnderBar((s) => !!s[name]);
  const seeThrough = useLibrarySeeThrough(name);
  const barHidden = BARLESS_ROUTES.includes(name) || tabBarHiddenFor(name, readingHidden) || launchHidesTabBar(launchPhase);
  const padding = barHidden || runsUnder || FLOWS_UNDER_BAR.includes(name) ? 0 : space;
  return <View style={[styles.scene, padding > 0 && { paddingBottom: padding }, seeThrough && styles.seeThrough]}>{children}</View>;
}

const styles = StyleSheet.create({
  scene: { flex: 1, backgroundColor: Colors.background },
  seeThrough: { backgroundColor: 'transparent' },
});
