import React, { useState } from 'react';
import { Platform, StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { HalfFill, useFilling } from './SkillFill';
import { barTapValue, pillColumnWidth, pillRoom, type MeaningBar } from '../utils/meaningBars';
import { scoreLevel, type SkillSetting } from '../utils/skills';
import type { SavedMeaning, SuggestedMeaning, SuggestionList } from '../utils/wordMeanings';
import { useBarUndos, type Undo } from './barUndo';
import MarqueeRow from './MarqueeRow';
import WordTypeGroups from './WordTypeGroups';

/** A meaning's row or chip coming or going (LYR-564). Not the ones there when the word opens, or when another one does */
const ANIMATE = {
  entering: FadeIn.duration(220),
  layout: LinearTransition.duration(220),
  // Not on web, where the copy that fades out moves the page's scroll
  ...(Platform.OS === 'web' ? {} : { exiting: FadeOut.duration(160) }),
};

/** A half of a meaning's bar, running to its new value when set (LYR-639) */
function MeaningFill({ points, half, style }: { points: number; half: 0 | 1; style: StyleProp<ViewStyle> }) {
  return <HalfFill points={useFilling(points)} half={half} style={style} />;
}

/** A pill's height */
const PILL_HEIGHT = 36;

interface WordMeaningsProps {
  saved: SavedMeaning[];
  suggested: SuggestedMeaning[];
  /** Whether those show: in full, behind a line that opens them, or not, as the open context card has them (LYR-629) */
  list: SuggestionList;
  /** The meaning picked: a saved one's contexts, or the unsaved sentence using a Wiktionary one, are outlined */
  selectedKey?: string;
  onSelect: (key: string | undefined) => void;
  /** Each saved meaning's Meaning bar (LYR-424). A meaning with none isn't saved yet and shows `unsavedPoints` */
  bars: Record<string, MeaningBar>;
  unsavedPoints?: number;
  /** A tapped bar: sets that meaning's Meaning (saving it first when needed) and gives back its undo */
  onSetMeaning: (key: string, value: SkillSetting) => Promise<Undo | undefined>;
  /** Whose bars these are, so their Undos stay with the word */
  scope: string;
}

/**
 * Word Details' Meanings: a solid pill for each meaning the contexts use (tap to highlight those
 * contexts) beside its Meaning bar (tap a half to set it),
 * and dashed pills for Wiktionary meanings no context uses yet (tap to jump to an unsaved sentence
 * using it, when there is one; nothing is saved). While a context card is open those are in the card instead
 */
export default function WordMeanings({ saved, suggested, list, selectedKey, onSelect, bars, unsavedPoints = 0, onSetMeaning, scope }: WordMeaningsProps) {
  const undos = useBarUndos(`meanings ${scope}`);
  // The rows' width and each pill's own, which size the pills' column
  const [rowWidth, setRowWidth] = useState(0);
  const [pillWidths, setPillWidths] = useState<Record<string, number>>({});
  const [listOpen, setListOpen] = useState(false);
  const listed = list !== 'hidden' && suggested.length > 0;
  if (saved.length === 0 && !listed) return null;
  const more = `${suggested.length} ${saved.length > 0 ? 'more ' : ''}on Wiktionary`;
  const toggleList = () => {
    setListOpen(!listOpen);
    // A sentence outlined by one of these meanings, which are about to be out of sight
    if (listOpen && selectedKey && suggested.some((m) => m.key === selectedKey)) onSelect(undefined);
  };
  const nameWidth = pillColumnWidth(saved.flatMap((m) => pillWidths[m.key] || []), rowWidth);
  const nameStyle = [styles.name, nameWidth !== undefined && { width: nameWidth }];
  return (
    <LayoutAnimationConfig skipEntering skipExiting>
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.label}>Meanings</Text>
        {listed && list === 'full' && <Text style={styles.hint}>dashed = from Wiktionary</Text>}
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
          {saved.map((meaning, row) => {
            const selected = meaning.key === selectedKey;
            const points = bars[meaning.key]?.points ?? unsavedPoints;
            const color = getMasteryLevelColor(scoreLevel(points));
            const undo = undos.undo(meaning.key);
            // Too wide for the column even at its widest: the word rolls inside a pill that fills it
            const rolls = nameWidth !== undefined && pillRoom(pillWidths[meaning.key] ?? 0) > nameWidth;
            return (
              // Kept by place, so a meaning being typed changes its row's words rather than swapping rows
              <Animated.View key={row} {...ANIMATE}>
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
                        onPress={() => void undos.set(meaning.key, () => onSetMeaning(meaning.key, to))}
                        accessibilityRole="button"
                        accessibilityLabel={`Set Meaning of “${meaning.text}” to ${to}%`}
                      >
                        <View style={styles.track}>
                          <MeaningFill points={points} half={half === 1 ? 0 : 1} style={[styles.fill, { backgroundColor: color }]} />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {/* The score, which is the Undo button for a moment after a tap */}
                {undo ? (
                  <TouchableOpacity
                    style={[styles.value, styles.undoButton]}
                    onPress={undo}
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
              </Animated.View>
            );
          })}
        </View>
      )}
      {listed && list === 'line' && (
        <TouchableOpacity
          style={styles.more}
          onPress={toggleList}
          accessibilityRole="button"
          accessibilityLabel={more}
          accessibilityState={{ expanded: listOpen }}
        >
          <Ionicons name="book-outline" size={15} color={Colors.primaryLight} />
          <Text style={styles.moreText}>{more}</Text>
          <Ionicons name={listOpen ? 'chevron-up' : 'chevron-down'} size={14} color={Colors.primaryLight} />
        </TouchableOpacity>
      )}
      {listed && (list === 'full' || listOpen) && (
        // The list comes and goes at once; only a meaning joining or leaving it fades
        <LayoutAnimationConfig skipEntering skipExiting>
        <WordTypeGroups items={suggested} chipHeight={PILL_HEIGHT}>
          {(meaning) => (
            <Animated.View key={meaning.key} style={styles.chip} {...ANIMATE}>
              {suggestion(meaning)}
            </Animated.View>
          )}
        </WordTypeGroups>
        </LayoutAnimationConfig>
      )}
    </View>
    </LayoutAnimationConfig>
  );

  function suggestion(meaning: SuggestedMeaning) {
    const label = <Text style={styles.dashedText}>{meaning.text}</Text>;
    if (!meaning.unsavedKey) {
      return (
        <View style={[styles.pill, styles.dashed]} accessibilityLabel={`Wiktionary meaning: ${meaning.text}`}>
          {label}
        </View>
      );
    }
    // An unsaved sentence below uses it: tapping scrolls there and outlines it
    const selected = meaning.key === selectedKey;
    return (
      <TouchableOpacity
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
  }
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
  rows: { gap: 2 },
  more: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 40 },
  moreText: { fontSize: 14, color: Colors.primaryLight },
  measure: { height: 0, overflow: 'hidden' },
  measureRoom: { width: 2000, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Its width until the pills are measured
  name: { width: '36%', alignItems: 'flex-start' },
  pillRolls: { alignSelf: 'stretch' },
  roll: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  // Pulled down to sit just above the bars, which have room above them for a thumb
  scale: { marginBottom: -16 },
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
  chip: { maxWidth: '100%' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: PILL_HEIGHT,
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
});
