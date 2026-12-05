import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import React, { useEffect, useReducer } from 'react';
import { Platform, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { clearPerf, onPerfChange, perfCount, perfOn, perfReport, setPerfOn } from '../utils/perfLog';
import { Text } from './Text';

/** Sidebar row for Quiz timing: turn the recorder on, then copy what it caught to send it */
export default function PerfLogPanel() {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onPerfChange(refresh), []);
  const on = perfOn();
  const copy = async () => {
    const { words, songs } = useStore.getState();
    const update = ((Constants.manifest2?.metadata as any)?.updateGroup ?? 'dev').slice(0, 8);
    const header = `Quiz timing · ${Platform.OS} · update ${update} · ${words.length} words · ${songs.length} songs · ${new Date().toISOString()}\n(ms since start · * mark · ! JS frozen · render = start of a render until it and its insides were on screen)`;
    await Clipboard.setStringAsync(perfReport(header));
    refresh();
  };
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Ionicons name="timer-outline" size={18} color={Colors.textSecondary} />
        <Text style={styles.text}>Quiz timing: record what slows the app down, to send to Claude</Text>
        <Switch
          value={on}
          onValueChange={(v) => setPerfOn(v)}
          trackColor={{ true: Colors.primary, false: Colors.border }}
          thumbColor={Colors.white}
          accessibilityLabel="Quiz timing"
        />
      </View>
      {on && (
        <View style={styles.row}>
          <TouchableOpacity style={styles.button} onPress={() => void copy()} accessibilityRole="button" accessibilityLabel="Copy the timing">
            <Ionicons name="copy-outline" size={16} color={Colors.primary} />
            <Text style={[styles.buttonText, { fontSize: 13 }]}>Copy ({perfCount()})</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.button}
            onPress={() => {
              clearPerf();
              refresh();
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear the timing"
          >
            <Ionicons name="trash-outline" size={16} color={Colors.primary} />
            <Text style={[styles.buttonText, { fontSize: 13 }]}>Clear</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, marginVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, color: Colors.textSecondary, fontSize: 13 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: Colors.primary },
  buttonText: { color: Colors.primary, fontWeight: '600' },
});
