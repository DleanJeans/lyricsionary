import { LEARN_MODE_LABELS } from '../utils/quizBadge';
import React, { useEffect, useRef, useState } from 'react';
import { TabSwitch } from './TabSwitch';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, ui, Opacity } from '../constants/theme';
import type { WordProgress } from '../hooks/useWordProgress';
import { Text } from './Text';
import { learnModeIcon } from '../utils/learnModeIcon';
import { useNavigation } from '@react-navigation/native';
import { useLiveTexts } from '../hooks/useLiveTexts';
import { readerId } from '../utils/lastTexts';
import { TEXT_KIND_ICONS, TEXT_KIND_LABELS } from '../utils/textKinds';
import type { TextKind } from '../types';
import OpenedLately from './OpenedLately';
import { GLASS_ICON } from '../utils/glassHeader';

interface LearnActionBarProps {
  lineCount: number;
  /** Known (saved or ignored) words out of the song's words, shown as text and a bar */
  wordProgress?: WordProgress;
  /** The song's flags and word count, on the right of the buttons */
  info?: React.ReactNode;
  /** While saved words to recall are blanked out in the lyrics: ends that and shows the full lyrics */
  onShowAllLyrics?: () => void;
  /** Goes to the line with the fewest new words left, when there is one */
  onNextLine?: () => void;
  /** While filling in the lyrics: shows only the lines with words answered wrong lately */
  trickyLinesOnly?: boolean;
  onToggleTrickyLines?: () => void;
  /** The word info takes the line count's place: the header above keeps the song's flags and word count */
  showInfo?: boolean;
  /** Line by line: which line shows, with arrows to step, in place of the word count */
  lineStep?: { index: number; count: number; onStep: (delta: 1 | -1) => void };
  /** Line by line: opens the line shown in Editor, to fix its lyrics or translations */
  onEditLine?: () => void;
}

