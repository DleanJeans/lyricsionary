import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { barTapValue, pillColumnWidth, pillRoom, type MeaningBar } from '../utils/meaningBars';
import { scoreLevel, type SkillSetting } from '../utils/skills';
import type { SavedMeaning, SuggestedMeaning } from '../utils/wordMeanings';
import MarqueeRow from './MarqueeRow';

/** How long a set bar offers Undo */
const UNDO_MS = 5000;

const SHORT_TYPES: Record<string, string> = {
  noun: 'n.',
  verb: 'v.',
  adjective: 'adj.',
  adverb: 'adv.',
  pronoun: 'pron.',
  preposition: 'prep.',
  conjunction: 'conj.',
  determiner: 'det.',
  interjection: 'interj.',
  numeral: 'num.',
  particle: 'part.',
  phrase: 'phr.',
};

interface WordMeaningsProps {
  saved: SavedMeaning[];
  suggested: SuggestedMeaning[];
  /** The meaning picked: a saved one's contexts, or the unsaved sentence using a Wiktionary one, are outlined */
  selectedKey?: string;
  onSelect: (key: string | undefined) => void;
  /** Each saved meaning's Meaning bar (LYR-424). A meaning with none isn't saved yet and shows `unsavedPoints` */
  bars: Record<string, MeaningBar>;
  unsavedPoints?: number;
  /** A tapped bar: sets that meaning's Meaning (saving it first when needed) and gives back its undo */
  onSetMeaning: (key: string, value: SkillSetting) => Promise<(() => void) | undefined>;
}

/**
 * Word Details' Meanings: a solid pill for each meaning the contexts use (tap to highlight those
 * contexts) beside its Meaning bar (tap a half to set it),
 * and dashed pills for Wiktionary meanings no context uses yet (tap to jump to an unsaved sentence
 * using it, when there is one; nothing is saved)
 */
