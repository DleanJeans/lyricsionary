import { Ionicons } from '@expo/vector-icons';
import React, { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius, Tint } from '../constants/theme';
import { startLevelReview } from '../navigation/levelReview';
import type { TextSource } from '../types';
import { cefrColor, cefrFill, quizzesLabel, type CefrProgress } from '../utils/cefr';
import { CLOSE_ANSWERS, levelSkillName, nextLevelKind, reachEndText, shownStep, wordsLeftLabel, type LevelTarget, type NextLevel, type ShownStep } from '../utils/levelReview';
import { nameOfLanguage } from '../utils/reviewGoal';
import BusyTouchable from './BusyTouchable';
import { CefrMiniBar } from './CefrLevel';
import FoldAway from './FoldAway';
import { Text } from './Text';

/**
 * At the end of a language's level bar (LYR-680): its next step, filled and starting a review that goes on until it's
 * reached (LYR-591) where the due words can reach it, outlined and not to be pressed where they can't. Both are in the
 * next level's color.
 */
export function NextLevelAction({ progress, next, source, onStart }: { progress: CefrProgress; next: NextLevel | undefined; source?: TextSource; onStart?: () => void }) {
  const goal = progress.step.goalLabel;
  if (!goal) return null;
  const rank = progress.next ?? progress.level;
  const color = cefrColor(rank);
  if (!next || nextLevelKind(next) !== 'reach') {
    return (
      <View style={[styles.goal, { borderColor: color }]} accessible accessibilityLabel={`Next step ${goal}`}>
        <Text style={[styles.goalText, { color }]}>{goal}</Text>
      </View>
    );
  }
  const press = async () => {
    if (await startLevelReview(next, source)) onStart?.();
  };
  return (
    <BusyTouchable
      style={[styles.goal, { borderColor: color, backgroundColor: cefrFill(rank) }]}
      spinnerColor={Colors.white}
      onPress={press}
      hitSlop={9}
      accessibilityRole="button"
      accessibilityLabel={`Reach ${goal} in ${nameOfLanguage(next.language)}, ${levelSkillName(next.skill)}: a review until you level up`}
    >
      <Ionicons name="trending-up" size={15} color={Colors.white} />
      <Text style={[styles.goalText, styles.goalTextFilled]}>{goal}</Text>
    </BusyTouchable>
  );
}

/**
 * Over Review setup's skill selector: the nearest step of the languages there. It takes no room until there's one to
 * show, then opens its place, and closes it when there's none (LYR-651). `gap` is the space under it, which folds too.
 */
export function NextLevelStrip({ next, working, wanted, source, gap }: { next: NextLevel | undefined; /** The steps are being worked out */ working: boolean; wanted: boolean; source?: TextSource; gap: number }) {
  const last = useRef<ShownStep>({ open: false });
  const shown = (last.current = shownStep(last.current, next, working, wanted));
  return (
    <FoldAway collapsed={!shown.open}>
      {/* A card held while the steps are worked out again is not to be pressed */}
      {shown.next && (
        <View style={{ paddingBottom: gap }} pointerEvents={working ? 'none' : 'auto'}>
          <Strip next={shown.next} source={source} />
        </View>
      )}
    </FoldAway>
  );
}

function Strip({ next, source }: { next: NextLevel; source?: TextSource }) {
  const press = () => void startLevelReview(next, source);
  return (
    <View style={styles.strip}>
      <Text style={styles.flag}>{getFlagForLanguage(next.language)}</Text>
      <View style={styles.texts}>
        <Text style={styles.stripTitle}>{wordsLeftLabel(next)}</Text>
        <Text style={styles.small}>{`${nameOfLanguage(next.language)} ${levelSkillName(next.skill)}, \u2248${quizzesLabel(next.answers)}`}</Text>
      </View>
      <BusyTouchable
        style={[styles.button, next.answers <= CLOSE_ANSWERS && styles.solid]}
        spinnerColor={next.answers <= CLOSE_ANSWERS ? Colors.white : Colors.primaryLight}
        onPress={press}
        hitSlop={7}
        accessibilityRole="button"
        accessibilityLabel={`Reach ${next.goal} in ${nameOfLanguage(next.language)}, ${levelSkillName(next.skill)}: a review until you level up`}
      >
        <Ionicons name="trending-up" size={18} color={next.answers <= CLOSE_ANSWERS ? Colors.white : Colors.primaryLight} />
        <Text style={[styles.title, { color: next.answers <= CLOSE_ANSWERS ? Colors.white : Colors.primaryLight }]}>{`Reach ${next.goal}`}</Text>
      </BusyTouchable>
    </View>
  );
}

/** On Review done, when the due words ran out before the step: how much closer they got, and when more are ready */
export function ReachEnd({ target, progress, left, asked, next }: { target: LevelTarget; progress: CefrProgress; left: { wordsLeft: number; known: number }; asked: number; next: NextLevel | null }) {
  const { title, detail } = reachEndText(target, left, asked, next, Date.now());
  return (
    <View style={styles.end} accessible accessibilityLabel={`${title}. ${detail}`}>
      <View style={styles.endTop}>
        <Ionicons name="trending-up" size={20} color={Colors.primaryLight} />
        <Text style={styles.endTitle}>{title}</Text>
      </View>
      <CefrMiniBar progress={progress} height={6} />
      <Text style={styles.endText}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  solid: { backgroundColor: Colors.primary },
  title: { fontSize: 13, lineHeight: 16, fontWeight: '700' },
  goal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minWidth: 68, minHeight: 26, paddingHorizontal: 6, borderRadius: 10, borderWidth: 1 },
  goalText: { fontSize: 13, lineHeight: 16, fontWeight: '700' },
  goalTextFilled: { color: Colors.white, textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  small: { fontSize: 12, color: Colors.textSecondary },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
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
  end: { alignSelf: 'stretch', gap: 8, padding: 12, borderRadius: Radius.group, backgroundColor: Colors.surfaceLight },
  endTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  endTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: Colors.text },
  endText: { fontSize: 13, color: Colors.textSecondary },
});