/** An icon button that says what it does in a bubble under it when held */
function HoldTipButton({
  tip,
  onPress,
  style,
  children,
}: {
  tip: string;
  onPress: () => void;
  style?: React.ComponentProps<typeof TouchableOpacity>['style'];
  children: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const show = () => {
    setShown(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), 2000);
  };
  return (
    <View>
      <TouchableOpacity
        onPress={onPress}
        onLongPress={show}
        delayLongPress={350}
        hitSlop={8}
        style={style}
        accessibilityRole="button"
        accessibilityLabel={tip}
      >
        {children}
      </TouchableOpacity>
      {shown && (
        // A wide box so the tip isn't squeezed to the icon's width
        <View style={styles.tipBox} pointerEvents="none">
          <View style={styles.tip}>
            <View style={styles.tipArrow} />
            <Text style={styles.tipText} numberOfLines={1}>
              {tip}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

export type LearnMode = 'song' | 'quiz' | 'write';
const MODE_LABELS: Record<LearnMode, string> = LEARN_MODE_LABELS;
const MODE_ICONS: Record<LearnMode, keyof typeof Ionicons.glyphMap> = { song: 'musical-notes-outline', quiz: 'school-outline', write: 'create-outline' };

/**
 * The Song | Quiz | Write switch, under the song's names (Write: practice writing your own sentences). Its first
 * segment is the text opened last (LYR-494): a book or snippet opens in the reader, which shows this switch too
 */
export function LearnModeSwitch({ mode, onModeChange, reading, quizBadge = 0, quizTotal, disabledModes = [], short = false, noSongOpen = false, glass = false }: { mode: LearnMode; onModeChange: (mode: LearnMode) => void; /** On the reader: what it shows, its segment picked */ reading?: TextKind; quizBadge?: number; quizTotal?: number; disabledModes?: LearnMode[]; short?: boolean; /** Song is off only because no song is open (no review): no lock */ noSongOpen?: boolean; /** On a piece of Liquid Glass (LYR-566) */ glass?: boolean }) {
  const navigation = useNavigation<any>();
  const texts = useLiveTexts();
  const last = texts[0];
  const kind = reading ?? last?.kind ?? 'song';
  return (
    <TabSwitch
      selected={mode}
      onSelect={(next) => {
        if (next === 'song' && !reading && kind !== 'song') navigation.navigate('Read', { bookId: readerId(last) });
        else onModeChange(next);
      }}
      short={short}
      glass={glass}
      options={(['song', 'quiz', 'write'] as const).map((m) => {
        const text = m === 'song';
        // A song's rules only: a book or snippet is never locked or missing
        const disabled = disabledModes.includes(m) && !(text && kind !== 'song');
        const label = text ? TEXT_KIND_LABELS[kind] : MODE_LABELS[m];
        return {
          key: m,
          shortcut: { song: '1', quiz: '2', write: '3' }[m],
          label,
          icon: learnModeIcon(m, text ? TEXT_KIND_ICONS[kind] : MODE_ICONS[m], disabled, noSongOpen),
          badge: m === 'quiz' ? quizBadge : 0,
          badgeTotal: m === 'quiz' ? quizTotal : undefined,
          disabled,
          accessibilityLabel: m === 'quiz' && quizBadge > 0 ? `Review mode, ${quizBadge}${quizTotal ? ` of ${quizTotal}` : ''} to review` : `${label} mode`,
          trailing: text && texts.length > 0 ? <OpenedLately texts={texts} color={glass ? GLASS_ICON : undefined} /> : undefined,
        };
      })}
    />
  );
}

export default function LearnActionBar({
  lineCount,
  wordProgress,
  info,
  onShowAllLyrics,
  onNextLine,
  trickyLinesOnly = false,
  onToggleTrickyLines,
  showInfo = false,
  lineStep,
  onEditLine,
}: LearnActionBarProps) {
  return (
    <View style={styles.actionBar}>
      <View style={styles.buttons}>
        {onNextLine && (
          <HoldTipButton tip="Jump to the next line to learn" onPress={onNextLine} style={styles.chip}>
            <Ionicons name="flag-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.chipText}>Next</Text>
          </HoldTipButton>
        )}
        {onToggleTrickyLines && (
          <TouchableOpacity
            style={[styles.quizButton, trickyLinesOnly && styles.trickyOn]}
            onPress={onToggleTrickyLines}
            accessibilityRole="button"
            accessibilityLabel={trickyLinesOnly ? 'Show every line' : 'Only lines with tricky words'}
          >
            <Ionicons name="alert-circle-outline" size={16} color={trickyLinesOnly ? Colors.white : Colors.warning} />
          </TouchableOpacity>
        )}
        {onShowAllLyrics && (
          <TouchableOpacity style={styles.quizButton} onPress={onShowAllLyrics} accessibilityRole="button">
            <Ionicons name="eye-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.quizButtonText}>Show all</Text>
          </TouchableOpacity>
        )}
      </View>
      {lineStep ? (
        // Line by line: the line stepper takes the word count's place, so it needs no row of its own
        <View style={styles.lineStep}>
          {onEditLine && (
            <TouchableOpacity
              onPress={onEditLine}
              hitSlop={8}
              style={[styles.lineStepButton, styles.editLineButton]}
              accessibilityRole="button"
              accessibilityLabel="Edit this line in Editor"
            >
              <Ionicons name="create-outline" size={18} color={Colors.primaryLight} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => lineStep.onStep(-1)}
            disabled={lineStep.index <= 0}
            hitSlop={8}
            style={[styles.lineStepButton, lineStep.index <= 0 && styles.lineStepButtonOff]}
            accessibilityRole="button"
            accessibilityLabel="Previous line"
          >
            <Ionicons name="chevron-back" size={18} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.lineStepText} accessibilityLabel={`Line ${lineStep.index + 1} of ${lineStep.count}`}>
            {`${lineStep.index + 1}/${lineStep.count}`}
          </Text>
          <TouchableOpacity
            onPress={() => lineStep.onStep(1)}
            disabled={lineStep.index >= lineStep.count - 1}
            hitSlop={8}
            style={[styles.lineStepButton, lineStep.index >= lineStep.count - 1 && styles.lineStepButtonOff]}
            accessibilityRole="button"
            accessibilityLabel="Next line"
          >
            <Ionicons name="chevron-forward" size={18} color={Colors.text} />
          </TouchableOpacity>
        </View>
      ) : info && showInfo && !onShowAllLyrics ? (
        <View style={styles.infoSlot}>{info}</View>
      ) : (
      /* Beside the Show all button there's no room for one line, so the line count goes under the words */
      <Text style={[styles.lineCounter, onShowAllLyrics && styles.lineCounterStacked]} numberOfLines={onShowAllLyrics ? 2 : 1}>
        {/* The word count sits in the header, beside the flags, when the info shows */}
        {showInfo && !onShowAllLyrics ? '' : `${lineCount} lines`}
      </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  trickyOn: {
    backgroundColor: Colors.warning,
    borderColor: Colors.warning,
  },
  // The app's filter chip (LYR-183)
  chip: ui.chip,
  chipText: ui.chipText,
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    // Lets a held button's tip show over the lyrics below
    zIndex: 10,
  },
  tipBox: {
    position: 'absolute',
    top: '100%',
    left: -8,
    width: 260,
    marginTop: 8,
    alignItems: 'flex-start',
  },
  tip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: Colors.text,
    elevation: 6,
  },
  tipArrow: {
    position: 'absolute',
    top: -5,
    left: 14,
    width: 10,
    height: 10,
    backgroundColor: Colors.text,
    transform: [{ rotate: '45deg' }],
  },
  tipText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.background,
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // As tall with no button as with one, so the bar doesn't jump
    minHeight: 32,
  },
  // Filter chip shape, icon or icon with label
  quizButton: { ...ui.chip, minWidth: 32, paddingHorizontal: 10, gap: 4, justifyContent: 'center' },
  quizButtonText: ui.chipText,
  lineCounter: {
    flexShrink: 1,
    marginLeft: 12,
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  infoSlot: { flexShrink: 1, marginLeft: 8, alignItems: 'flex-end' },
  lineStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
  },
  lineStepButton: ui.iconRound,
  // Set apart from the arrows, as it acts on the line rather than moving between lines
  editLineButton: {
    marginRight: 4,
  },
  lineStepButtonOff: {
    opacity: Opacity.disabled,
  },
  lineStepText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  lineCounterStacked: {
    textAlign: 'right',
    fontSize: 12,
  },
});
