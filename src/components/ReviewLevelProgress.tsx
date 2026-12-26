import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { cefrColor } from '../utils/cefr';
import { gainBarAt, hasKnown, levelsMoved, signedWords, type LanguageLevelRows, type LevelGainRow } from '../utils/reviewLevels';
import { SKILL_ICONS, SKILL_NAMES } from '../utils/skills';
import { CefrPill } from './CefrLevel';
import ReviewLevelGraphs from './ReviewLevelGraphs';
import { Text } from './Text';

/** When the bars start moving, after the screen has come in, and how long they take (ms) */
const START_MS = 400;
const MOVE_MS = 1100;

/** A level bar that slides from where the skill was before the review to where it is now */
function GainBar({ row }: { row: LevelGainRow }) {
  const moved = levelsMoved(row);
  const before = row.before.fraction;
  const after = row.after.fraction;
  const oldColor = cefrColor(row.before.level);
  const newColor = cefrColor(row.after.level);
  const segColor = moved < 0 || (moved === 0 && after < before) ? Colors.danger : Colors.success;
  const t = useSharedValue(0);
  React.useEffect(() => {
    t.value = withDelay(START_MS, withTiming(1, { duration: MOVE_MS, easing: Easing.inOut(Easing.cubic) }));
  }, [t]);
  const baseStyle = useAnimatedStyle(() => {
    const at = gainBarAt(before, after, moved, t.value);
    return { width: `${at.base * 100}%`, backgroundColor: at.newLevel ? newColor : oldColor };
  });
  const segStyle = useAnimatedStyle(() => {
    const at = gainBarAt(before, after, moved, t.value);
    return { left: `${at.base * 100}%`, width: `${at.seg * 100}%`, backgroundColor: segColor };
  });
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, baseStyle]} />
      <Animated.View style={[styles.fill, segStyle]} />
    </View>
  );
}

/** The level shown in the pill: it turns to the new level halfway, when the bar has filled up */
function useShownLevel(row: LevelGainRow) {
  const moved = levelsMoved(row);
  const [shown, setShown] = React.useState(moved > 0 ? row.before.level : row.after.level);
  React.useEffect(() => {
    if (moved <= 0) return;
    const timer = setTimeout(() => setShown(row.after.level), START_MS + MOVE_MS / 2);
    return () => clearTimeout(timer);
  }, [moved, row.after.level]);
  return shown;
}

function SkillRow({ row, wordsOnly }: { row: LevelGainRow; wordsOnly?: boolean }) {
  const moved = levelsMoved(row);
  const shown = useShownLevel(row);
  const name = SKILL_NAMES[row.skill as keyof typeof SKILL_NAMES];
  const leveled = moved > 0 && shown === row.after.level;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${name} ${row.before.level === row.after.level ? row.after.level : `${row.before.level} to ${row.after.level}`}, ${signedWords(row.words)} words`}
    >
      <Ionicons name={SKILL_ICONS[row.skill as keyof typeof SKILL_ICONS] as any} size={14} color={Colors.primaryLight} />
      <Text style={[styles.skillName, leveled && { color: cefrColor(row.after.level), fontWeight: '700' }]} numberOfLines={1}>
        {leveled ? `${name} ↑` : name}
      </Text>
      {wordsOnly ? <View style={styles.spacer} /> : <CefrPill level={shown} small />}
      {!wordsOnly && <GainBar row={row} />}
      <Text style={[styles.chip, row.points < 0 && styles.chipLost, row.points === 0 && styles.chipNone]}>{signedWords(row.words)}</Text>
    </View>
  );
}

/** The language line: flag, name, the language's average level pill and bar, and its words gained */
function LanguageRow({ gain, wordsOnly }: { gain: LanguageLevelRows; wordsOnly?: boolean }) {
  const shown = useShownLevel(gain.average);
  const name = getLanguageNameFromCode(gain.language) ?? gain.language;
  const { before, after } = gain.average;
  const label = before.level === after.level ? after.level : `${before.level} to ${after.level}`;
  return (
    <View style={styles.languageRow} accessible accessibilityLabel={wordsOnly ? `${name}, ${signedWords(gain.words)} words` : `${name}, average ${label}, ${signedWords(gain.words)} words`}>
      <Text style={styles.flag}>{getFlagForLanguage(gain.language)}</Text>
      <Text style={styles.languageName}>{name}</Text>
      {wordsOnly ? <View style={styles.spacer} /> : <CefrPill level={shown} small />}
      {!wordsOnly && <GainBar row={gain.average} />}
      <Text style={[styles.chip, gain.points < 0 && styles.chipLost, gain.points === 0 && styles.chipNone]}>{signedWords(gain.words)}</Text>
    </View>
  );
}

/**
 * Review done: each language of the review with its quizzed skills' levels and the average, moving from
 * before to now, as growth graphs (LYR-432). Past reviews that didn't keep their words have the bars instead.
 * `wordsOnly` is for past reviews saved before their levels were kept (LYR-122): just the words gained.
 */
export default function ReviewLevelProgress({ gains, wordsOnly, until }: { gains: LanguageLevelRows[]; wordsOnly?: boolean; /** When a past review ended */ until?: number }) {
  if (!gains.length) return null;
  if (!wordsOnly && hasKnown(gains)) return <ReviewLevelGraphs gains={gains} until={until} />;
  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Text style={styles.title}>Level progress</Text>
        <Text style={styles.subtitle} numberOfLines={1}>{wordsOnly ? 'words gained in each skill' : 'words gained in the skills this review quizzed'}</Text>
      </View>
      {gains.map((g) => (
        <View key={g.language} style={styles.language}>
          <LanguageRow gain={g} wordsOnly={wordsOnly} />
          {g.skills.map((row) => (
            <SkillRow key={row.skill} row={row} wordsOnly={wordsOnly} />
          ))}
        </View>
      ))}
      {wordsOnly && <Text style={styles.note}>This review was saved before levels were kept, so only the words gained are shown.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 14, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { fontSize: 13, fontWeight: '700', color: Colors.text },
  subtitle: { flexShrink: 1, fontSize: 12, color: Colors.textMuted },
  language: { gap: 7 },
  languageRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flag: { fontSize: 17, width: 22 },
  languageName: { flexShrink: 0, minWidth: 80, fontSize: 15, fontWeight: '700', color: Colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 },
  skillName: { width: 84, fontSize: 13, color: Colors.textSecondary },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  chip: { minWidth: 44, fontSize: 12, fontWeight: '700', textAlign: 'center', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden', color: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.15)' },
  spacer: { flex: 1 },
  note: { fontSize: 12, color: Colors.textMuted },
  chipLost: { color: Colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.15)' },
  chipNone: { color: Colors.textSecondary, backgroundColor: 'rgba(160, 160, 184, 0.12)' },
});
