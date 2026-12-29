import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { useStore } from '../store/useStore';
import type { Song, WordEntry } from '../types';
import { ctxForWords, lineLanguagesOf, lineWordFinder } from '../utils/lineLanguage';
import { writtenIpa } from '../utils/wordForms';
import { linePoints, restsIn, SAY_LINE_TYPE, sayAloneWords, sayLineWords, type SavedSayLine, type SayLineWord } from '../utils/sayLine';
import { SaidStage } from './Celebration';
import { BelowMark } from './MoreBelowScroll';
import { useLinePlayback } from './PlayLineButton';
import SayLine from './SayLine';
import { HeardTry, MicButton, SpeakDictation, speakStatus, useSpeakWord } from './SpeakWord';
import { Text } from './Text';

interface Props {
  /** The quiz's word, just said */
  entry: WordEntry;
  line: string;
  song?: Song;
  /** The whole line's panel is open, in place of the say-it row */
  open: boolean;
  onOpen: (open: boolean) => void;
  /** How far the open panel got, so it comes back that way after a reload (LYR-417) */
  progress?: SavedSayLine;
  onProgress: (progress: SavedSayLine) => void;
  /** The line's other words already said on their own */
  others: string[];
  /** What saying the whole line earned, once done */
  lineEarned?: number;
  onOther: (id: string) => void;
  onLine: (earned: number) => void;
}

/**
 * Under the say-it row once the quiz's word is said (LYR-374): say any other saved word of its line on
 * its own, for the bonus say's 35 (LYR-627), then the whole line (Learn's Say the line) for a bonus on
 * every saved word once each word of it is right.
 */
