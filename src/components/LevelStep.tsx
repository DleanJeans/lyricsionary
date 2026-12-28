import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius } from '../constants/theme';
import { BARS_FULL_MS, countAhead, useStepUp, type ShownStep } from '../services/levelUps';
import { cefrColor } from '../utils/cefr';
import { levelUpsHeldUntil } from '../utils/earnedPoints';
import { numberOf } from '../utils/levelSteps';
import { SKILL_ICONS, SKILL_NAMES } from '../utils/skills';
import { Burst, Piece, type Moves } from './Celebration';
import { CefrPill, pillStyles } from './CefrLevel';
import { Text } from './Text';

/**
 * A step of a CEFR level, e.g. A0.3 (LYR-583): the badge jumps, its number rolls and a ring opens, as the badge of a
 * full level lands (LevelUp.tsx), in half a second and with nothing else.
 */

/** Between two steps passed at once */
const ROLL_EACH = 150;
const ROLL = 220;
const LINE = 16;

/** A0's own gray is too dull to celebrate in, so it takes the graph's purple */
export const stepAccent = (label: string) => (label.startsWith('A0') ? Colors.primaryLight : cefrColor(label));

const decimalOf = (label: string) => label.slice(label.split('.')[0].length);

/** The number rolls through `labels`, from below going up and from above going down */
function RollingPill({ labels, down, total }: { labels: string[]; down: boolean; total: number }) {
  const last = labels[labels.length - 1];
  const color = cefrColor(last);
  const far = down ? -LINE : LINE;
  const text = [styles.text, { color }];
  // Between two levels, which only happens going down, the whole name rolls
  const whole = labels[0].split('.')[0] !== last.split('.')[0];
  const part = (label: string) => (whole ? label : decimalOf(label));
  return (
    <View style={[pillStyles.pill, pillStyles.pillSmall, pillStyles.pillStep, styles.pill, { borderColor: color, backgroundColor: color + '2E' }]}>
      {whole ? null : <Text style={text}>{last.split('.')[0]}</Text>}
      <View style={styles.window}>
        {/* The widest of them keeps the room */}
        <Text style={[text, styles.unseen]}>{labels.map(part).sort((a, b) => b.length - a.length)[0]}</Text>
        {labels.map((label, i) => {
          const comes = (i - 1) * ROLL_EACH;
          const goes = i * ROLL_EACH;
          const moves: Moves = [
            ...((i ? [[comes, { y: far, o: 0 }], [comes + (i < labels.length - 1 ? ROLL_EACH : ROLL), { y: 0, o: 1 }]] : [[0, { y: 0, o: 1 }]]) as Moves),
            ...((i < labels.length - 1 ? [[goes + (i ? 1 : 0), { y: 0, o: 1 }], [goes + ROLL, { y: -far, o: 0 }]] : []) as Moves),
          ];
          return (
            <Piece key={label} total={total} style={styles.number} moves={moves}>
              <Text style={text}>{part(label)}</Text>
            </Piece>
          );
        })}
      </View>
    </View>
  );
}

/** The badge as it moves from one step to another: with a pop for steps passed, else only the number */
export function StepPill({ from, passed, pops = true }: { from: string; passed: string[]; pops?: boolean }) {
  const reduced = useReducedMotion();
  const label = passed[passed.length - 1];
  if (reduced) return <CefrPill level={label} small step />;
  const last = (passed.length - 1) * ROLL_EACH;
  const total = last + 700;
  const pill = <RollingPill labels={[from, ...passed]} down={numberOf(label) < numberOf(from)} total={total} />;
  if (!pops) return pill;
  const color = stepAccent(label);
  return (
    <View accessible accessibilityLabel={label}>
      <Piece total={total} moves={[[0, { s: 1 }], [last + 1, { s: last ? 1.2 : 1 }, 'ease-in-out'], [last + 130, { s: 1.7 }, 'ease-in-out'], [last + 430, { s: 1 }]]}>
        {pill}
      </Piece>
      <Piece total={total} style={[styles.ring, { borderColor: color }] as any} moves={[[last + 90, { s: 1, o: 0 }], [last + 110, { s: 1, o: 0.9 }], [last + 600, { s: 2.1, o: 0 }]]} />
      <View style={styles.middle} pointerEvents="none">
        <Burst total={total} at={last + 90} x={0} y={0} r={26} color={color} dots={8} />
      </View>
    </View>
  );
}

/** Counts the quiz's language ahead of the answer, see countAhead */
export function useCountAhead(language: string | undefined, on = true) {
  useEffect(() => {
    if (on && language) countAhead(language);
  }, [language, on]);
}

/** Under an answer's points when it reached a step: each badge that moved, popping once the bars are full */
export function LevelStepRow({ ids, compact }: { ids: string[]; /** In the Quick quiz's narrow column */ compact?: boolean }) {
  const shown = useStepUp((s) => (s.shown && ids.includes(s.shown.ids[0]) ? s.shown : null));
  return shown ? <Row key={shown.at} shown={shown} compact={compact} /> : null;
}

function Row({ shown: { up, at }, compact }: { shown: ShownStep; compact?: boolean }) {
  // How many of the badges have popped
  const [popped, setPopped] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const count = up.rows.length;
  useEffect(() => {
    // After the answer's bars, and after a 100% celebration playing over them
    const wait = () => {
      const left = Math.max(at + BARS_FULL_MS, levelUpsHeldUntil()) - Date.now();
      timer.current = left > 0 ? setTimeout(wait, left) : setTimeout(() => pop(1), 0);
    };
    const pop = (n: number) => {
      setPopped(n);
      if (n < count) timer.current = setTimeout(() => pop(n + 1), 420);
    };
    wait();
    return () => clearTimeout(timer.current);
  }, [at, count]);
  const size = compact ? 12 : 14;
  return (
    <View style={[styles.row, !compact && styles.rowRoomy]} accessible accessibilityLabel={`Level: ${up.rows.map((r) => `${r.skill === 'average' ? 'Average' : SKILL_NAMES[r.skill]} reached ${r.passed[r.passed.length - 1]}`).join(', ')}`}>
      <Text style={[styles.label, { fontSize: size }]}>{`${getFlagForLanguage(up.language)} Level`}</Text>
      {up.rows.map((r, i) => (
        <View key={r.skill} style={styles.badge}>
          <Ionicons name={(r.skill === 'average' ? 'stats-chart-outline' : SKILL_ICONS[r.skill]) as any} size={14} color={Colors.primaryLight} />
          {i < popped ? <StepPill from={r.from} passed={r.passed} /> : <CefrPill level={r.from} small step />}
        </View>
      ))}
      {count === 1 ? <Text style={styles.next}>{up.rows[0].next}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', justifyContent: 'center', overflow: 'hidden' },
  text: { fontSize: 11, fontWeight: '700' },
  window: { overflow: 'hidden' },
  // Wider than the window it's seen through: as narrow as that, Android breaks ".3" after the point and the digit is cut off
  number: { position: 'absolute', left: 0, top: 0, width: 80 },
  unseen: { opacity: 0 },
  ring: { ...StyleSheet.absoluteFillObject, borderWidth: 2, borderRadius: Radius.badge },
  middle: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6 },
  rowRoomy: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  label: { color: Colors.textSecondary },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  next: { marginLeft: 'auto', flexShrink: 1, fontSize: 12, color: Colors.textSecondary },
});
