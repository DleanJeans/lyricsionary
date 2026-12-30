import { Ionicons } from '@expo/vector-icons';
import React, { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius, Tint } from '../constants/theme';
import { startLevelReview } from '../navigation/levelReview';
import type { TextSource } from '../types';
import type { CefrProgress } from '../utils/cefr';
import { CLOSE_ANSWERS, closerLabel, levelSkillName, nextLevelKind, readyLabel, reachEndText, shownStep, wordsLeftLabel, type LevelTarget, type NextLevel, type ShownStep } from '../utils/levelReview';
import { nameOfLanguage } from '../utils/reviewGoal';
import BusyTouchable from './BusyTouchable';
import { CefrMiniBar } from './CefrLevel';
import FoldAway from './FoldAway';
import { Text } from './Text';

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/**
 * Starts a review that goes on until the next tenth of a level is reached (LYR-591), filled when that's close. With too
 * few due words for it, it gets closer with those there are; with none, it's dimmed and says when the next are ready.
 */
function ReachButton({ next, named, source, onStart }: { next: NextLevel; /** Names the step, where nothing beside it does */ named?: boolean; source?: TextSource; onStart?: () => void }) {
  const kind = nextLevelKind(next);
  const where = `${nameOfLanguage(next.language)}, ${levelSkillName(next.skill)}`;
  if (kind === 'rest') {
    const ready = next.readyAt ? readyLabel(next.readyAt, Date.now()) : null;
    return (
      <View style={[styles.button, named && styles.named, styles.dim]} accessible accessibilityLabel={`${next.goal} in ${where}: ${ready ? `words ready ${ready}` : 'no words due'}`}>
        {ready && <Ionicons name="time-outline" size={15} color={Colors.textSecondary} />}
        <Text style={styles.dimTitle}>{ready ? capital(ready) : 'None due'}</Text>
      </View>
    );
  }
  const solid = kind === 'reach' && next.answers <= CLOSE_ANSWERS;
  const color = solid ? Colors.white : Colors.primaryLight;
  const press = async () => {
    if (await startLevelReview(next, source)) onStart?.();
  };
  return (
    <BusyTouchable
      style={[styles.button, named && styles.named, solid && styles.solid]}
      spinnerColor={color}
      onPress={press}
      hitSlop={7}
      accessibilityRole="button"
      accessibilityLabel={
        kind === 'reach'
          ? `Reach ${next.goal} in ${where}: a review until you level up`
          : `Get closer to ${next.goal} in ${where}: a review of ${next.wordIds.length} due ${next.wordIds.length === 1 ? 'word' : 'words'}`
      }
    >
      <Ionicons name="trending-up" size={named ? 18 : 15} color={color} />
      <Text style={[styles.title, { color }]}>{kind === 'closer' ? 'Get closer' : named ? `Reach ${next.goal}` : 'Reach'}</Text>
    </BusyTouchable>
  );
}

/** In a language's row of the vocabulary level, beside its points; its room is kept while it's worked out */
export function NextLevelAction({ next, onStart }: { next: NextLevel | undefined; onStart?: () => void }) {
  return next ? <ReachButton next={next} onStart={onStart} /> : <View style={styles.room} />;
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
  const skill = levelSkillName(next.skill);
  return (
    <View style={styles.strip}>
      <Text style={styles.flag}>{getFlagForLanguage(next.language)}</Text>
      <View style={styles.texts}>
        <Text style={styles.stripTitle}>{wordsLeftLabel(next)}</Text>
        <Text style={styles.small}>
          {nextLevelKind(next) === 'closer' && next.closer > 0
            ? `${capital(skill)}: ${next.wordIds.length.toLocaleString('en-US')} due, ${closerLabel(next.closer)} closer`
            : `${nameOfLanguage(next.language)} ${skill}, \u2248${next.answers.toLocaleString('en-US')} ${next.answers === 1 ? 'answer' : 'answers'}`}
        </Text>
      </View>
      <ReachButton next={next} named source={source} />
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
    gap: 5,
    minHeight: 30,
    marginLeft: 'auto',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  named: { minHeight: 38, marginLeft: 0, paddingHorizontal: 10, gap: 6, borderRadius: Radius.button },
  solid: { backgroundColor: Colors.primary },
  dim: { borderColor: Colors.border },
  title: { fontSize: 13, lineHeight: 16, fontWeight: '700' },
  dimTitle: { fontSize: 13, lineHeight: 16, color: Colors.textSecondary },
  room: { height: 30 },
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
