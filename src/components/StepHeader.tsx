import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import CountUpText from './CountUpText';
import FlyingWorth, { FLIGHT_MS, type Flight } from './FlyingWorth';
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
  /** The right answers the step still takes */
  quizzesLeft: number;
  /** How far from the review's start to the step, 0 to 1 */
  fraction: number;
  close?: React.ReactNode;
  /** The shown quiz's type, under the bar; in the middle where the quiz's own parts are */
  quiz?: { name: string; hard: boolean; refresh?: boolean; centered?: boolean; worth?: number };
  /** Which question is shown, and whether it was answered right; unset until it's answered */
  quizKey: string;
  right?: boolean;
}

const number = (n: number) => n.toLocaleString('en-US');
const quizzesToGo = (n: number) => `${number(n)} ${n === 1 ? 'quiz' : 'quizzes'} to go`;

/** The header of a review that goes on until a level step (LYR-620): skill and points left, then the bar between the steps */
export default function StepHeader({ flag, skill, from, goal, points, wordsLeft, quizzesLeft, fraction, close, quiz, quizKey, right }: Props) {
  const width = useSharedValue(fraction);
  useEffect(() => {
    // Fills as the points count down, when the answer's other numbers move
    width.value = withDelay(REVEAL.fill, withTiming(fraction, { duration: REVEAL_MS, easing: Easing.out(Easing.cubic) }));
  }, [fraction, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  // What the shown quiz is worth, kept once it's answered so the pill can still move
  const worth = useRef<{ key: string; points?: number }>({ key: quizKey });
  if (worth.current.key !== quizKey) worth.current = { key: quizKey };
  if (right === undefined && quiz?.worth !== undefined) worth.current.points = quiz.worth;
  const pillPoints = worth.current.points;

  // A right answer sends the pill into the points left, a wrong one shakes it and fades it out. Only an answer
  // given here moves it: one already in when the header showed stays as it is
  const root = useRef<View>(null);
  const pill = useRef<View>(null);
  const target = useRef<View>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const shake = useSharedValue(0);
  const shown = useSharedValue(1);
  const bump = useSharedValue(1);
  const before = useRef({ key: quizKey, right });
  useEffect(() => {
    const was = before.current;
    before.current = { key: quizKey, right };
    if (was.key !== quizKey || right === undefined) {
      setFlight(null);
      shown.value = right === undefined ? 1 : 0;
      return;
    }
    if (was.right !== undefined) return;
    if (!right) {
      shake.value = withSequence(...[-5, 5, -4, 4, 0].map((x) => withTiming(x, { duration: 70 })));
      shown.value = withDelay(350, withTiming(0, { duration: 300 }));
      return;
    }
    if (!worth.current.points) return void (shown.value = 0);
    root.current?.measureInWindow((rx, ry) =>
      pill.current?.measureInWindow((px, py, pw, ph) =>
        target.current?.measureInWindow((tx, ty, tw, th) => {
          shown.value = 0;
          setFlight({ left: px - rx, top: py - ry, dx: tx + tw / 2 - (px + pw / 2), dy: ty + th / 2 - (py + ph / 2) });
          bump.value = withDelay(FLIGHT_MS, withSequence(withTiming(1.3, { duration: 150 }), withTiming(1, { duration: 300 })));
        })
      )
    );
  }, [quizKey, right, shake, shown, bump]);
  const pillStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: shake.value }] }));
  const bumpStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const toGo = wordsLeft ? `${number(wordsLeft)} ${wordsLeft === 1 ? 'word' : 'words'} to go` : `${goal} reached`;
  return (
    <View ref={root} collapsable={false} style={styles.root}>
      <View style={styles.row}>
        <View style={styles.side}>
          <Text style={styles.flag}>{flag}</Text>
        </View>
        <View style={styles.title}>
          <Text style={styles.skill}>{skill}</Text>
          <View style={styles.points}>
            <View ref={target} collapsable={false}>
              <Animated.View style={[styles.bump, bumpStyle]}>
                <CountUpText style={styles.number} value={points} format={number} />
              </Animated.View>
            </View>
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
        <View style={styles.left}>
          {quizzesLeft ? <CountUpText style={styles.leftText} value={quizzesLeft} format={quizzesToGo} /> : null}
          <Text style={[styles.leftText, styles.toGo]}>{toGo}</Text>
        </View>
        <View style={styles.side} />
      </View>
      {quiz ? (
        <View style={[styles.quiz, quiz.centered && styles.quizCentered]}>
          <Text style={styles.quizName}>{quiz.name}</Text>
          <Text style={[styles.quizTag, { color: quiz.hard ? Colors.danger : Colors.success }]}>{quiz.hard ? 'Hard' : 'Easy'}</Text>
          {quiz.refresh ? <Text style={[styles.quizTag, { color: Colors.primaryLight }]}>Refresh</Text> : null}
          {pillPoints !== undefined ? (
            <View ref={pill} collapsable={false} style={styles.pillSpot}>
              <Animated.View style={pillStyle}>
                <WorthPill points={pillPoints} />
              </Animated.View>
            </View>
          ) : null}
        </View>
      ) : null}
      {flight && pillPoints ? <FlyingWorth points={pillPoints} flight={flight} onLanded={() => setFlight(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Over the quiz below, so the flying pill is never drawn under it
  root: { zIndex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pillSpot: { alignSelf: 'center' },
  // Grows away from "points left", not over it
  bump: { transformOrigin: 'right center' },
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
  left: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  leftText: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  toGo: { marginLeft: 'auto' },
  quiz: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, marginTop: 8 },
  quizCentered: { justifyContent: 'center' },
  quizName: { fontSize: 14, color: Colors.textSecondary },
  quizTag: { fontSize: 14, fontWeight: '700' },
});
