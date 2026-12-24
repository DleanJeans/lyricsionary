import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from './WebView';
import { useShrinkJobs } from '../services/coverShrink';
import { shrinkStoredCovers } from '../services/coverMigration';
import { shrinkPage } from '../utils/books/shrinkPage';

/** So shrinking the stored covers doesn't slow the app's start */
const MIGRATE_AFTER_MS = 4000;

/**
 * Shrinks the stored covers once after the app opens, and on the phone is where covers get drawn smaller
 * (LYR-309): a WebView nobody sees, there only while a cover waits.
 */
export default function CoverShrinker() {
  useEffect(() => {
    const timer = setTimeout(() => void shrinkStoredCovers().catch((e) => console.warn('Shrinking covers failed', e)), MIGRATE_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return Platform.OS === 'web' ? null : <Canvas />;
}

function Canvas() {
  const job = useShrinkJobs((s) => s.jobs[0]);
  if (!job) return null;
  const failed = () => job.failed(new Error("The cover couldn't be resized."));
  return (
    <View style={styles.hidden} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <WebView
        key={job.id}
        source={{ html: shrinkPage(job.cover) }}
        originWhitelist={['*']}
        onMessage={(event) => {
          try {
            const { small } = JSON.parse(event.nativeEvent.data);
            job.done(typeof small === 'string' ? small : null);
          } catch {
            failed();
          }
        }}
        onError={failed}
        onRenderProcessGone={failed}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 },
});
