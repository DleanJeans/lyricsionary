import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { ReviewSource } from '../navigation/reviewHost';
import ReviewSourceSwitch from './ReviewSourceSwitch';

/**
 * What's above a review with no song names, the same in Songs' Learn and Books' (LYR-346): each drew its
 * own, and the gap under All | Songs | Books differed.
 */
export default function ReviewHeader({ children }: { children: React.ReactNode }) {
  return <View style={styles.header}>{children}</View>;
}

/** Learn's mode switch with All | Songs | Books under it, when `source` says whose review shows */
export function ReviewSwitches({ source, children }: { source?: ReviewSource; children: React.ReactNode }) {
  return (
    <View style={styles.switches}>
      {children}
      {source && <ReviewSourceSwitch current={source} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4, flexDirection: 'row' },
  switches: { gap: 8, alignItems: 'flex-start' },
});
