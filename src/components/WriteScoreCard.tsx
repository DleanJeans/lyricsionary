import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors, Radius } from '../constants/theme';
import type { WriteResult } from '../utils/writeCompare';
import { formatPoints } from '../utils/writeCompare';
import { Text } from './Text';

/** The points a checked sentence is worth, with its words as a bar and a legend: in Write and in Translate (LYR-347) */
export default function WriteScoreCard({ result, rightText, children }: { result: WriteResult; /** e.g. "5 right" or "5 understood" */ rightText: string; children?: React.ReactNode }) {
  return (
    <View style={styles.scoreCard}>
      <View style={styles.scoreRow}>
        <Text style={styles.scoreBig}>+{formatPoints(result.points)}</Text>
        <View style={{ flex: 1 }}>
          <ScoreBar result={result} />
          <View style={styles.legend}>
            <Legend color={Colors.success} text={rightText} />
            {result.close > 0 && <Legend color={Colors.warning} text={`${result.close} close`} />}
            {result.hinted > 0 && <Legend color={Colors.primaryLight} text={`${result.hinted} hinted`} />}
            {result.missed > 0 && <Legend color={Colors.danger} text={`${result.missed} missed`} />}
            {result.built && <Legend color={Colors.textMuted} text="built from words, half points" />}
          </View>
        </View>
      </View>
      {children}
    </View>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

/** Right, close, hinted and missed words as one bar, growing in when shown */
function ScoreBar({ result }: { result: WriteResult }) {
  const total = Math.max(result.total, 1);
  const parts = [
    { value: result.right, color: Colors.success },
    { value: result.close, color: Colors.warning },
    { value: result.hinted, color: Colors.primaryLight },
    { value: result.missed, color: Colors.danger },
  ];
  return (
    <View style={styles.bar}>
      {parts.map((p, i) => (p.value ? <BarPart key={i} share={p.value / total} color={p.color} /> : null))}
    </View>
  );
}

function BarPart({ share, color }: { share: number; color: string }) {
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withTiming(share * 100, { duration: 500 });
  }, [share]);
  const style = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  return <Animated.View style={[styles.barPart, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  scoreCard: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.card, padding: 12, gap: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreBig: { fontSize: 28, fontWeight: '700', color: Colors.success },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.surfaceLight, gap: 2 },
  barPart: { height: '100%' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 2 },
  legendText: { fontSize: 12, color: Colors.textSecondary },
});
