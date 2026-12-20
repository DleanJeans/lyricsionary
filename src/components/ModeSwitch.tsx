import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { TabSwitch } from './TabSwitch';
import type { AppMode } from '../types';

/**
 * Songs | Books at the top of Songs and Books (LYR-187). It only opens the other screen: the app's mode
 * follows the tab shown (AppNavigator), so Learn, Editor and the reader show or hide with it.
 */
export default function ModeSwitch({ current }: { current: AppMode }) {
  const navigation = useNavigation<any>();
  return (
    <View style={styles.row}>
      <TabSwitch
        fill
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
});
