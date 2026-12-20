import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Colors, getMasteryLevelColor, Radius } from '../constants/theme';
import { MasteryLevel } from '../types';
import { Text } from './Text';
import { masteryBadgeLabel } from '../utils/masteryBadge';

interface MasteryLevelBadgeProps {
  level?: MasteryLevel;
  /** The saved word's score out of 100 (skills.ts), shown instead of the level's name */
  score?: number;
  /** An unsaved word, whose picker saves it at the level picked */
  isNew?: boolean;
  /** Whether the level picker it opens is showing */
  open?: boolean;
  /** Without one the pill only shows the level, with no picker to open */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** A saved word's level in its color, tapped to show or hide a level picker in the card */
export default function MasteryLevelBadge({ level = 'Seen', score, isNew = false, open, onPress, style }: MasteryLevelBadgeProps) {
  const label = masteryBadgeLabel(isNew, score, level);
  const backgroundColor = isNew ? Colors.success : getMasteryLevelColor(level);
  if (!onPress) {
    return (
      <View style={[styles.badge, { backgroundColor }, style]} accessibilityLabel={isNew ? 'New word' : score !== undefined ? `Score ${score}%` : `Level: ${level}`}>
        <Text style={[styles.text, isNew && styles.newText]}>{label}</Text>
      </View>
    );
  }
  return (
    <TouchableOpacity
      style={[styles.badge, { backgroundColor: isNew ? Colors.success : getMasteryLevelColor(level) }, style]}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={isNew ? 'New word: save at a level' : score !== undefined ? `Score ${score}%` : `Level: ${level}`}
      accessibilityState={{ expanded: !!open }}
    >
      <Text style={[styles.text, isNew && styles.newText]}>{label}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={10} color={isNew ? Colors.white : Colors.background} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: Radius.badge,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: {
    color: Colors.background,
    fontSize: 10,
    fontWeight: '700',
  },
  newText: {
    color: Colors.white,
  },
});
