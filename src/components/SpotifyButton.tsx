import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { Text } from './Text';

const ON_GREEN = '#06140b';

interface SpotifyButtonProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor?: string;
  label: string;
  /** Read out in place of the label, when that says too little */
  accessibilityLabel?: string;
  onPress: () => void;
  /** Outlined, for the action beside the main one; green too while `selected` */
  outline?: boolean;
  selected?: boolean;
  disabled?: boolean;
}

/** A green Spotify action in a popover; buttons in a row share its width */
export default function SpotifyButton({ icon, iconColor, label, accessibilityLabel = label, onPress, outline, selected, disabled }: SpotifyButtonProps) {
  const color = outline && !selected ? Colors.text : ON_GREEN;
  return (
    <TouchableOpacity
      style={[styles.button, outline && !selected ? styles.outline : styles.green, disabled && ui.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
    >
      <Ionicons name={icon} size={16} color={iconColor ?? color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  green: { backgroundColor: Colors.spotify, borderColor: Colors.spotify },
  outline: { borderColor: Colors.border },
  label: { fontSize: 14, fontWeight: '800' },
});
