import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { TabSwitch } from './TabSwitch';
import { useIsWide } from '../hooks/useLayout';
import { modeSwitchFills } from '../utils/appMode';
import type { AppMode } from '../types';

/**
 * Songs | Books at the top of Songs and Books (LYR-187). It only opens the other screen: the app's mode
 * follows the tab shown (AppNavigator), so Learn, Editor and the reader show or hide with it.
 */
export default function ModeSwitch({ current }: { current: AppMode }) {
  const navigation = useNavigation<any>();
  const fill = modeSwitchFills(Platform.OS, useIsWide());
  return (
    <View style={[styles.row, !fill && styles.small]}>
      <TabSwitch
        fill={fill}
        options={[
          { key: 'songs', label: 'Songs', icon: 'musical-notes-outline' },
          { key: 'books', label: 'Books', icon: 'library-outline' },
        ]}
        selected={current}
        onSelect={(mode) => {
          if (mode !== current) navigation.navigate(mode === 'books' ? 'Books' : 'Songs');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginBottom: 12 },
  small: { alignItems: 'flex-start' },
});
