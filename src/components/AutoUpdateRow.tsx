import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useStore } from '../store/useStore';
import SwitchRow from './SwitchRow';

/**
 * Settings' App: how a downloaded update is applied; per device, not synced. "Apply updates on next launch"
 * (on by default, LYR-191) downloads it in the background and never reloads the app mid-use. Off, the app can
 * instead update and reload by itself when opened again (never in a review or while typing)
 */
export default function AutoUpdateRow() {
  const nextLaunch = useStore((s) => s.applyUpdatesOnNextLaunch);
  const setNextLaunch = useStore((s) => s.setApplyUpdatesOnNextLaunch);
  const on = useStore((s) => s.autoUpdateOnResume);
  const setOn = useStore((s) => s.setAutoUpdateOnResume);
  return (
    <View style={styles.group}>
      <SwitchRow
        label="Apply updates on next launch"
        hint="Updates download in the background and are used the next time the app opens. Tap the update button to use one right away."
        value={nextLaunch}
        onValueChange={(v) => void setNextLaunch(v)}
      />
      {/* Only matters when updates aren't left for the next launch */}
      {!nextLaunch && (
        <SwitchRow label="Auto update and reload when coming back to the app" value={on} onValueChange={(v) => void setOn(v)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
});
