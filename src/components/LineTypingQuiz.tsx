import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReplayKeys } from '../hooks/useReplayKeys';
import KeyHint from './KeyHint';
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View, Platform } from 'react-native';
import AccentKeys, { useInputCursor } from './AccentKeys';
import { closeQuizKeyboard, quizKeyboardType } from '../utils/quizKeyboard';
import BusyTouchable from './BusyTouchable';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { useAnswerTimer } from '../hooks/useAnswerTimer';
import { BelowMark } from './MoreBelowScroll';
import QuickBonusBar from './QuickBonusBar';
import { bonusLabel, lineBonusSkips } from '../utils/quickBonus';
import { easyLimit } from '../utils/skills';
import type { WordEntry } from '../types';
import { checkLineTyping, LINE_TYPE_IDS, type LineTypingMode, type LineTypingResult, type LineTypingSetup } from '../utils/lineTyping';
import { celebrationFor } from '../utils/celebration';
import { definitionInLine, SKILL_ICONS, SKILL_NAMES, skillType } from '../utils/skills';
import { lineQuickNote } from '../utils/wordQuiz';
import SwitchQuizButton from './SwitchQuizButton';
import { Text } from './Text';
import { useCountAhead } from './LevelStep';
import { LevelTrack } from './WordQuiz';
import { markTouched } from '../utils/inUse';

interface LineTypingQuizProps {
  line: string;
  mode: LineTypingMode;
  /** The song's language, for the prompt */
  language: string;
  translation?: string;
  /** "Song · Artist", shown under the line */
  songLabel?: string;
  setup: LineTypingSetup;
  /** Nothing is saved, e.g. a missed line asked again */
  practice?: boolean;
  /** Listen: whether the line can be played, null while that's being found out */
  canPlay?: boolean | null;
  playing?: boolean;
  onPlay?: () => void;
  /** Listen: asks it another way when the line can't be heard */
  onCantPlay?: () => void;
  /** Shown beside each missed word, e.g. "Again at the end" */
  missedNote?: string;
  onAnswered: (verdicts: { id: string; correct: boolean }[]) => void;
  /** Keeps what was typed and checked while the quiz is hidden, e.g. behind a Look Up page */
  restoreRef?: React.MutableRefObject<{ key: string; state: any } | null>;
  restoreKey?: string;
  /** Review: count down the time a quick answer has to skip ahead (LYR-406) */
  quickBonus?: boolean;
  /** Saved words that were in an earlier quiz's line this review: no Quick Bonus for them */
  seenIds?: string[];
}

/**
 * A whole line typed from hearing it or from its translation (lineTyping.ts), then each saved word
 * in it marked right or wrong with what it did to its skills and score
 */
