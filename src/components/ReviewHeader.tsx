import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { TextSource } from '../types';
import ReviewSourceSwitch from './ReviewSourceSwitch';

/**
 * What's above a review with no song names (LYR-346): one header, so the gap under the source switch is the same
 * everywhere
 */
export default function ReviewHeader({ children }: { children: React.ReactNode }) {
  return <View style={styles.header}>{children}</View>;
}

/** Learn's mode switch with the source switch under it, when `source` says whose review shows */
export function ReviewSwitches({ source, children }: { source?: TextSource; children: React.ReactNode }) {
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
