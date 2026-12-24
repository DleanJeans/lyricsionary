import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { lineDrillPieces, shufflePieces } from '../utils/lineDrill';
import { Text } from './Text';

/** Rebuild a lyric line by tapping its shuffled words in order */
export default function LineDrill({
  line,
  hint,
  onDone,
}: {
  line: string;
  hint?: string;
  /** Told once the line is rebuilt, with its pieces and how many wrong taps came before each one */
  onDone?: (pieces: string[], slips: number[]) => void;
}) {
  const [pieces] = useState(() => lineDrillPieces(line));
  // Indexes into pieces, in the shuffled order shown
  const [order, setOrder] = useState(() => shufflePieces(pieces));
  const [placed, setPlaced] = useState<number[]>([]);
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  // Wrong taps while each piece was the one to place next
  const [slips, setSlips] = useState<number[]>(() => pieces.map(() => 0));
  const done = placed.length === pieces.length;
  useEffect(() => {
    if (done) onDone?.(pieces, slips);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const tap = (index: number) => {
    // Any copy of the next word counts, e.g. either "la" in "la la"
    if (pieces[index].toLowerCase() === pieces[placed.length].toLowerCase()) {
      setPlaced((prev) => [...prev, index]);
      setWrongIndex(null);
    } else {
      setWrongIndex(index);
      setMistakes((m) => m + 1);
      setSlips((prev) => prev.map((n, i) => (i === placed.length ? n + 1 : n)));
    }
  };

  const restart = () => {
    setOrder(shufflePieces(pieces));
    setPlaced([]);
    setWrongIndex(null);
    setMistakes(0);
    setSlips(pieces.map(() => 0));
  };

  return (
    <View style={styles.container}>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={styles.built}>
        {placed.length === 0 ? (
          <Text style={styles.placeholder}>Tap the words in order</Text>
        ) : (
          <Text style={[styles.builtText, done && styles.builtDone]}>
            {/* A piece slipped on once is yellow, more than once red */}
            {placed.map((i, at) => (
              <Text key={at} style={[styles.builtText, done && styles.builtDone, slips[at] === 1 && styles.slipOnce, slips[at] > 1 && styles.slipMore]}>
                {at > 0 ? ' ' : ''}
                {pieces[i]}
              </Text>
            ))}
          </Text>
        )}
      </View>
      <View style={styles.pieces}>
        {order.map((index) =>
          placed.includes(index) ? (
            // Keeps the chip's room so the others don't shift under a finger
            <View key={index} style={[styles.piece, styles.pieceSlot]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={[styles.pieceText, styles.pieceSlotText]}>{pieces[index]}</Text>
            </View>
          ) : (
            <TouchableOpacity
              key={index}
              style={[styles.piece, wrongIndex === index && styles.pieceWrong]}
              onPress={() => tap(index)}
              accessibilityRole="button"
              accessibilityLabel={pieces[index]}
            >
              <Text style={styles.pieceText}>{pieces[index]}</Text>
            </TouchableOpacity>
          )
        )}
      </View>
      {done && (
        <View style={styles.result}>
          <Text style={styles.resultText}>
            {mistakes === 0 ? 'Perfect!' : `Done, with ${mistakes} ${mistakes === 1 ? 'slip' : 'slips'}`}
          </Text>
          <TouchableOpacity onPress={restart} hitSlop={8} accessibilityRole="button" accessibilityLabel="Again">
            <View style={styles.again}>
              <Ionicons name="refresh" size={14} color={Colors.primary} />
              <Text style={styles.againText}>Again</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  hint: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  built: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  placeholder: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  builtText: {
    fontSize: 17,
    color: Colors.text,
  },
  builtDone: {
    color: Colors.success,
    fontWeight: '600',
  },
  slipOnce: {
    color: Colors.warning,
  },
  slipMore: {
    color: Colors.danger,
  },
  pieces: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  piece: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  pieceWrong: {
    borderColor: Colors.danger,
    backgroundColor: 'rgba(255, 107, 107, 0.12)',
  },
  pieceSlot: {
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
  },
  pieceSlotText: {
    opacity: 0,
  },
  pieceText: {
    fontSize: 15,
    color: Colors.text,
  },
  result: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  again: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  againText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
});
