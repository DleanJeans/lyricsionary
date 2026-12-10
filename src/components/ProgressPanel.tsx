import React from 'react';
import { StyleSheet, View } from 'react-native';
import ProgressStats from './ProgressStats';
import SidebarStreaks from './SidebarStreaks';
import UsageTime from './UsageTime';
import WordOfTheDay from './WordOfTheDay';

type OpenWord = React.ComponentProps<typeof WordOfTheDay>['onOpen'];

/**
 * The sidebar's progress, the same on the phone's drawer and the wide sidebar: each language's streak,
 * the stats and daily goal, time in the app and the word of the day. Settings live on their own screen.
 */
export default function ProgressPanel({ onOpenWord }: { onOpenWord: OpenWord }) {
  return (
    <View style={styles.container}>
      <SidebarStreaks />
      <ProgressStats />
      <UsageTime />
      <WordOfTheDay onOpen={onOpenWord} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 20 },
});
