import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius, Tint } from '../constants/theme';
import { startLevelReview } from '../navigation/levelReview';
import type { TextSource } from '../types';
import { CLOSE_ANSWERS, levelSkillName, restLabel, VERY_CLOSE_ANSWERS, wordsLeftLabel, type LevelReview, type NextLevel } from '../utils/levelReview';
import { nameOfLanguage } from '../utils/reviewGoal';
import BusyTouchable from './BusyTouchable';
import { Text } from './Text';

/** Starts a review that goes on until the next tenth of a level is reached (LYR-591): solid when it's a few answers away */
function ReachButton({ review, detail, source, onStart }: { review: LevelReview; /** Says what it does under its title */ detail?: boolean; source?: TextSource; onStart?: () => void }) {
  const solid = review.answers <= VERY_CLOSE_ANSWERS;
  const color = solid ? Colors.white : Colors.primaryLight;
  const press = async () => {
    if (await startLevelReview(review, source)) onStart?.();
  };
  return (
    <BusyTouchable
      style={[styles.button, solid && styles.solid, detail && styles.inRow]}
      spinnerColor={color}
      onPress={press}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`Reach ${review.goal} in ${nameOfLanguage(review.language)}, ${levelSkillName(review.skill)}: a review until you level up`}
    >
      <Ionicons name="trending-up" size={18} color={color} />
      <View style={styles.label}>
        <Text style={[styles.title, { color }]}>{`Reach ${review.goal}`}</Text>
        {detail && <Text style={[styles.detail, { color }]}>Review until you level up</Text>}
      </View>
    </BusyTouchable>
  );
}

/** In a language's row of the vocabulary level: the button, or when its words are ready; nothing when neither is known */
export function NextLevelAction({ next, onStart }: { next: NextLevel | undefined; onStart?: () => void }) {
  if (next?.review) return <ReachButton review={next.review} detail onStart={onStart} />;
  if (!next?.rest) return null;
  return (
    <View style={styles.rest}>
      <Ionicons name="time-outline" size={14} color={Colors.textSecondary} />
      <Text style={styles.small}>{restLabel(next.rest, Date.now())}</Text>
    </View>
  );
}

/** Over Review setup's start buttons: the nearest step of the languages there, the others close by named */
export function NextLevelStrip({ reviews, source }: { reviews: LevelReview[]; source?: TextSource }) {
  const [review, ...rest] = reviews;
  if (!review) return null;
  const others = rest.filter((r) => r.answers <= CLOSE_ANSWERS);
  return (
    <View style={styles.strip}>
      <Text style={styles.flag}>{getFlagForLanguage(review.language)}</Text>
      <View style={styles.texts}>
        <Text style={styles.stripTitle}>{wordsLeftLabel(review)}</Text>
        <Text style={styles.small}>
          {`${nameOfLanguage(review.language)} ${levelSkillName(review.skill)}. Review until you level up${others.length ? `. Also close: ${others.map((r) => nameOfLanguage(r.language)).join(', ')}` : ''}`}
        </Text>
      </View>
      <ReachButton review={review} source={source} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 1,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  // Beside the row's numbers where the sidebar is wide enough, else on a line of its own under them, as in the phone's drawer
  inRow: { flexGrow: 1, maxWidth: 200 },
  solid: { backgroundColor: Colors.primary },
  label: { flexShrink: 1 },
  title: { fontSize: 13, lineHeight: 16, fontWeight: '700' },
  detail: { fontSize: 11, lineHeight: 13 },
  rest: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  small: { fontSize: 12, color: Colors.textSecondary },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: Radius.group,
    borderWidth: 1,
    borderColor: 'rgba(162, 155, 254, 0.45)',
    backgroundColor: Tint.selected,
  },
  flag: { fontSize: 22 },
  texts: { flex: 1, minWidth: 0 },
  stripTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
});
