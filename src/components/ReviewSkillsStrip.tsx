import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import { reviewSkillRows } from '../utils/reviewSkillRows';
import { shownMeanings } from '../utils/skillFlights';
import { SKILL_ICONS, SKILL_NAMES, skillType, wordScore } from '../utils/skills';
import { CoveredByStage, FULL_ICONS, SkillStage, useCelebrating, useStage } from './Celebration';
import CountUpText from './CountUpText';
import PullDown from './PullDown';
import QuickBonusBar, { type QuickBonus } from './QuickBonusBar';
import { useFlights, useFlightsBusy, useFlightState } from './SkillFlights';
import { Text } from './Text';
import { QuickNote, ScoreBar, signed, StepBar } from './WordQuiz';

const SCORE_NAME_WIDTH = 36;

/** A label that grows out from its icon and fades in as `shown` goes 0 to 1 */
function RevealLabel({ shown, width, children, style }: { shown: { value: number }; width: number; children: string; style: object | object[] }) {
  const anim = useAnimatedStyle(() => ({ width: shown.value * width, opacity: shown.value }));
  return (
    <Animated.View style={[{ overflow: 'hidden' }, anim]}>
      <Text style={[style, { width }]} numberOfLines={1}>{children}</Text>
    </Animated.View>
  );
}

type Rows = ReturnType<typeof reviewSkillRows>;

/** A skill's four-step bar, keyed by its change so each one fills on from where the bar was */
function SkillBar({ points, was }: { points: number; was: number }) {
  const [range, setRange] = useState({ was, now: points });
  // Flown points fill it as they land
  const delay = useFlightsBusy() ? 0 : undefined;
  if (range.now !== points) setRange({ was: range.now, now: points });
  return (
    <View style={styles.bar}>
      <StepBar key={`${range.was}-${range.now}`} before={range.was} after={range.now} delay={delay} />
    </View>
  );
}

/** A value that pops with "+n" over it when flown points land on it (LYR-635) */
function Landing({ points, children }: { points: number; children: React.ReactNode }) {
  const flying = useFlightsBusy();
  const [gain, setGain] = useState(0);
  const last = useRef(points);
  const bump = useSharedValue(1);
  const float = useSharedValue(1);
  useEffect(() => {
    const added = points - last.current;
    last.current = points;
    if (added <= 0 || !flying) return;
    setGain(added);
    bump.value = withSequence(withTiming(1.45, { duration: 160 }), withTiming(1, { duration: 300 }));
    float.value = 0;
    float.value = withTiming(1, { duration: 1400 });
  }, [points]);
  const bumped = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const floating = useAnimatedStyle(() => ({ opacity: float.value < 0.75 ? 1 : (1 - float.value) * 4, transform: [{ translateY: (1 - Math.min(1, float.value * 4)) * 6 }] }));
  return (
    <View>
      <Animated.View style={bumped}>{children}</Animated.View>
      {gain ? <Animated.Text style={[styles.gain, floating]}>{`+${gain}`}</Animated.Text> : null}
    </View>
  );
}

/** The meanings of a word with several, under its skills once a Meaning quiz is answered: the one asked first (LYR-635) */
function Meanings({ entry, asked }: { entry: WordEntry; asked?: string }) {
  const flights = useFlights();
  const list = shownMeanings(entry, asked);
  const delay = useFlightsBusy() ? 0 : undefined;
  // Each bar fills on from where it was when the list opened
  const [before] = useState(() => new Map(list?.rows.map((r) => [r.key, r.points])));
  if (!list) return null;
  return (
    <View style={styles.meanings}>
      <Text style={styles.meaningsNote}>{`Meaning is the average of ${list.count} meanings`}</Text>
      {list.rows.map((r) => (
        <View key={r.key} style={styles.meaning}>
          <Text style={[styles.meaningName, r.asked && styles.nameOn]}>{r.text}</Text>
          <SkillBar points={r.points} was={before.get(r.key) ?? r.points} />
          <View ref={flights?.node(`sense:${r.key}`)} collapsable={false}>
            <Landing points={r.points}>
              <CountUpText style={styles.value} value={r.points} delay={delay} />
            </Landing>
          </View>
        </View>
      ))}
      {list.more > 0 ? <Text style={styles.meaningsNote}>{`+${list.more} more ${list.more === 1 ? 'meaning' : 'meanings'}`}</Text> : null}
    </View>
  );
}

/** The points counting up, or why the skill is off. Narrower while the names are hidden, so the bars reach further right (LYR-206) */
function SkillValue({ row, named, full }: { row: Rows[number]; named: boolean; full: boolean }) {
  const delay = useFlightsBusy() ? 0 : undefined;
  const style = [styles.value, !named && styles.valueTight, full && styles.valueFull];
  if (row.note === 'Off' || row.note === 'No audio') return <Text style={style} numberOfLines={1}>{row.note}</Text>;
  return (
    <Landing points={row.points}>
      <CountUpText style={style} value={row.points} delay={delay} />
    </Landing>
  );
}

