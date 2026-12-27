import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { Text } from './Text';

interface Props {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  /** A second, smaller line */
  detail?: string;
  onPress: () => void;
  disabled?: boolean;
}

/** A row of a Popover whose text wraps in full: Add's choices and "Opened lately" (LYR-494) */
export default function PopoverRow({ icon, title, detail, onPress, disabled }: Props) {
  return (
    <TouchableOpacity style={[styles.row, disabled && styles.off]} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}>
      <Ionicons name={icon} size={20} color={Colors.primaryLight} />
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 4 },
  off: { opacity: 0.45 },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, color: Colors.text },
  detail: { fontSize: 12, color: Colors.textSecondary },
});
