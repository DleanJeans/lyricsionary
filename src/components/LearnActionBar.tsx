import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import type { WordProgress } from '../hooks/useWordProgress';
import { Text } from './Text';

interface LearnActionBarProps {
  fontSize: number;
  lineCount: number;
  /** Known (saved or ignored) words out of the song's words, shown as text and a bar */
  wordProgress?: WordProgress;
  /** The song's flags and word count, on the right of the buttons */
  info?: React.ReactNode;
  onDecreaseFontSize: () => void;
  onIncreaseFontSize: () => void;
  /** While saved words to recall are blanked out in the lyrics: ends that and shows the full lyrics */
  onShowAllLyrics?: () => void;
  /** Goes to the line with the fewest new words left, when there is one */
  onNextLine?: () => void;
  /** While filling in the lyrics: shows only the lines with words answered wrong lately */
  trickyLinesOnly?: boolean;
  onToggleTrickyLines?: () => void;
  /** One line at a time, in bigger text */
  lineByLine?: boolean;
  onToggleLineByLine?: () => void;
  /** Line by line: which line shows, with arrows to step, in place of the word count */
  lineStep?: { index: number; count: number; onStep: (delta: 1 | -1) => void };
  /** Line by line: opens the line shown in Editor, to fix its lyrics or translations */
  onEditLine?: () => void;
}