/** A locked skill's line in place of its bar and points: "Unlocked at [Meaning icon] n%" (LYR-206) */
function UnlockLine({ at, below = false }: { at: number; below?: boolean }) {
  return (
    <View style={[styles.unlock, below && styles.unlockBelow]} accessible accessibilityLabel={`Unlocked at Meaning ${at}%`}>
      <Text style={styles.unlockText}>Unlocked at</Text>
      <Ionicons name={SKILL_ICONS.meaning as any} size={12} color={Colors.textSecondary} />
      <Text style={styles.unlockText}>{`${at}%`}</Text>
    </View>
  );
}

/**
 * The reviewed word's four skills at the bottom of a quiz: icon, name, a bar in two halves and the
 * points. The skill names are hidden until the strip is pressed (again to hide them); the skill this quiz trains is bold when they show. The entry is the word as the quiz shows it, so the points and the bars move as soon as it's answered.
 */
export default function ReviewSkillsStrip({ entry: saved, typeId, practice = false, quick: note, countdown, judged = false, answered = false, asked }: { entry: WordEntry; typeId?: string; practice?: boolean; /** Said on top when being quick skipped a skill ahead (LYR-285) */ quick?: string; /** The Quick Bonus still to be won, counting down where `quick` then says what it won (LYR-406) */ countdown?: QuickBonus; /** `quick` is this answer's */ judged?: boolean; answered?: boolean; /** The meaning the quiz asked about */ asked?: string }) {
  // Behind the saved word while points are on their way here (LYR-635)
  const flown = useFlightState((s) => s.entry);
  const flownQuick = useFlightState((s) => s.quick);
  const flights = useFlights();
  const entry = flown?.id === saved.id ? flown : saved;
  const quick = flown?.id === saved.id ? note && flownQuick : note;
  const rows = reviewSkillRows(entry, typeId);
  const flyingDelay = useFlightsBusy() ? 0 : undefined;
  // Names are tucked away until the strip is pressed, and slide in and out
  const [named, setNamed] = useState(false);
  const shown = useSharedValue(0);
  const toggle = () => {
    shown.value = withTiming(named ? 0 : 1, { duration: 220, easing: Easing.out(Easing.cubic) });
    setNamed(!named);
  };
  // The score when the quiz showed, where this answer's change starts
  const [rowsBefore] = useState(() => reviewSkillRows(entry, typeId));
  const [scoreBefore] = useState(() => wordScore(entry));
  const score = wordScore(entry);
  // The arrow on the quick answer's line pulls the skills down out of the way, and back up (LYR-392)
  const [pulled, setPulled] = useState(false);
  const [bodyHeight, setBodyHeight] = useState(0);
  const down = pulled && !!quick;
  // Check takes the countdown back, but it stays until the result line takes its place
  const [held, setHeld] = useState(countdown);
  if (!answered && countdown !== held) setHeld(countdown);
  const counting = countdown ?? (answered ? held : undefined);
  // A skill this answer took to 100% plays over the panel (LYR-430), then stays solid green in it
  const stage = useStage();
  const now = useCelebrating();
  const celebrated = now.active?.origin === 'answer' && now.active.entryId === entry.id ? now.active : null;
  const played = !celebrated || now.done;
  const playing = celebrated?.skills.length && now.playing && !down ? celebrated : null;
  return (
    <View style={styles.container}>
      {quick ? (
        // As tall as the countdown it took over from, so nothing moves
        <QuickNote note={quick} bare={down} style={held && !down ? styles.afterCountdown : undefined} iconRef={flights?.node('note')}>
          <TouchableOpacity onPress={() => setPulled(!down)} hitSlop={12} style={styles.pull} accessibilityRole="button" accessibilityLabel={down ? 'Show the skills' : 'Hide the skills'}>
            <Ionicons name={down ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </QuickNote>
      ) : counting ? (
        <QuickBonusBar {...counting} answered={answered} lost={answered && judged && !note} style={styles.countdown} />
      ) : null}
      <PullDown down={down}>
      <CoveredByStage playing={playing}>
      <Pressable style={[styles.body, !!quick && styles.bodyUnderNote]} onLayout={(e) => setBodyHeight(e.nativeEvent.layout.height)} onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: named }} accessibilityLabel={named ? 'Skills of this word. Press to hide the names' : 'Skills of this word. Press to show the names'}>
      {rows.map((r) => {
        const full = r.points >= 100 && r.note === null && (played || !celebrated!.skills.includes(r.skill));
        return (
        <Animated.View layout={LinearTransition.duration(220)} key={r.skill} style={[styles.cell, r.note === 'Off' || r.note === 'No audio' ? styles.faded : null]}>
          {/* Collapsed: icon, bar and points on one line. Expanded: the name takes that line and the bar drops under it, full width. A locked skill says what unlocks it in place of the bar and points */}
          <View style={styles.cellTop}>
            <View ref={(node) => { if (stage) stage.icons.current[r.skill] = node; }} collapsable={false}>
              <Ionicons name={full ? FULL_ICONS[r.skill] : (SKILL_ICONS[r.skill] as any)} size={16} color={full ? Colors.success : r.active ? Colors.primaryLight : Colors.textMuted} />
            </View>
            {named ? (
              <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.nameBox}>
                <Text style={[styles.name, r.active && styles.nameOn]} numberOfLines={1}>{SKILL_NAMES[r.skill]}</Text>
              </Animated.View>
            ) : r.unlockAt !== null ? (
              <UnlockLine at={r.unlockAt} />
            ) : (
              <SkillBar points={r.points} was={rowsBefore.find((x) => x.skill === r.skill)?.points ?? r.points} />
            )}
            {r.unlockAt === null ? (
              <View ref={flights?.node(`skill:${r.skill}`)} collapsable={false}>
                <SkillValue row={r} named={named} full={full} />
              </View>
            ) : (
              <View ref={flights?.node(`skill:${r.skill}`)} collapsable={false} style={styles.lockedSpot} />
            )}
          </View>
          {named && (r.unlockAt !== null ? <UnlockLine at={r.unlockAt} below /> : <SkillBar points={r.points} was={rowsBefore.find((x) => x.skill === r.skill)?.points ?? r.points} />)}
        </Animated.View>
        );
      })}
      {answered && skillType(typeId)?.skills.includes('meaning') && shownMeanings(entry, asked) ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.meaningsSlot}>
          <Meanings key={entry.id} entry={entry} asked={asked} />
        </Animated.View>
      ) : null}
      <View style={styles.scoreRow}>
        <Ionicons name="stats-chart-outline" size={16} color={Colors.textSecondary} />
        <RevealLabel shown={shown} width={SCORE_NAME_WIDTH} style={styles.scoreName}>Score</RevealLabel>
        <CountUpText style={styles.scoreName} value={score} suffix="%" delay={flyingDelay} />
        <ScoreBar from={scoreBefore} to={score} delay={flyingDelay} />
        {!practice && <Text style={styles.scoreChip} numberOfLines={1}>{score !== scoreBefore ? signed(score - scoreBefore, '%') : '+0%'}</Text>}
      </View>
      </Pressable>
      </CoveredByStage>
      </PullDown>
      {playing ? (
        // Only over the skills, not over the quick answer's line above them
        <View style={[styles.stage, { height: bodyHeight + 20 }]} pointerEvents="none">
          <SkillStage key={playing.key} skills={playing.skills} word={playing.text} meaning={playing.meaning} icons={stage!.icons} box={stage!.box} flies={playing.word} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  body: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, columnGap: 14 },
  bodyUnderNote: { paddingTop: 8 },
  // The line under it goes with it once it has slid away
  countdown: { marginBottom: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  // The bar's 29 and its line's 8
  afterCountdown: { minHeight: 37 + StyleSheet.hairlineWidth, alignItems: 'center' },
  // In the note's line without making it taller
  pull: { marginVertical: -2, paddingHorizontal: 2 },
  cell: { flexBasis: '44%', flexGrow: 1, gap: 4 },
  cellTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameBox: { flex: 1 },
  faded: { opacity: 0.55 },
  name: { fontSize: 12, color: Colors.textSecondary },
  nameOn: { color: Colors.text, fontWeight: '700' },
  bar: { flex: 1, flexDirection: 'row', minWidth: 0 },
  value: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right', flexShrink: 0, minWidth: 29 },
  valueFull: { color: Colors.success, fontWeight: '700' },
  // Its bottom and sides are the panel's
  stage: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // Names hidden: 22 still fits "100" and lets the bars reach 7 px further right (LYR-206)
  valueTight: { minWidth: 22 },
  // Wraps rather than cuts off if a screen is ever too narrow; it fits on one line from 320 px wide
  unlock: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 3, minWidth: 0 },
  unlockBelow: { flex: 0 },
  unlockText: { fontSize: 12, lineHeight: 16, color: Colors.textSecondary },
  lockedSpot: { width: 1, height: 1 },
  gain: { position: 'absolute', right: 0, bottom: 14, minWidth: 30, textAlign: 'right', fontSize: 12, fontWeight: '700', color: Colors.success },
  meaningsSlot: { flexBasis: '100%' },
  meanings: { gap: 7, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  meaningsNote: { fontSize: 12, color: Colors.textSecondary },
  meaning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meaningName: { width: '38%', fontSize: 12, color: Colors.textSecondary },
  scoreRow: { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  scoreName: { fontSize: 12, color: Colors.textSecondary, flexShrink: 0 },
  scoreChip: { flexShrink: 0, minWidth: 44, fontSize: 12, fontWeight: '700', textAlign: 'center', color: Colors.textSecondary, backgroundColor: 'rgba(160, 160, 184, 0.12)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
});
