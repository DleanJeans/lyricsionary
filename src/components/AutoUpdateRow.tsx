import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { Text } from './Text';

/** Settings' App: update and reload by itself when the app is opened again (never in a review or while typing); per device, not synced */
export default function AutoUpdateRow() {
  const on = useStore((s) => s.autoUpdateOnResume);
  const setOn = useStore((s) => s.setAutoUpdateOnResume);
  return (
    <View style={styles.row}>
      <Text style={styles.label}>Auto update and reload when coming back to the app</Text>
      <Switch
        value={on}
        onValueChange={(v) => void setOn(v)}
        trackColor={{ true: Colors.primary, false: Colors.border }}
        thumbColor={Colors.white}
        accessibilityLabel="Auto update and reload when coming back to the app"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  label: { flex: 1, fontSize: 15, color: Colors.text },
});
