import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { saveBackupFile } from '../services/backupFile';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { MASTERY_LEVELS, type MasteryLevel } from '../types';
import { ANKI_DEFAULT_LEVELS, ankiExportCounts, ankiFileName, ankiLanguages, buildAnkiExport } from '../utils/ankiExport';
import { Text } from './Text';

type Status = { text: string; error?: boolean } | null;

// react-native-web paints the on thumb green unless told otherwise
const webThumb = { activeThumbColor: Colors.white } as object;

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** Settings' Export to Anki (LYR-139): saved words as a file Anki imports, one deck per language */
export default function AnkiExport() {
  // Kept while another screen shows: Settings stays mounted once opened
  const words = useStoreWhileShown((s) => s.words);
  const languages = useMemo(() => ankiLanguages(words), [words]);
  // Languages left out, so a language saved later is picked too
  const [offLanguages, setOffLanguages] = useState<string[]>([]);
  const [levels, setLevels] = useState<MasteryLevel[]>(ANKI_DEFAULT_LEVELS);
  const [reverse, setReverse] = useState(false);
  const [lyricLine, setLyricLine] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const options = {
    languages: languages.map((l) => l.key).filter((k) => !offLanguages.includes(k)),
    levels,
    reverse,
    lyricLine,
  };
  // Only the counts while it shows; the file is built when Export is pressed
  const result = useMemo(() => ankiExportCounts(words, options), [words, offLanguages, levels, reverse, languages]);

  if (languages.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.label}>Export to Anki</Text>
        <Text style={styles.description}>Save some words first, then export them here as Anki flashcards.</Text>
      </View>
    );
  }

  const exportFile = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const fileName = ankiFileName();
      const { text } = buildAnkiExport(words, options);
      if (await saveBackupFile(text, fileName, 'text/plain')) setStatus({ text: `Saved ${fileName}` });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), error: true });
    } finally {
      setBusy(false);
    }
  };

  const buttonText = result.words === 0
    ? 'Pick a language and level'
    : `Export ${result.words} word${result.words === 1 ? '' : 's'}${result.cards !== result.words ? ` (${result.cards} cards)` : ''}`;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Export to Anki</Text>
      <Text style={styles.description}>Make Anki flashcards from your saved words. Open the file in Anki with File › Import.</Text>

      <Text style={styles.subLabel}>Languages</Text>
      <View style={styles.chips}>
        {languages.map((l) => {
          const on = !offLanguages.includes(l.key);
          return (
            <TouchableOpacity
              key={l.key}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => setOffLanguages((off) => toggle(off, l.key))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{l.name}</Text>
              <Text style={styles.chipCount}>{l.count}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.subLabel}>Levels</Text>
      <View style={styles.chips}>
        {MASTERY_LEVELS.map((level) => {
          const on = levels.includes(level);
          return (
            <TouchableOpacity
              key={level}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => setLevels((list) => toggle(list, level))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[styles.dot, { backgroundColor: getMasteryLevelColor(level) }]} />
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{level}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Also card: meaning → word</Text>
        <Switch
          value={reverse}
          onValueChange={setReverse}
          trackColor={{ true: Colors.primary, false: Colors.border }}
          thumbColor={Colors.white}
          {...webThumb}
          accessibilityLabel="Also card: meaning to word"
        />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Lyric line on the back</Text>
        <Switch
          value={lyricLine}
          onValueChange={setLyricLine}
          trackColor={{ true: Colors.primary, false: Colors.border }}
          thumbColor={Colors.white}
          {...webThumb}
          accessibilityLabel="Lyric line on the back"
        />
      </View>

      <TouchableOpacity
        style={[styles.button, result.words === 0 && styles.buttonOff]}
        onPress={exportFile}
        disabled={busy || result.words === 0}
      >
        {busy ? <ActivityIndicator size="small" color={Colors.white} /> : <Ionicons name="download-outline" size={16} color={Colors.white} />}
        <Text style={styles.buttonText}>{buttonText}</Text>
      </TouchableOpacity>
      {status && <Text style={[styles.status, status.error && styles.statusError]}>{status.text}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  label: { fontSize: 11, color: Colors.textMuted, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  description: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  subLabel: { fontSize: 13, color: Colors.textSecondary, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  chipOn: { borderColor: Colors.primary, backgroundColor: 'rgba(108,92,231,0.25)' },
  chipText: { fontSize: 13, color: Colors.textSecondary },
  chipTextOn: { color: Colors.text },
  chipCount: { fontSize: 12, color: Colors.textMuted },
  dot: { width: 8, height: 8, borderRadius: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchText: { flex: 1, fontSize: 14, color: Colors.text },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  buttonOff: { opacity: 0.5 },
  buttonText: { fontSize: 14, fontWeight: '700', color: Colors.white },
  status: { fontSize: 12, color: Colors.success },
  statusError: { color: Colors.danger },
});
