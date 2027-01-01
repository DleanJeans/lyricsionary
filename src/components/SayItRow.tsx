import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Colors, Radius } from '../constants/theme';
import type { WordEntry } from '../types';
import { formatIpa } from '../utils/ipaDisplay';
import type { SayItHint, SayItState } from '../utils/sayLine';
import { sayItGain, sayItPoints } from '../utils/skills';
import { SaidStage } from './Celebration';
import { useFlights } from './SkillFlights';
import HintButton from './HintButton';
import { BelowMark, useBelowMark } from './MoreBelowScroll';
import { HeardTry, MicButton, SpeakDictation, speakStatus, useSpeakWord } from './SpeakWord';
import { Text } from './Text';
import { AnswerAudio } from './WordQuiz';

const HINTS: { hint: SayItHint; icon: string; label: string }[] = [
  { hint: 'ipa', icon: 'text-outline', label: 'Show IPA' },
  { hint: 'audio', icon: 'volume-medium-outline', label: 'Play audio' },
];

/**
 * After a right review answer (LYR-205): say the word into the mic for its next Speaking quiz's points, so
 * that quiz needn't be asked on its own later. The same mic as the Say the word quizzes (SpeakWord.tsx), small, in
 * one row. The word's IPA and recording stay hidden until it's said; a hint shows one for 5 points.
 */
export default function SayItRow({ entry, ipa, state, lockedTaps = 0, onSkip, onCannotSpeak, onHint, onSaid }: {
  entry: WordEntry;
  ipa?: string;
  state: SayItState;
  /** How often the word, its line, Look up or its songs were tapped while locked: each shakes the row (LYR-576) */
  lockedTaps?: number;
  /** Skip the bonus and open what was tapped */
  onSkip?: () => void;
  /** No Bonus Speaking for the rest of this review (LYR-671) */
  onCannotSpeak: () => void;
  onHint: (hint: SayItHint) => void;
  onSaid: () => void;
}) {
  const speech = useSpeakWord({ word: entry.word, ipa: entry.pronunciation, language: entry.language, active: true, done: state.said || !!state.skipped, onRight: onSaid });
  const flights = useFlights();
  const shift = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    // Sideways only, so nothing stretches
    if (lockedTaps && !still) shift.value = withSequence(...[-6, 6, -5, 5, 0].map((x) => withTiming(x, { duration: 60 })));
  }, [lockedTaps, shift, still]);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));
  const now = Date.now();
  const points = sayItGain(entry, state.hints.length, now);
  // Below the fold, the arrow over Look up and Next names this and its points (LYR-400)
  const below = useBelowMark(points);
  if (state.said) {
    const earned = state.earned ?? sayItPoints(state.hints.length);
    return (
      <Animated.View entering={FadeIn.duration(250)} style={styles.done} accessible accessibilityLabel={`Said it, ${earned} Speaking points`}>
        <BelowMark />
        {/* Speaking at 100% plays right here: the skills panel is away while this row shows (LYR-430) */}
        <SaidStage origin="said" style={styles.doneRow}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
          <Text style={styles.doneText}>Said it</Text>
          <View ref={flights?.node('say')} collapsable={false} style={styles.donePoints}>
            <Text style={styles.donePointsText}>+{earned} Speaking</Text>
          </View>
        </SaidStage>
      </Animated.View>
    );
  }
  if (state.skipped) {
    return (
      <View style={styles.skipped} accessible accessibilityLabel="Bonus Speaking skipped">
        <BelowMark />
        <Ionicons name="play-skip-forward-outline" size={16} color={Colors.textMuted} />
        <Text style={styles.skippedText}>Bonus Speaking skipped</Text>
      </View>
    );
  }
  if (speech.off) return null;
  const clean = sayItGain(entry, 0, now);
  const shownIpa = state.hints.includes('ipa') && ipa ? formatIpa(ipa, true) : null;
  return (
    <Animated.View style={shaking}>
    <View {...below} style={styles.box}>
      <View style={styles.row}>
        {speech.mode !== 'dictation' && <MicButton speech={speech} small />}
        <View style={styles.text}>
          <Text style={styles.title}>
            Say <Text style={styles.word}>{entry.word}</Text>
            {shownIpa ? <Text style={styles.ipa}>{`  ${shownIpa}`}</Text> : null} for Speaking
          </Text>
          <Text style={styles.status}>{speech.mode === 'dictation' ? speech.note ?? 'Dictate it in the box below' : speakStatus(speech)}</Text>
        </View>
        <View style={styles.points} accessible accessibilityLabel={`Earns ${points} points`}>
          {clean > points ? <Text style={[styles.pointsText, styles.struck]}>+{clean}</Text> : null}
          <Text style={styles.pointsText}>+{points}</Text>
        </View>
      </View>
      <HeardTry speech={speech} />
      <SpeakDictation speech={speech} />
      <View style={styles.hints}>
        {/* Show IPA only for a word that has one */}
        {HINTS.filter((h) => h.hint !== 'ipa' || !!ipa).map(({ hint, icon, label }) => (
          <HintButton key={hint} icon={icon} label={label} used={state.hints.includes(hint)} costs onPress={() => onHint(hint)} />
        ))}
      </View>
      <TouchableOpacity style={styles.cannot} onPress={onCannotSpeak} accessibilityRole="button" accessibilityLabel="Can't speak right now">
        <Ionicons name="mic-off-outline" size={16} color={Colors.textSecondary} />
        <Text style={styles.cannotText}>Can't speak right now</Text>
      </TouchableOpacity>
      {/* The recording, once its hint is taken: it plays the moment it shows */}
      {state.hints.includes('audio') ? (
        <View style={styles.audio}>
          <AnswerAudio entry={entry} autoPlay />
        </View>
      ) : null}
      {lockedTaps && onSkip ? (
        <Animated.View entering={FadeIn.duration(200)} style={styles.locked}>
          <Ionicons name="lock-closed-outline" size={14} color={Colors.warning} />
          <Text style={styles.lockedText}>Say it first to open.</Text>
          <TouchableOpacity style={styles.skip} onPress={onSkip} hitSlop={6} accessibilityRole="button" accessibilityLabel="Skip Bonus Speaking and open">
            <Text style={styles.skipText}>Skip bonus and open</Text>
          </TouchableOpacity>
        </Animated.View>
      ) : null}
    </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 8, padding: 10, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.surfaceLight, backgroundColor: Colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 14, color: Colors.text },
  word: { fontSize: 14, fontWeight: '700', color: Colors.text },
  ipa: { fontSize: 14, color: Colors.textSecondary },
  status: { fontSize: 12, color: Colors.textSecondary },
  points: { flexDirection: 'row', alignItems: 'baseline', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: Colors.surfaceLight },
  pointsText: { fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
  struck: { textDecorationLine: 'line-through', color: Colors.textMuted },
  hints: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  audio: { alignItems: 'flex-start' },
  cannot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.surfaceLight },
  cannotText: { fontSize: 13, color: Colors.textSecondary },
  locked: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  lockedText: { fontSize: 12, color: Colors.warning },
  skip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: Colors.surfaceLight },
  skipText: { fontSize: 12, color: Colors.primaryLight },
  skipped: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.border },
  skippedText: { fontSize: 14, color: Colors.textMuted },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  done: { alignSelf: 'stretch', paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.success, backgroundColor: Colors.surface },
  doneText: { fontSize: 14, fontWeight: '600', color: Colors.success },
  donePoints: { marginLeft: 'auto' },
  donePointsText: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
