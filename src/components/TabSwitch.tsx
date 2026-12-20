import { quizBadgeText } from '../utils/quizBadge';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors, Opacity } from '../constants/theme';

export interface TabSwitchOption<K extends string> {
  key: K;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  badge?: number;
  /** With badge: shown as badge/badgeTotal */
  badgeTotal?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** The pill tab switch used by Learn's Song | Quiz | Write, and Words' Saved | Top | Unsaved, so every tab row looks the same */
export function TabSwitch<K extends string>({ options, selected, onSelect, fill = false, short = false }: {
  options: TabSwitchOption<K>[];
  selected: K;
  onSelect: (key: K) => void;
  /** Stretch the tabs across the full width */
  fill?: boolean;
  /** Only the open tab shows its name, the others are icons (with their badge), for rows shared with buttons */
  short?: boolean;
}) {
  return (
    <View style={[styles.switch, fill && styles.fill]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === selected && !o.disabled;
        const iconOnly = short && o.key !== selected && !!o.icon;
        return (
          <TouchableOpacity
            key={o.key}
            style={[styles.option, fill && styles.optionFill, iconOnly && styles.optionShort, on && styles.optionOn, o.disabled && styles.optionOff]}
            onPress={() => onSelect(o.key)}
            disabled={o.disabled}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled: !!o.disabled }}
            accessibilityLabel={o.accessibilityLabel ?? o.label}
          >
            {o.icon ? <Ionicons name={o.icon} size={14} color={on ? Colors.white : Colors.textSecondary} /> : null}
            {iconOnly ? null : <Text style={[styles.text, on && styles.textOn]}>{o.label}</Text>}
            {o.badge && o.badge > 0 ? (
              <View style={[styles.badge, on && styles.badgeOn]}>
                <Text style={[styles.badgeText, on && styles.textOn]}>{quizBadgeText(o.badge, o.badgeTotal)}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: {
    flexDirection: 'row',
    height: 30,
    padding: 2,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  fill: { alignSelf: 'stretch' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    borderRadius: 13,
  },
  optionShort: { paddingHorizontal: 8 },
  optionFill: { flex: 1, justifyContent: 'center' },
  optionOn: { backgroundColor: Colors.primary },
  optionOff: { opacity: Opacity.disabled },
  text: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  textOn: { color: Colors.white },
  badge: { minWidth: 18, paddingHorizontal: 4, borderRadius: 8, backgroundColor: 'rgba(162,155,254,0.18)', alignItems: 'center' },
  badgeOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  badgeText: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
});
