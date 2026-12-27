import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { TextSource } from '../types';
import ReviewSourceSwitch from './ReviewSourceSwitch';
import Collapse from './Collapse';

/**
 * What's above a review with no song names (LYR-346): one header, so the gap under the source switch is the same
 * everywhere
 */
export default function ReviewHeader({ children }: { children: React.ReactNode }) {
  return <View style={styles.header}>{children}</View>;
}

/**
 * Learn's mode switch with the source switch under it, when `source` says whose review shows. It folds away
 * once that review has `started` (LYR-573)
 */
export function ReviewSwitches({ source, started = false, children }: { source?: TextSource; started?: boolean; children: React.ReactNode }) {
  return (
    <View style={styles.switches}>
      {children}
      {source && (
        <Collapse open={!started} style={styles.source}>
          <View style={styles.sourceInner}>
            <ReviewSourceSwitch current={source} />
          </View>
        </Collapse>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4, flexDirection: 'row' },
  // Full width, for the folding row to measure itself in
  switches: { flex: 1, alignItems: 'flex-start' },
  source: { alignSelf: 'stretch' },
  // The gap is inside, so it folds away too
  sourceInner: { paddingTop: 8, alignItems: 'flex-start' },
});