export default function WordMeanings({ saved, suggested, selectedKey, onSelect, bars, unsavedPoints = 0, onSetMeaning }: WordMeaningsProps) {
  // The bars just set, each with what brings it back, until its Undo runs out
  const [undos, setUndos] = useState<Record<string, () => void>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const dropUndo = (key: string) => {
    clearTimeout(timers.current[key]);
    delete timers.current[key];
    setUndos(({ [key]: _dropped, ...rest }) => rest);
  };
  const set = async (key: string, value: SkillSetting) => {
    const undo = await onSetMeaning(key, value);
    if (!undo) return;
    clearTimeout(timers.current[key]);
    // Set again before Undo ran out: Undo still goes back to before the first tap
    setUndos((current) => ({ ...current, [key]: current[key] ?? undo }));
    timers.current[key] = setTimeout(() => dropUndo(key), UNDO_MS);
  };
  // The rows' width and each pill's own, which size the pills' column
  const [rowWidth, setRowWidth] = useState(0);
  const [pillWidths, setPillWidths] = useState<Record<string, number>>({});
  if (saved.length === 0 && suggested.length === 0) return null;
  const nameWidth = pillColumnWidth(saved.flatMap((m) => pillWidths[m.key] || []), rowWidth);
  const nameStyle = [styles.name, nameWidth !== undefined && { width: nameWidth }];
  // A type only tells meanings apart when the word has more than one
  const showTypes = new Set(suggested.map((s) => s.partOfSpeech).filter(Boolean)).size > 1;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.label}>Meanings</Text>
        {suggested.length > 0 && <Text style={styles.hint}>dashed = from Wiktionary</Text>}
      </View>
      {saved.length > 0 && (
        <View style={styles.rows} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          {/* Unseen copies of the pills, wide open, to measure how wide each word needs */}
          <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
            <View style={styles.measureRoom}>
              {saved.map((meaning) => (
                <View
                  key={meaning.key}
                  style={[styles.pill, styles.solid]}
                  onLayout={(e) => {
                    const { width } = e.nativeEvent.layout;
                    setPillWidths((widths) => (widths[meaning.key] === width ? widths : { ...widths, [meaning.key]: width }));
                  }}
                >
                  <Text style={styles.solidText} numberOfLines={1}>
                    {meaning.text}
                  </Text>
                  <View style={styles.count}>
                    <Text style={styles.countText}>{meaning.count}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
          <View style={[styles.row, styles.scale]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={nameStyle} />
            <View style={styles.bar}>
              <Text style={styles.scaleText}>50%</Text>
              <Text style={styles.scaleText}>100%</Text>
            </View>
            <View style={styles.value} />
          </View>
          {saved.map((meaning) => {
            const selected = meaning.key === selectedKey;
            const points = bars[meaning.key]?.points ?? unsavedPoints;
            const color = getMasteryLevelColor(scoreLevel(points));
            const undo = undos[meaning.key];
            // Too wide for the column even at its widest: the word rolls inside a pill that fills it
            const rolls = nameWidth !== undefined && pillRoom(pillWidths[meaning.key] ?? 0) > nameWidth;
            return (
              <View key={meaning.key} style={styles.row}>
                <View style={nameStyle}>
                  <TouchableOpacity
                    style={[styles.pill, styles.solid, rolls && styles.pillRolls, selected && styles.selected]}
                    onPress={() => onSelect(selected ? undefined : meaning.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${meaning.text}, used in ${meaning.count} context${meaning.count === 1 ? '' : 's'}, Meaning ${points}%`}
                  >
                    {rolls ? (
                      // Taps go to the pill, not the rolling row
                      <View style={styles.roll} pointerEvents="none">
                        <MarqueeRow>
                          <Text style={styles.solidText}>{meaning.text}</Text>
                        </MarqueeRow>
                      </View>
                    ) : (
                      <Text style={styles.solidText} numberOfLines={1}>
                        {meaning.text}
                      </Text>
                    )}
                    <View style={styles.count}>
                      <Text style={styles.countText}>{meaning.count}</Text>
                    </View>
                  </TouchableOpacity>
                </View>
                <View style={styles.bar}>
                  {([1, 2] as const).map((half) => {
                    const to = barTapValue(points, half);
                    return (
                      <TouchableOpacity
                        key={half}
                        style={styles.half}
                        onPress={() => void set(meaning.key, to)}
                        accessibilityRole="button"
                        accessibilityLabel={`Set Meaning of “${meaning.text}” to ${to}%`}
                      >
                        <View style={styles.track}>
                          <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, points * 2 - (half - 1) * 100))}%`, backgroundColor: color }]} />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {/* The score, which is the Undo button for a moment after a tap */}
                {undo ? (
                  <TouchableOpacity
                    style={[styles.value, styles.undoButton]}
                    onPress={() => {
                      dropUndo(meaning.key);
                      undo();
                    }}
                    hitSlop={5}
                    accessibilityRole="button"
                    accessibilityLabel={`Undo Meaning of “${meaning.text}”, now ${points}%`}
                  >
                    <Ionicons name="arrow-undo" size={14} color={Colors.text} />
                    <Text style={[styles.valueText, styles.undoValue]} numberOfLines={1} adjustsFontSizeToFit>{`${points}%`}</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.value, styles.valueText]} numberOfLines={1} adjustsFontSizeToFit>{`${points}%`}</Text>
                )}
              </View>
            );
          })}
        </View>
      )}
      {suggested.length > 0 && (
        <View style={styles.pills}>
          {suggested.map((meaning) => {
            const label = (
              <>
                <Text style={styles.dashedText} numberOfLines={1}>
                  {meaning.text}
                </Text>
                {showTypes && meaning.partOfSpeech && SHORT_TYPES[meaning.partOfSpeech] ? (
                  <Text style={styles.type}>{SHORT_TYPES[meaning.partOfSpeech]}</Text>
                ) : null}
              </>
            );
            if (!meaning.unsavedKey) {
              return (
                <View key={meaning.key} style={[styles.pill, styles.dashed]} accessibilityLabel={`Wiktionary meaning: ${meaning.text}`}>
                  {label}
                </View>
              );
            }
            // An unsaved sentence below uses it: tapping scrolls there and outlines it
            const selected = meaning.key === selectedKey;
            return (
              <TouchableOpacity
                key={meaning.key}
                style={[styles.pill, styles.dashed, styles.dashedTappable, selected && styles.dashedSelected]}
                onPress={() => onSelect(selected ? undefined : meaning.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Wiktionary meaning: ${meaning.text}. Show the unsaved sentence that uses it`}
              >
                {label}
                <Ionicons name="arrow-down" size={13} color={Colors.primaryLight} />
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  hint: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rows: { gap: 2 },
  measure: { height: 0, overflow: 'hidden' },
  measureRoom: { width: 2000, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Its width until the pills are measured
  name: { width: '36%', alignItems: 'flex-start' },
  pillRolls: { alignSelf: 'stretch' },
  roll: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  scale: { marginBottom: -2 },
  bar: { flex: 1, flexDirection: 'row', gap: 3 },
  scaleText: { flex: 1, textAlign: 'right', fontSize: 10, color: Colors.textMuted },
  // Taller than the track, so a thumb finds it
  half: { flex: 1, height: 44, justifyContent: 'center' },
  track: { height: 10, borderRadius: 5, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  value: { width: 36 },
  valueText: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right' },
  undoButton: {
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoValue: { fontSize: 11, color: Colors.text, textAlign: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  solid: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  selected: {
    borderColor: Colors.primaryLight,
    shadowColor: Colors.primaryLight,
    shadowOpacity: 0.6,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  solidText: {
    flexShrink: 1,
    color: Colors.white,
    fontSize: 14,
    fontWeight: '500',
  },
  count: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 9,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  dashed: {
    borderStyle: 'dashed',
    borderColor: Colors.textMuted,
  },
  dashedTappable: {
    borderColor: Colors.primaryLight,
  },
  dashedSelected: {
    borderStyle: 'solid',
    backgroundColor: 'rgba(162, 155, 254, 0.15)',
  },
  dashedText: {
    flexShrink: 1,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  type: {
    color: Colors.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
});
