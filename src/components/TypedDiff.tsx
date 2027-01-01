import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';
import type { LetterOp } from '../utils/letterDiff';
import { Text } from './Text';

/**
 * One side of a typing slip's letter diff, drawn inside a Text: the answer with the letters that were
 * missed or wrong in green (accent or swap slips in yellow), or what was typed with its wrong and extra
 * letters struck in red and a red gap where a letter was left out.
 */
export default function TypedDiff({ ops, side, fontSize, bold = false }: { ops: LetterOp[]; side: 'answer' | 'typed'; fontSize: number; bold?: boolean }) {
  const parts: React.ReactNode[] = [];
  let plain = '';
  const flush = () => {
    if (plain) parts.push(plain);
    plain = '';
  };
  const mark = (text: string, style: object) => {
    flush();
    parts.push(
      <Text key={parts.length} style={[style, { fontSize, fontWeight: bold ? '700' : '400' }]}>
        {text}
      </Text>,
    );
  };
  for (const o of ops) {
    if (side === 'answer') {
      if (o.t === 'eq') plain += o.b;
      else if (o.t === 'ins' || o.t === 'sub') mark(o.b, styles.missed);
      else if (o.t === 'acc' || o.t === 'swp') mark(o.b, styles.slip);
    } else {
      if (o.t === 'eq') plain += o.a;
      else if (o.t === 'ins') mark('_', styles.gap);
      else if (o.t === 'del' || o.t === 'sub') mark(o.a, styles.wrong);
      else mark(o.a, styles.typedSlip);
    }
  }
  flush();
  return <>{parts}</>;
}

/** A hyphen left out of a right answer, marked as the letters missed in a slip are (LYR-659) */
export function HyphenMarked({ text }: { text: string }) {
  return (
    <>
      {text.split(/([-\u2010\u2011])/).map((part, i) => (i % 2 ? <Text key={i} style={styles.missed}>{part}</Text> : part))}
    </>
  );
}

const styles = StyleSheet.create({
  missed: { color: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.25)' },
  slip: { color: Colors.warning, backgroundColor: 'rgba(253, 203, 110, 0.25)' },
  wrong: { color: Colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.22)', textDecorationLine: 'line-through' },
  typedSlip: { color: Colors.warning, backgroundColor: 'rgba(253, 203, 110, 0.22)' },
  gap: { color: Colors.danger, fontWeight: '700' },
});
