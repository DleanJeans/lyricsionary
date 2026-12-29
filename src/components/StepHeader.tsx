import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import CountUpText from './CountUpText';
import { REVEAL, REVEAL_MS } from './Reveal';
import { Text } from './Text';
import WorthPill from './WorthPill';

interface Props {
  flag: string;
  /** "Average" or the skill the review goes for */
  skill: string;
  /** The level step the review starts from, and the one it goes for */
  from: string;
  goal: string;
  points: number;
  wordsLeft: number;
  /** How far from the review's start to the step, 0 to 1 */
  fraction: number;
  close?: React.ReactNode;
  /** The shown quiz's type, under the bar; in the middle where the quiz's own parts are */
  quiz?: { name: string; hard: boolean; refresh?: boolean; centered?: boolean; worth?: number };
}

const number = (n: number) => n.toLocaleString('en-US');

/** The header of a review that goes on until a level step (LYR-620): skill and points left, then the bar between the steps */
export default function StepHeader({ flag, skill, from, goal, points, wordsLeft, fraction, close, quiz }: Props) {
  const width = useSharedValue(fraction);
  useEffect(() => {
    // Fills as the points count down, when the answer's other numbers move
    width.value = withDelay(REVEAL.fill, withTiming(fraction, { duration: REVEAL_MS, easing: Easing.out(Easing.cubic) }));
  }, [fraction, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  const toGo = wordsLeft ? `${number(wordsLeft)} ${wordsLeft === 1 ? 'word' : 'words'} to go` : `${goal} reached`;
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.side}>
          <Text style={styles.flag}>{flag}</Text>
        </View>
        <View style={styles.title}>
          <Text style={styles.skill}>{skill}</Text>
          <View style={styles.points}>
            <CountUpText style={styles.number} value={points} format={number} />
            <Text style={styles.unit}>{points === 1 ? 'point left' : 'points left'}</Text>
          </View>
        </View>
        <View style={styles.side}>{close}</View>
      </View>
      <View style={[styles.row, styles.barRow]} accessibilityLabel={`${skill}: ${from} to ${goal}`}>
        <View style={styles.side}>
          <Text style={styles.pill}>{from}</Text>
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
        <View style={styles.side}>
          <Text style={[styles.pill, styles.pillGoal]}>{goal}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.side} />
        <Text style={styles.toGo}>{toGo}</Text>
        <View style={styles.side} />
      </View>
      {quiz ? (
        <View style={[styles.quiz, quiz.centered && styles.quizCentered]}>
          <Text style={styles.quizName}>{quiz.name}</Text>
          <Text style={[styles.quizTag, { color: quiz.hard ? Colors.danger : Colors.success }]}>{quiz.hard ? 'Hard' : 'Easy'}</Text>
          {quiz.refresh ? <Text style={[styles.quizTag, { color: Colors.primaryLight }]}>Refresh</Text> : null}
          {quiz.worth !== undefined ? <WorthPill points={quiz.worth} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barRow: { marginVertical: 6 },
  // The same room on both sides of every row, so the title and words line up with the bar's ends
  side: { minWidth: 46, alignItems: 'center' },
  flag: { fontSize: 24 },
  title: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8 },
  skill: { fontSize: 18, fontWeight: '700', color: Colors.text },
  points: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginLeft: 'auto' },
  number: { fontSize: 20, fontWeight: '800', color: Colors.text, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  // Taller than the bar, without pushing the rows apart
  pill: { marginVertical: -7, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, borderWidth: 1, borderColor: Colors.surfaceLight, fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  pillGoal: { borderColor: Colors.primary, color: Colors.primaryLight },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primary },
  toGo: { flex: 1, textAlign: 'right', fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  quiz: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, marginTop: 8 },
  quizCentered: { justifyContent: 'center' },
  quizName: { fontSize: 14, color: Colors.textSecondary },
  quizTag: { fontSize: 14, fontWeight: '700' },
});
