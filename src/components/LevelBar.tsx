import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { MASTERY_LEVELS, MasteryLevel } from '../types';
import { LEVEL_RANGES } from '../utils/skills';
import { Text } from './Text';

interface LevelBarProps {
  levelCounts: Partial<Record<MasteryLevel, number>>;
  selectedLevel: MasteryLevel | null;
  onLevelChange: (level: MasteryLevel | null) => void;
}

/**
 * How the saved words split across the levels, as one bar with a column per level (the count over
 * its score range, in the level's color). Tapping a level's
 * column or its part of the bar shows only its words; tapping it again shows them all.
 */
export default function LevelBar({ levelCounts, selectedLevel, onLevelChange }: LevelBarProps) {
  const levels = MASTERY_LEVELS.filter((level) => (levelCounts[level] ?? 0) > 0 || level === selectedLevel);
  if (levels.length === 0) return null;
  const toggle = (level: MasteryLevel) => onLevelChange(selectedLevel === level ? null : level);
  const faded = (level: MasteryLevel) => selectedLevel !== null && selectedLevel !== level;
  return (
    <View style={styles.container}>
      <View style={styles.track}>
        {levels.map((level) => (
          <Pressable
            key={level}
            onPress={() => toggle(level)}
            // Each level's part stays tappable even when it's a sliver
            hitSlop={{ top: 10, bottom: 6 }}
            style={[
              styles.segment,
              { flex: Math.max(levelCounts[level] ?? 0, 1), backgroundColor: getMasteryLevelColor(level) },
              faded(level) && styles.faded,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${LEVEL_RANGES[level]} words filter`}
            accessibilityState={{ selected: selectedLevel === level }}
          />
        ))}
      </View>
      <View style={styles.labels}>
        {levels.map((level) => {
          const selected = selectedLevel === level;
          return (
            <Pressable
              key={level}
              onPress={() => toggle(level)}
              hitSlop={6}
              style={[styles.label, selected && styles.labelSelected]}
              accessibilityRole="button"
              accessibilityLabel={`${LEVEL_RANGES[level]}, ${levelCounts[level] ?? 0} words`}
              accessibilityState={{ selected }}
            >
              <Text style={[styles.count, { color: getMasteryLevelColor(level) }, faded(level) && styles.faded]}>
                {levelCounts[level] ?? 0}
              </Text>
              <Text style={[styles.name, faded(level) && styles.nameFaded]}>{LEVEL_RANGES[level]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 4,
    marginBottom: 10,
  },
  track: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
  },
  segment: {
    height: '100%',
  },
  faded: {
    opacity: 0.3,
  },
  labels: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  label: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    borderRadius: 10,
  },
  labelSelected: {
    backgroundColor: 'rgba(108,92,231,0.3)',
  },
  name: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  nameFaded: {
    color: Colors.textMuted,
  },
  count: {
    fontSize: 16,
    fontWeight: '700',
  },
});