export default function SayMore({ entry, line, song, open, onOpen, progress, onProgress, others, lineEarned, onOther, onLine }: Props) {
  const words = useStore((s) => s.words);
  const recordWordSaid = useStore((s) => s.recordWordSaid);
  const recordLineAnswer = useStore((s) => s.recordLineAnswer);
  const boostLineSpeaking = useStore((s) => s.boostLineSpeaking);
  const { play, ready } = useLinePlayback(song, line);
  // Set by the press on Say the whole line, so the panel it opens starts the mic
  const pressed = useRef(false);
  // The line's word tapped, as the line writes it: C'è, though it counts for the saved è (LYR-626)
  const [picked, setPicked] = useState<SayLineWord | null>(null);
  // A line with no song behind it is read in the word's language
  const findEntry = song ? lineWordFinder(song, line, words, ctxForWords(words)).findEntry : ctxForWords(words)([entry.language]).findSavedEntry;
  const said = new Set([entry.id, ...others]);
  const now = Date.now();
  // What each word would earn said on its own, and what the whole line would
  const alone = sayAloneWords(line, findEntry, now);
  if (alone.length < 2) return null;
  const toEarn = linePoints(sayLineWords(line, findEntry, now, said));

  if (open) {
    return (
      <SayLine
        line={line}
        language={lineLanguagesOf(song, line, words)?.[0] ?? entry.language}
        findEntry={findEntry}
        onPlay={ready ? () => void play() : undefined}
        onClose={() => onOpen(false)}
        takeStart={() => {
          const start = pressed.current;
          pressed.current = false;
          return start;
        }}
        onSaid={(ids) => void recordLineAnswer(SAY_LINE_TYPE, ids.map((id) => ({ id, correct: true })), line)}
        review={{
          said,
          onDone: (bonusIds, earned) => {
            void boostLineSpeaking(bonusIds);
            onLine(earned);
          },
        }}
        kept={progress}
        onProgress={onProgress}
        style={styles.line}
      />
    );
  }

  const otherSaved = alone.some((w) => w.entry && w.entry.id !== entry.id);
  return (
    <>
      {lineEarned !== undefined ? (
        <View style={styles.done} accessible accessibilityLabel={`Said the whole line, ${lineEarned} Speaking points`}>
          <BelowMark />
          <SaidStage origin="line" style={styles.doneRow}>
            <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
            <Text style={styles.doneText}>Said the whole line</Text>
            {lineEarned > 0 ? <Text style={styles.donePoints}>+{lineEarned} Speaking</Text> : null}
          </SaidStage>
        </View>
      ) : picked ? (
        <SayOne
          key={picked.start}
          entry={picked.entry!}
          text={picked.text}
          points={picked.points}
          onClose={() => setPicked(null)}
          onSaid={() => {
            void recordWordSaid(picked.entry!.id, true);
            onOther(picked.entry!.id);
            setPicked(null);
          }}
        />
      ) : otherSaved ? (
        <View style={styles.box}>
          <View style={styles.header}>
            <Text style={styles.title}>Say another word</Text>
            <Text style={styles.status}>tap one</Text>
          </View>
          <View style={styles.chips}>
            {alone.map((word, i) => (
              <Chip key={i} word={word} said={!!word.entry && said.has(word.entry.id)} now={now} onPress={() => setPicked(word)} />
            ))}
          </View>
        </View>
      ) : null}
      {lineEarned === undefined ? (
        <TouchableOpacity
          style={styles.whole}
          onPress={() => {
            setPicked(null);
            pressed.current = true;
            onOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={toEarn > 0 ? `Say the whole line, ${toEarn} Speaking points` : 'Say the whole line'}
        >
          <BelowMark />
          <Ionicons name="mic-outline" size={16} color={Colors.primaryLight} />
          <Text style={styles.wholeText}>Say the whole line</Text>
          {toEarn > 0 ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>+{toEarn}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      ) : null}
    </>
  );
}

/** A word of the line: tappable while saying it would earn, ticked once said here */
function Chip({ word, said, now, onPress }: { word: SayLineWord; said: boolean; now: number; onPress: () => void }) {
  const earns = !said && word.earn === 'points';
  const tag = said ? '✓' : earns ? `+${word.points}` : word.earn === 'resting' && word.restsUntil ? restsIn(word.restsUntil, now) : word.earn === 'full' ? 'full' : ' ';
  return (
    <TouchableOpacity
      style={[styles.chip, earns && styles.chipEarns, said && styles.chipSaid]}
      onPress={onPress}
      disabled={!earns}
      accessibilityRole="button"
      accessibilityState={{ disabled: !earns }}
      accessibilityLabel={said ? `${word.text}, said` : earns ? `Say ${word.text}, ${word.points} Speaking points` : word.text}
    >
      <Text style={[styles.chipWord, said && styles.chipWordSaid]}>{word.text}</Text>
      <Text style={[styles.tag, !earns && styles.tagMuted]}>{tag}</Text>
    </TouchableOpacity>
  );
}

/** One other word of the line said into the mic, which starts listening as it opens; the whole of `text`, as its chip shows it */
function SayOne({ entry, text, points, onSaid, onClose }: { entry: WordEntry; text: string; points: number; onSaid: () => void; onClose: () => void }) {
  const speech = useSpeakWord({ word: text, ipa: writtenIpa(entry, text), language: entry.language, active: true, done: false, onRight: onSaid });
  useEffect(() => {
    if (speech.mode === 'recognizer') speech.listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        {speech.mode !== 'dictation' && <MicButton speech={speech} small />}
        <View style={styles.text}>
          <Text style={styles.one}>
            Say <Text style={styles.oneWord}>{text}</Text> for Speaking
          </Text>
          <Text style={styles.status}>{speech.mode === 'dictation' ? speech.note ?? 'Dictate it in the box below' : speakStatus(speech)}</Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>+{points}</Text>
        </View>
        <TouchableOpacity onPress={onClose} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Don't say ${text}`}>
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
      <HeardTry speech={speech} />
      <SpeakDictation speech={speech} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { alignSelf: 'stretch', marginHorizontal: 0, marginBottom: 0 },
  box: { alignSelf: 'stretch', gap: 8, padding: 10, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.surfaceLight, backgroundColor: Colors.surface },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '700', color: Colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minWidth: 46, alignItems: 'center', paddingHorizontal: 8, paddingTop: 4, paddingBottom: 3, borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  chipEarns: { borderColor: Colors.primary },
  chipSaid: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.1)' },
  chipWord: { fontSize: 17, fontWeight: '600', color: Colors.text },
  chipWordSaid: { color: Colors.success },
  tag: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
  tagMuted: { fontWeight: '400', color: Colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, gap: 2 },
  one: { fontSize: 14, color: Colors.text },
  oneWord: { fontSize: 14, fontWeight: '700', color: Colors.text },
  status: { fontSize: 12, color: Colors.textSecondary },
  whole: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.primary },
  wholeText: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  pill: { marginLeft: 'auto', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: Colors.surfaceLight },
  pillText: { fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  done: { alignSelf: 'stretch', paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.success, backgroundColor: Colors.surface },
  doneText: { fontSize: 14, fontWeight: '600', color: Colors.success },
  donePoints: { marginLeft: 'auto', fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
