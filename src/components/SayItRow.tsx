import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Colors, Radius } from '../constants/theme';
import type { WordEntry } from '../types';
import { formatIpa } from '../utils/ipaDisplay';
import { sayItGain, sayItPoints } from '../utils/skills';
import HintButton from './HintButton';
import { BelowMark, useBelowMark } from './MoreBelowScroll';
import { HeardTry, MicButton, SpeakDictation, speakStatus, useSpeakWord } from './SpeakWord';
import { Text } from './Text';
import { AnswerAudio } from './WordQuiz';

/** A hint of the say-it row, each 5 off the 25: the word's IPA, or its recording played */
export type SayItHint = 'ipa' | 'audio';
const HINTS: { hint: SayItHint; icon: string; label: string }[] = [
  { hint: 'ipa', icon: 'text-outline', label: 'Show IPA' },
  { hint: 'audio', icon: 'volume-medium-outline', label: 'Play audio' },
];

/** The say-it row's state, kept with the answered question so a reload brings it back */
export interface SayItState {
  hints: SayItHint[];
  said: boolean;
  /** The Speaking points saying it added */
  earned?: number;
  /** The line's other saved words said on their own after it (LYR-374) */
  others?: string[];
  /** What saying the whole line earned, once every word was right */
  lineEarned?: number;
}

/**
 * After a right review answer (LYR-205): say the word into the mic for its next Speaking quiz's points, so
 * that quiz needn't be asked on its own later. The same mic as the Say the word quizzes (SpeakWord.tsx), small, in
 * one row. The word's IPA and recording stay hidden until it's said; a hint shows one for 5 points.
 */
export default function SayItRow({ entry, ipa, state, onHint, onSaid }: { entry: WordEntry; ipa?: string; state: SayItState; onHint: (hint: SayItHint) => void; onSaid: () => void }) {
  const speech = useSpeakWord({ word: entry.word, language: entry.language, active: true, done: state.said, onRight: onSaid });
  const now = Date.now();
  const points = sayItGain(entry, state.hints.length, now);
  // Below the fold, the arrow over Look up and Next names this and its points (LYR-400)
  const below = useBelowMark(points);
  if (state.said) {
    const earned = state.earned ?? sayItPoints(state.hints.length);
    return (
      <Animated.View entering={FadeIn.duration(250)} style={styles.done} accessible accessibilityLabel={`Said it, ${earned} Speaking points`}>
        <BelowMark />
        <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
        <Text style={styles.doneText}>Said it</Text>
        <Text style={styles.donePoints}>+{earned} Speaking</Text>
      </Animated.View>
    );
  }
  if (speech.off) return null;
  const clean = sayItGain(entry, 0, now);
  const shownIpa = state.hints.includes('ipa') && ipa ? formatIpa(ipa, true) : null;
  return (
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
      {/* The recording, once its hint is taken: it plays the moment it shows */}
      {state.hints.includes('audio') ? (
        <View style={styles.audio}>
          <AnswerAudio entry={entry} autoPlay />
        </View>
      ) : null}
    </View>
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
  done: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.success, backgroundColor: Colors.surface },
  doneText: { fontSize: 14, fontWeight: '600', color: Colors.success },
  donePoints: { marginLeft: 'auto', fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
