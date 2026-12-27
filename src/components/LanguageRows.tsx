import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** The last row of a list of languages in Settings: adds one */
export function AddLanguageRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={languageRowStyles.row} accessibilityRole="button" onPress={onPress}>
      <Ionicons name="add" size={22} color={Colors.primaryLight} />
      <Text style={[languageRowStyles.name, { color: Colors.primaryLight }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** The language lists in Settings > Learning (NativeLanguages, LearnFromSettings) */
export const languageRowStyles = StyleSheet.create({
  box: { gap: 8 },
  title: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  hint: { fontSize: 13, color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  flag: { fontSize: 22 },
  name: { flex: 1, fontSize: 15, color: Colors.text },
});
