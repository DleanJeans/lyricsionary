import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import { joinAnd, nextQuizNote } from '../utils/nextQuizNote';
import { SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { Text } from './Text';

function SkillName({ skill }: { skill: Skill }) {
  return (
    <Text style={styles.skill}>
      <Ionicons name={SKILL_ICONS[skill] as React.ComponentProps<typeof Ionicons>['name']} size={12} color={Colors.textSecondary} />
      {` ${SKILL_NAMES[skill]}`}
    </Text>
  );
}

/**
 * Under a Review result's word (LYR-209): "Next quiz in 1 hour · Meaning", and "You had a Listening quiz on
 * this word earlier today, at 10:02 AM" when another skill was asked about it today. Nothing when neither applies.
 */
export default function NextQuizNote({ entry, skill, now = Date.now() }: { entry: WordEntry; skill?: Skill; now?: number }) {
  const { next, earlier } = nextQuizNote(entry, skill, now);
  if (!next && !earlier) return null;
  return (
    <View style={styles.box}>
      {next ? (
        <View style={styles.row}>
          <Ionicons name="time-outline" size={13} color={Colors.textMuted} style={styles.icon} />
          <Text style={styles.text}>
            {next.label}
            {next.skill ? (
              <>
                {' · '}
                <SkillName skill={next.skill} />
              </>
            ) : null}
          </Text>
        </View>
      ) : null}
      {earlier ? (
        <View style={styles.row}>
          <Ionicons name="information-circle-outline" size={13} color={Colors.textSecondary} style={styles.icon} />
          <Text style={[styles.text, styles.note]}>
            {earlier.skills.length > 1 ? 'You had ' : 'You had a '}
            {earlier.skills.map((s, i) => (
              <React.Fragment key={s}>
                {i === 0 ? '' : i === earlier.skills.length - 1 ? ' and ' : ', '}
                <SkillName skill={s} />
              </React.Fragment>
            ))}
            {earlier.skills.length > 1 ? ' quizzes' : ' quiz'}
            {` on this word earlier today, at ${joinAnd(earlier.times)}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.08)', marginTop: 4, paddingTop: 8, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  icon: { marginTop: 1 },
  text: { flex: 1, fontSize: 12, lineHeight: 16, color: Colors.textMuted },
  note: { color: Colors.textSecondary },
  skill: { fontSize: 12, lineHeight: 16, color: Colors.textSecondary },
});
