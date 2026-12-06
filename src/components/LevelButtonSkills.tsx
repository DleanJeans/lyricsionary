import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { setLevelButtonSkills, useLevelButtonSkills } from '../utils/levelButtonSkills';
import { SKILLS, SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { Text } from './Text';

/** Sidebar: which skills a word card's 0/25/50/100% buttons set (at least one) */
export default function LevelButtonSkills() {
  const chosen = useLevelButtonSkills();
  const toggle = (skill: Skill) => {
    const next = chosen.includes(skill) ? chosen.filter((s) => s !== skill) : [...chosen, skill];
    if (next.length) setLevelButtonSkills(next);
  };
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Word card % buttons set</Text>
      <View style={styles.row}>
        {SKILLS.map((skill) => {
          const on = chosen.includes(skill);
          return (
            <TouchableOpacity
              key={skill}
              style={styles.item}
              onPress={() => toggle(skill)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={SKILL_NAMES[skill]}
            >
              <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? Colors.primary : Colors.textSecondary} />
              <Ionicons name={SKILL_ICONS[skill] as keyof typeof Ionicons.glyphMap} size={16} color={Colors.textSecondary} />
              <Text style={styles.label}>{SKILL_NAMES[skill]}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  title: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  label: { fontSize: 14, color: Colors.text },
});
