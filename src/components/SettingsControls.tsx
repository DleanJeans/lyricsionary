import React, { type ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors, ui } from '../constants/theme';

/** The parts the Lyrics and Book Display Settings panels share (LYR-258) */

export const chipIconColor = (on: boolean) => (on ? Colors.white : Colors.textSecondary);

export function SettingsHeader({ title, closeLabel, onClose }: { title: string; closeLabel: string; onClose: () => void }) {
  return (
    <View style={settingsStyles.header}>
      <Text style={settingsStyles.title}>{title}</Text>
      <TouchableOpacity onPress={onClose} style={settingsStyles.close} accessibilityRole="button" accessibilityLabel={closeLabel}>
        <Ionicons name="close" size={24} color={Colors.text} />
      </TouchableOpacity>
    </View>
  );
}

export function Chip({ label, icon, on, onPress }: { label: string; icon?: ReactNode; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[settingsStyles.chip, on && settingsStyles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      {icon}
      <Text style={[settingsStyles.chipText, on && settingsStyles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Tile({ label, icon, on, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[settingsStyles.tile, on && settingsStyles.tileOn]} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <Ionicons name={icon} size={22} color={on ? Colors.primaryLight : Colors.textSecondary} />
      <Text style={settingsStyles.tileLabel}>{label}</Text>
      <Text style={settingsStyles.tileState}>{on ? 'On' : 'Off'}</Text>
    </TouchableOpacity>
  );
}

export const settingsStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { flexShrink: 1, fontSize: 20, fontWeight: '700', color: Colors.text },
  close: { padding: 4 },
  body: { paddingHorizontal: 20, paddingBottom: 20 },
  section: { ...ui.sectionLabel, marginTop: 18, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // The app's filter chip (LYR-183)
  chip: ui.chip,
  chipOn: ui.chipOn,
  chipText: ui.chipText,
  chipTextOn: ui.chipTextOn,
  slashes: { fontSize: 15, fontWeight: '600' },
  flag: { fontSize: 16 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 20 },
  // The app's tile (LYR-183)
  tile: { ...ui.tile, flex: 1, gap: 6, paddingVertical: 14, paddingHorizontal: 8 },
  tileOn: ui.tileOn,
  tileLabel: { fontSize: 14, fontWeight: '600', color: Colors.text, marginTop: 4 },
  tileState: { fontSize: 12, color: Colors.textSecondary },
  // The app's outlined button (LYR-183)
  editButton: { ...ui.outlineButton, marginTop: 14 },
  editButtonText: ui.outlineText,
});