function SmallStepButton({ icon, label, onPress, disabled }: { icon: 'add' | 'remove'; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [styles.stepButton, pressed && styles.stepButtonPressed, disabled && styles.stepButtonDisabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Ionicons name={icon} size={16} color={Colors.textSecondary} />
    </Pressable>
  );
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
const MODE_LABELS: Record<LearnMode, string> = { song: 'Song', quiz: 'Quiz', write: 'Write' };
const MODE_ICONS: Record<LearnMode, keyof typeof Ionicons.glyphMap> = { song: 'musical-notes-outline', quiz: 'school-outline', write: 'create-outline' };

/** The Song | Quiz | Write switch, under the song's names (Write: practice writing your own sentences) */
export function LearnModeSwitch({ mode, onModeChange, quizBadge = 0, disabledModes = [] }: { mode: LearnMode; onModeChange: (mode: LearnMode) => void; quizBadge?: number; disabledModes?: LearnMode[] }) {
  return (
    <View style={styles.modeSwitch} accessibilityRole="tablist">
      {(['song', 'quiz', 'write'] as const).map((m) => {
        const on = m === mode;
        const off = disabledModes.includes(m);
        return (
          <TouchableOpacity
            key={m}
            style={[styles.modeOption, on && !off && styles.modeOptionOn, off && styles.modeOptionOff]}
            onPress={() => onModeChange(m)}
            disabled={off}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityState={{ selected: on && !off, disabled: off }}
            accessibilityLabel={m === 'quiz' && quizBadge > 0 ? `Quiz mode, ${quizBadge} to review` : `${MODE_LABELS[m]} mode`}
          >
            <Ionicons name={MODE_ICONS[m]} size={14} color={on ? Colors.white : Colors.textSecondary} />
            <Text style={[styles.modeText, on && styles.modeTextOn]}>{MODE_LABELS[m]}</Text>
            {m === 'quiz' && quizBadge > 0 ? (
              <View style={[styles.modeBadge, on && styles.modeBadgeOn]}>
                <Text style={[styles.modeBadgeText, on && styles.modeTextOn]}>{quizBadge}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function LearnActionBar({
  fontSize,
  lineCount,
  wordProgress,
  info,
  onDecreaseFontSize,
  onIncreaseFontSize,
  onShowAllLyrics,
  onNextLine,
  trickyLinesOnly = false,
  onToggleTrickyLines,
  lineByLine = false,
  onToggleLineByLine,
  lineStep,
  onEditLine,
}: LearnActionBarProps) {
  const canDecrease = fontSize > 12;
  const canIncrease = fontSize < 32;
  const [fontOpen, setFontOpen] = useState(false);
  const fontTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (fontTimer.current) clearTimeout(fontTimer.current);
  }, []);
  // Folds the −/+ away 3 seconds after the last tap
  const keepFontOpen = () => {
    if (fontTimer.current) clearTimeout(fontTimer.current);
    fontTimer.current = setTimeout(() => setFontOpen(false), 3000);
  };
  const toggleFont = () => {
    if (fontOpen) {
      if (fontTimer.current) clearTimeout(fontTimer.current);
      setFontOpen(false);
    } else {
      setFontOpen(true);
      keepFontOpen();
    }
  };
  const stepFont = (step: () => void) => {
    step();
    keepFontOpen();
  };

  return (
    <View style={styles.actionBar}>
      <View style={styles.fontSizeControl}>
        {/* Font size rests as a small Aa pill; tapping it shows −/+ for a few seconds */}
        <View style={[styles.fontPill, fontOpen && styles.fontPillOpen]}>
          <TouchableOpacity
            onPress={toggleFont}
            hitSlop={6}
            style={styles.fontPillToggle}
            accessibilityRole="button"
            accessibilityLabel={fontOpen ? 'Hide text size buttons' : `Text size ${fontSize}`}
          >
            <Text style={styles.fontPillAa}>Aa</Text>
            {!fontOpen && <Text style={styles.fontSizeText}>{fontSize}</Text>}
          </TouchableOpacity>
          {fontOpen && (
            <>
              <SmallStepButton icon="remove" label="Decrease text size" onPress={() => stepFont(onDecreaseFontSize)} disabled={!canDecrease} />
              <Text style={styles.fontSizeText}>{fontSize}</Text>
              <SmallStepButton icon="add" label="Increase text size" onPress={() => stepFont(onIncreaseFontSize)} disabled={!canIncrease} />
            </>
          )}
        </View>
        {!fontOpen && onNextLine && (
          <HoldTipButton tip="Jump to the next line to learn" onPress={onNextLine} style={styles.chip}>
            <Ionicons name="flag-outline" size={14} color={Colors.primaryLight} />
            <Text style={styles.chipText}>Next</Text>
          </HoldTipButton>
        )}
        {!fontOpen && onToggleLineByLine && (
          <HoldTipButton
            tip={lineByLine ? 'Show every line' : 'One line at a time, bigger'}
            onPress={onToggleLineByLine}
            style={[styles.chip, lineByLine && styles.chipOn]}
          >
            <Ionicons name="reader-outline" size={14} color={lineByLine ? Colors.white : Colors.primaryLight} />
            <Text style={[styles.chipText, lineByLine && styles.chipTextOn]}>1 by 1</Text>
          </HoldTipButton>
        )}
        {!fontOpen && onToggleTrickyLines && (
          <TouchableOpacity
            style={[styles.quizButton, trickyLinesOnly && styles.trickyOn]}
            onPress={onToggleTrickyLines}
            accessibilityRole="button"
            accessibilityLabel={trickyLinesOnly ? 'Show every line' : 'Only lines with tricky words'}
          >
            <Ionicons name="alert-circle-outline" size={16} color={trickyLinesOnly ? Colors.white : Colors.warning} />
          </TouchableOpacity>
        )}
        {!fontOpen && onShowAllLyrics && (
          <TouchableOpacity style={styles.quizButton} onPress={onShowAllLyrics} accessibilityRole="button">
            <Ionicons name="eye-outline" size={16} color={Colors.primary} />
            <Text style={styles.quizButtonText}>Show all</Text>
          </TouchableOpacity>
        )}
      </View>
      {lineStep && !fontOpen ? (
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
      ) : info && onToggleLineByLine && !onShowAllLyrics ? (
        <View style={styles.infoSlot}>{info}</View>
      ) : (
      /* Beside the Show all button there's no room for one line, so the line count goes under the words */
      <Text style={[styles.lineCounter, onShowAllLyrics && styles.lineCounterStacked]} numberOfLines={onShowAllLyrics ? 2 : 1}>
        {/* With the line by line button there's no room for the line count beside the words; line by line counts the lines */}
        {/* The word count sits in the header, beside the flags */}
        {onToggleLineByLine && !onShowAllLyrics ? '' : `${lineCount} lines`}
      </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  modeSwitch: {
    flexDirection: 'row',
    height: 30,
    padding: 2,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  modeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    borderRadius: 13,
  },
  modeOptionOn: { backgroundColor: Colors.primary },
  modeOptionOff: { opacity: 0.35 },
  modeText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  modeTextOn: { color: Colors.white },
  modeBadge: { minWidth: 18, paddingHorizontal: 4, borderRadius: 8, backgroundColor: 'rgba(162,155,254,0.18)', alignItems: 'center' },
  modeBadgeOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  modeBadgeText: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
  trickyOn: {
    backgroundColor: Colors.warning,
    borderColor: Colors.warning,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipOn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    color: Colors.primaryLight,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextOn: {
    color: Colors.white,
  },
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
  fontSizeControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fontPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  fontPillOpen: {
    paddingHorizontal: 4,
    paddingLeft: 10,
    borderColor: Colors.primary,
  },
  fontPillToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  fontPillAa: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  stepButton: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  stepButtonPressed: {
    opacity: 0.6,
  },
  stepButtonDisabled: {
    opacity: 0.35,
  },
  quizButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    minWidth: 36,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  quizButtonText: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  fontSizeText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
    minWidth: 18,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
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
  lineStepButton: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  // Set apart from the arrows, as it acts on the line rather than moving between lines
  editLineButton: {
    marginRight: 4,
  },
  lineStepButtonOff: {
    opacity: 0.35,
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
