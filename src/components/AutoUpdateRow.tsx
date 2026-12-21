import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { Text } from './Text';

const NEXT_LAUNCH_LABEL = 'Apply updates on next launch';
const AUTO_RELOAD_LABEL = 'Auto update and reload when coming back to the app';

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
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.label}>{NEXT_LAUNCH_LABEL}</Text>
          <Text style={styles.hint}>
            Updates download in the background and are used the next time the app opens. Tap the update button to use one right away.
          </Text>
        </View>
        <Switch
          value={nextLaunch}
          onValueChange={(v) => void setNextLaunch(v)}
          trackColor={{ true: Colors.primary, false: Colors.border }}
          thumbColor={Colors.white}
          accessibilityLabel={NEXT_LAUNCH_LABEL}
        />
      </View>
      {/* Only matters when updates aren't left for the next launch */}
      {!nextLaunch && (
        <View style={styles.row}>
          <Text style={[styles.label, styles.texts]}>{AUTO_RELOAD_LABEL}</Text>
          <Switch
            value={on}
            onValueChange={(v) => void setOn(v)}
            trackColor={{ true: Colors.primary, false: Colors.border }}
            thumbColor={Colors.white}
            accessibilityLabel={AUTO_RELOAD_LABEL}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 15, color: Colors.text },
  hint: { fontSize: 12, color: Colors.textSecondary },
});