export default function LineTypingQuiz({
  line,
  mode,
  language,
  translation,
  songLabel,
  setup,
  practice = false,
  quickBonus = false,
  seenIds,
  canPlay,
  playing = false,
  onPlay,
  onCantPlay,
  missedNote,
  onAnswered,
  restoreRef,
  restoreKey,
}: LineTypingQuizProps) {
  useCountAhead(language, !practice);
  const saved = restoreRef?.current && restoreRef.current.key === restoreKey ? restoreRef.current.state : null;
  const [typed, setTyped] = useState<string>(saved?.typed ?? '');
  // The line's box, for the special letter keys to type at its cursor
  const inputRef = useRef<TextInput>(null);
  const { cursor, onSelectionChange } = useInputCursor();
  const [result, setResult] = useState<LineTypingResult | null>(saved?.result ?? null);
  // Answered here and now, not brought back answered
  const live = useRef(!saved?.result);
  const celebrated = useRef<string | undefined>(undefined);
  // Each scored word as it was before the answer, where its rows start
  const [before, setBefore] = useState<Record<string, WordEntry> | null>(saved?.before ?? null);
  // Each word's note that being quick skipped it ahead (LYR-285)
  const [quick, setQuick] = useState<Record<string, string | undefined>>(saved?.quick ?? {});
  if (restoreRef && restoreKey) restoreRef.current = { key: restoreKey, state: { typed, result, before, quick } };
  const words = useStore((s) => s.words);
  const recordLineAnswer = useStore((s) => s.recordLineAnswer);

  // A line heard is ready once it has played to the end; where that isn't known, the answer isn't timed
  const [heard, setHeard] = useState(false);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (wasPlaying.current && !playing) setHeard(true);
    wasPlaying.current = playing;
  }, [playing]);
  const timer = useAnswerTimer({ waiting: mode === 'listen' && !heard, resumed: !!saved });
  // What a quick right line would skip ahead, over its saved words (LYR-406)
  const bonus = useMemo(() => {
    if (!quickBonus || practice || result) return undefined;
    const now = Date.now();
    return bonusLabel(
      setup.graded.flatMap((g) => {
        if (seenIds?.includes(g.entry.id)) return [];
        const word = words.find((w) => w.id === g.entry.id) ?? g.entry;
        return lineBonusSkips(word, LINE_TYPE_IDS[mode], now, definitionInLine(word.contexts, line));
      })
    );
  }, [quickBonus, practice, result, words, setup, mode, line, seenIds]);
  const changeTyped = (text: string) => {
    markTouched();
    // Writing stops the clock, deleting doesn't (LYR-406)
    if (text.trim() && text.length >= typed.length) timer.wrote();
    setTyped(text);
  };

  // The line plays once by itself when it can
  const played = useRef(!!saved);
  useEffect(() => {
    if (mode === 'listen' && canPlay && !played.current && !result) {
      played.current = true;
      onPlay?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPlay]);

  // Space plays a heard line again outside the box, also once answered
  const rootRef = useRef<View>(null);
  useReplayKeys(rootRef, mode === 'listen' ? 'main' : undefined, () => {
    if (canPlay) onPlay?.();
  });

  const [checking, setChecking] = useState<null | 'check' | 'giveUp'>(null);
  const check = (giveUp = false) => {
    if (checking || result || (!giveUp && !typed.trim())) return;
    closeQuizKeyboard();
    timer.end();
    setChecking(giveUp ? 'giveUp' : 'check');
    requestAnimationFrame(() => setTimeout(() => { runCheck(giveUp); setChecking(null); }, 0));
  };
  const runCheck = (giveUp: boolean) => {
    if (result || (!giveUp && !typed.trim())) return;
    const checked = checkLineTyping(line, giveUp ? '' : typed, setup.graded);
    const current = useStore.getState().words;
    setBefore(Object.fromEntries(setup.graded.map((g) => [g.entry.id, current.find((w) => w.id === g.entry.id) ?? g.entry])));
    setResult(checked);
    onAnswered(checked.verdicts);
    if (!practice) {
      const seconds = timer.seconds();
      const now = Date.now();
      setQuick(
        Object.fromEntries(
          checked.verdicts.map((v) => {
            const word = current.find((w) => w.id === v.id);
            return [v.id, word && !seenIds?.includes(v.id) ? lineQuickNote(word, LINE_TYPE_IDS[mode], v.correct, now, seconds, definitionInLine(word.contexts, line)) : undefined];
          })
        )
      );
      void recordLineAnswer(LINE_TYPE_IDS[mode], checked.verdicts.map((v) => (seenIds?.includes(v.id) ? { ...v, noQuickBonus: true } : v)), line, seconds === undefined ? {} : { seconds });
    }
  };

  const skills = skillType(LINE_TYPE_IDS[mode])?.skills ?? [];
  const languageName = getLanguageNameFromCode(language) ?? language;

  if (result && before) {
    const right = result.verdicts.filter((v) => v.correct).length;
    const all = right === result.verdicts.length;
    const verdictOf = new Map(result.verdicts.map((v) => [v.id, v.correct]));
    // One word at a time, however many the line took to 100%: the others just get their solid icon (LYR-430)
    celebrated.current ??= setup.graded.find(({ entry }) => {
      const now = words.find((w) => w.id === entry.id);
      return !!verdictOf.get(entry.id) && !!now && !!celebrationFor(before[entry.id] ?? entry, now);
    })?.entry.id;
    return (
      <View ref={rootRef} style={styles.container}>
        <View style={[styles.banner, all ? styles.bannerRight : right > 0 ? styles.bannerSome : styles.bannerWrong]}>
          <Ionicons
            name={all ? 'checkmark-circle-outline' : right > 0 ? 'remove-circle-outline' : 'close-circle-outline'}
            size={20}
            color={all ? Colors.success : right > 0 ? Colors.warning : Colors.danger}
          />
          <Text style={styles.bannerText}>
            <Text style={[styles.bannerText, styles.bold]}>{`${right} of ${result.verdicts.length}`}</Text>
            {` saved ${result.verdicts.length === 1 ? 'word' : 'words'} right`}
          </Text>
        </View>
        <MarkedLine line={line} result={result} setup={setup} />
        <Text style={styles.typedLine}>
          {'You typed: '}
          {result.dictation.typedWords.length ? (
            result.dictation.typedWords.map((w, i) => (
              <Text key={i} style={[styles.typedLine, w.extra && styles.typedExtra]}>
                {i > 0 ? ' ' : ''}
                {w.text}
              </Text>
            ))
          ) : (
            <Text style={[styles.typedLine, styles.muted]}>nothing</Text>
          )}
        </Text>
        {translation ? <Text style={styles.translation}>{translation}</Text> : null}
        {songLabel ? <Text style={styles.song}>{songLabel}</Text> : null}
        <View style={styles.divider} />
        {setup.graded.map(({ entry }, i) => {
          const correct = !!verdictOf.get(entry.id);
          const color = correct ? Colors.success : Colors.danger;
          const now = words.find((w) => w.id === entry.id) ?? entry;
          return (
            <View key={entry.id} style={styles.wordBlock}>
              <BelowMark />
              {i > 0 && <View style={[styles.divider, styles.softDivider]} />}
              <View style={styles.wordHeader}>
                <Ionicons name={correct ? 'checkmark-circle-outline' : 'close-circle-outline'} size={18} color={color} />
                <Text style={[styles.wordName, { color }]} numberOfLines={1}>{entry.word}</Text>
                {!correct && missedNote && !practice ? <Text style={styles.wordNote}>{missedNote}</Text> : null}
              </View>
              {practice ? null : <LevelTrack from={before[entry.id] ?? entry} entry={now} quick={quick[entry.id]} celebrate={correct && live.current && entry.id === celebrated.current} />}
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View ref={rootRef} style={styles.container}>
      <View style={styles.promptRow}>
        <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
        <Text style={styles.prompt}>{mode === 'listen' ? 'Type the line you hear' : `Type the line in ${languageName}`}</Text>
      </View>
      {mode === 'listen' ? (
        <BusyTouchable
          spinnerColor={Colors.white}
          style={styles.playRow}
          onPress={onPlay}
          disabled={!canPlay || !!checking}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Stop the line' : 'Play the line'}
        >
          <View style={[styles.playButton, !canPlay && styles.disabled]}>
            {canPlay === null ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Ionicons name={playing ? 'pause' : 'play'} size={24} color={Colors.white} />
            )}
          </View>
          <Text style={styles.playText}>
            {canPlay === null ? 'Finding the line…' : canPlay ? (playing ? 'Playing the line…' : 'Play the line') : "This line can't be played"}
          </Text>
          {canPlay && !typed.trim() ? <KeyHint label="Enter" /> : null}
        </BusyTouchable>
      ) : (
        <>
          <View style={styles.translationBox}>
            <Text style={styles.translationAsk}>{translation}</Text>
          </View>
          <View style={styles.slots} accessibilityLabel={`${setup.slots.length} words`}>
            {setup.slots.map((slot, i) => (
              <View key={i} style={[styles.slot, { width: Math.max(12, Math.min(64, slot.length * 7)) }, slot.scored && styles.slotScored]} />
            ))}
          </View>
        </>
      )}
      <View style={styles.tags}>
        {skills.map((skill) => (
          <View key={skill} style={styles.tag}>
            <Ionicons name={SKILL_ICONS[skill] as any} size={13} color={Colors.primaryLight} />
            <Text style={styles.tagText}>{SKILL_NAMES[skill]}</Text>
          </View>
        ))}
        <View style={[styles.tag, styles.tagWords]}>
          <Ionicons name="layers-outline" size={13} color={Colors.success} />
          <Text style={[styles.tagText, { color: Colors.success }]}>{`${setup.graded.length} saved ${setup.graded.length === 1 ? 'word' : 'words'}`}</Text>
        </View>
      </View>
      {songLabel ? <Text style={styles.song}>{songLabel}</Text> : null}
      <TextInput
        ref={inputRef}
        style={styles.input}
        value={typed}
        onChangeText={changeTyped}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={quizKeyboardType(language)}
        onSelectionChange={onSelectionChange}
        autoFocus={mode === 'translate'}
        blurOnSubmit
        onSubmitEditing={() => check()}
        // A heard line with nothing typed: Enter plays it again, and the box keeps the focus (LYR-648)
        onKeyPress={(e: any) => {
          if (Platform.OS !== 'web' || mode !== 'listen' || e.nativeEvent.key !== 'Enter' || typed.trim()) return;
          e.preventDefault();
          if (!e.nativeEvent.repeat && canPlay) onPlay?.();
        }}
        returnKeyType="done"
        placeholder="Type the whole line"
        placeholderTextColor={Colors.textMuted}
        accessibilityLabel="The line"
      />
      <AccentKeys language={language} value={typed} onChange={changeTyped} inputRef={inputRef} cursor={cursor} />
      {bonus ? <QuickBonusBar label={bonus} limit={easyLimit(LINE_TYPE_IDS[mode])} timer={timer} picks={false} /> : null}
      <View style={styles.buttons}>
        {mode === 'listen' ? (
          <BusyTouchable spinnerColor={Colors.primaryLight} style={[styles.button, styles.outline]} onPress={onPlay} disabled={!canPlay || !!checking} accessibilityRole="button" accessibilityLabel="Play the line again">
            <Ionicons name="refresh" size={16} color={Colors.primaryLight} />
            <Text style={styles.outlineText}>Replay</Text>
          </BusyTouchable>
        ) : (
          <TouchableOpacity style={[styles.button, styles.outline]} onPress={() => check(true)} disabled={!!checking} accessibilityRole="button" accessibilityLabel="Show the line">
            {checking === 'giveUp' ? <ActivityIndicator size="small" color={Colors.primaryLight} /> : <Text style={styles.outlineText}>I don't know</Text>}
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.button, styles.checkButton, (!typed.trim() || !!checking) && styles.disabled]}
          onPress={() => check()}
          disabled={!typed.trim() || !!checking}
          accessibilityRole="button"
          accessibilityLabel="Check the line"
        >
          {checking === 'check' ? <ActivityIndicator size="small" color={Colors.white} /> : <Text style={styles.checkText}>Check</Text>}
        </TouchableOpacity>
      </View>
      {mode === 'listen' && onCantPlay ? <SwitchQuizButton onPress={onCantPlay} /> : null}
    </View>
  );
}

/** The line with each scored word green or red, and other words typed wrong in a dim red */
function MarkedLine({ line, result, setup }: { line: string; result: LineTypingResult; setup: LineTypingSetup }) {
  type Mark = 'plain' | 'missed' | 'right' | 'wrong' | 'hyphen';
  const marks: Mark[] = new Array(line.length).fill('plain');
  for (const w of result.dictation.words) {
    if (w.mark !== 'missed') continue;
    for (let i = w.start; i < w.start + w.text.length && i < line.length; i++) marks[i] = 'missed';
  }
  const verdictOf = new Map(result.verdicts.map((v) => [v.id, v.correct]));
  for (const g of setup.graded) {
    const mark: Mark = verdictOf.get(g.entry.id) ? 'right' : 'wrong';
    for (const spot of g.spots) for (let i = spot.start; i < spot.end && i < line.length; i++) marks[i] = mark;
  }
  // The hyphens left out of words that still count (LYR-659)
  for (const w of result.dictation.words) {
    if (!w.noHyphen) continue;
    for (let i = w.start; i < w.start + w.text.length && i < line.length; i++) if (/[-\u2010\u2011]/.test(line[i])) marks[i] = 'hyphen';
  }
  const parts: { text: string; mark: Mark }[] = [];
  for (let i = 0; i < line.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.mark === marks[i]) last.text += line[i];
    else parts.push({ text: line[i], mark: marks[i] });
  }
  return (
    <Text style={styles.line}>
      {parts.map((p, i) => (
        <Text key={i} style={[styles.line, MARK_STYLES[p.mark]]}>
          {p.text}
        </Text>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  promptRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  flag: { fontSize: 16, lineHeight: 22 },
  prompt: { flex: 1, fontSize: 16, fontWeight: '600', color: Colors.text },
  playRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 12 },
  playButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  playText: { flex: 1, fontSize: 14, color: Colors.textSecondary },
  translationBox: { backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 12 },
  translationAsk: { fontSize: 16, lineHeight: 22, fontStyle: 'italic', color: Colors.text },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  slot: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight },
  slotScored: { backgroundColor: 'rgba(162, 155, 254, 0.55)' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(108, 92, 231, 0.16)' },
  tagWords: { backgroundColor: 'rgba(0, 184, 148, 0.13)' },
  tagText: { fontSize: 12, color: Colors.primaryLight },
  song: { fontSize: 12, color: Colors.textMuted },
  input: {
    minHeight: 72,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.background,
    textAlignVertical: 'top',
  },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  outline: { borderWidth: 1.5, borderColor: Colors.primary },
  outlineText: { fontSize: 15, color: Colors.primaryLight },
  checkButton: { flex: 1, backgroundColor: Colors.primary },
  checkText: { fontSize: 15, fontWeight: '700', color: Colors.white },
  disabled: { opacity: 0.4 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  bannerRight: { backgroundColor: 'rgba(0, 184, 148, 0.1)', borderColor: 'rgba(0, 184, 148, 0.35)' },
  bannerSome: { backgroundColor: 'rgba(253, 203, 110, 0.08)', borderColor: 'rgba(253, 203, 110, 0.35)' },
  bannerWrong: { backgroundColor: 'rgba(255, 107, 107, 0.1)', borderColor: 'rgba(255, 107, 107, 0.35)' },
  bannerText: { flex: 1, fontSize: 15, color: Colors.text },
  bold: { fontWeight: '700' },
  line: { fontSize: 18, lineHeight: 27, color: Colors.textSecondary },
  typedLine: { fontSize: 13, color: Colors.textSecondary },
  typedExtra: { color: Colors.danger, textDecorationLine: 'line-through' },
  muted: { color: Colors.textMuted },
  translation: { fontSize: 13, fontStyle: 'italic', color: Colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },
  softDivider: { opacity: 0.5, marginBottom: 4 },
  wordBlock: { gap: 8 },
  wordHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordName: { flexShrink: 1, fontSize: 16, fontWeight: '700' },
  wordNote: { marginLeft: 'auto', fontSize: 12, color: Colors.textMuted },
});

const MARK_STYLES = StyleSheet.create({
  plain: {},
  missed: { color: 'rgba(255, 107, 107, 0.7)', textDecorationLine: 'underline' },
  right: { color: Colors.success, fontWeight: '700' },
  wrong: { color: Colors.danger, fontWeight: '700' },
  hyphen: { color: Colors.success, fontWeight: '700', backgroundColor: 'rgba(0, 184, 148, 0.25)' },
});
