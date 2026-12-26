import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Colors } from '../constants/theme';
import { withTooltip } from './SpotifyConnect';

/** An action in the Word Editor's header */
export default function HeaderIcon({ icon, label, onPress, color = Colors.textSecondary, shortcutKey }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color?: string; shortcutKey?: string }) {
  // On web the name shows on hover through a native title on a layout-neutral div (a title on the touchable is dropped)
  return withTooltip(
    true,
    label,
    <TouchableOpacity {...(shortcutKey && shortcut(shortcutKey))} onPress={onPress} style={{ padding: 6 }} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={20} color={color} />
    </TouchableOpacity>,
  );
}
