import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import React, { useEffect, useReducer } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { useStore } from '../store/useStore';
import { clearLoadLog, loadLog, loadReport, loadSeconds, loadTimerOn, loadWhen, onLoadTimerChange, setLoadTimerOn } from '../utils/loadTimer';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

// The list shows the latest ones; Copy takes all of them
const SHOWN = 10;

/** Settings > Dev: the loading timer's switch, the times it measured, and Copy and Clear for them */
export default function LoadTimerPanel() {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onLoadTimerChange(refresh), []);
  const on = loadTimerOn();
  const log = loadLog();
  const copy = async () => {
    const { words, songs } = useStore.getState();
    const update = ((Constants.manifest2?.metadata as any)?.updateGroup ?? 'dev').slice(0, 8);
    await Clipboard.setStringAsync(loadReport(`Loading times · ${Platform.OS} · update ${update} · ${words.length} words · ${songs.length} songs`));
  };
  return (
    <View style={styles.box}>
      <SwitchRow
        icon="stopwatch-outline"
        label="Loading timer"
        hint="Time each loading spinner, show how long it took and keep a list"
        value={on}
        onValueChange={setLoadTimerOn}
      />
      {on && log.length === 0 && <Text style={styles.when}>Nothing timed yet.</Text>}
      {on && log.length > 0 && (
        <>
          <View>
            {log.slice(0, SHOWN).map((e, i) => (
              <View key={`${e.at}-${i}`} style={styles.entry}>
                <View style={styles.texts}>
                  <Text style={styles.label}>{e.label}</Text>
                  <Text style={styles.when}>{loadWhen(e.at)}</Text>
                </View>
                <Text style={styles.time}>{loadSeconds(e.ms)}</Text>
              </View>
            ))}
          </View>
          {log.length > SHOWN && <Text style={styles.when}>{`The latest ${SHOWN} of ${log.length}; Copy takes all of them.`}</Text>}
          <View style={styles.buttons}>
            <TouchableOpacity style={styles.button} onPress={() => void copy()} accessibilityRole="button" accessibilityLabel="Copy the loading times">
              <Ionicons name="copy-outline" size={16} color={Colors.primaryLight} />
              <Text style={styles.buttonText}>Copy ({log.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.button} onPress={clearLoadLog} accessibilityRole="button" accessibilityLabel="Clear the loading times">
              <Ionicons name="trash-outline" size={16} color={Colors.primaryLight} />
              <Text style={styles.buttonText}>Clear</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 14, color: Colors.text },
  when: { fontSize: 12, color: Colors.textSecondary },
  time: { fontSize: 15, fontWeight: '700', color: Colors.primaryLight },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  button: ui.outlineButtonCompact,
  buttonText: { ...ui.outlineCompactText, fontSize: 13 },
});
