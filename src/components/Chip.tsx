import type { ReactNode } from 'react';
import { TouchableOpacity, type TextStyle } from 'react-native';
import { ui } from '../constants/theme';
import { Text } from './Text';

/** The app's filter chip (LYR-183): one choice in a row of them, filled when on */
export default function Chip({ label, icon, on, onPress, accessibilityLabel, labelStyle }: { label: string; icon?: ReactNode; on: boolean; onPress: () => void; accessibilityLabel?: string; labelStyle?: TextStyle }) {
  return (
    <TouchableOpacity
      style={[ui.chip, on && ui.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: on }}
    >
      {icon}
      <Text style={[ui.chipText, on && ui.chipTextOn, labelStyle]}>{label}</Text>
    </TouchableOpacity>
  );
}
