import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, ui } from '../constants/theme';
import { speechDeviceWord } from '../services/speechRecognition';
import type { WordEntry } from '../types';
import { newlySaid, restsIn, sayLineWords, type SayLineWord } from '../utils/sayLine';
import { HeardTry, MicButton, SpeakDictation, speakStatus, useSpeakWord } from './SpeakWord';
import { Text } from './Text';

interface Props {
  line: string;
  /** The line's language, for the recognizer */
  language: string;
  /** The saved word for a word of the line, in the line's own language */
  findEntry: (word: string) => WordEntry | undefined;
  /** Plays the line first, for a synced song */
  onPlay?: () => void;
  onClose: () => void;
  /** Saved words said right that earn Speaking points (each once): their ids */
  onSaid: (ids: string[]) => void;
}

/**
 * Learn's Say the line (LYR-211): the whole lyric line said into the mic. Each of its words turns green
 * once it's heard, and each saved word earns its Speaking points the first time; missed words stay open
 * for the next try, so saying just those is enough. Opens where Dictate's panel does. The mic, the
 * "Heard" box and Dictation for a browser without a recognizer are Say the word's (SpeakWord.tsx).
 */
export default function SayLine({ line, language, findEntry, onPlay, onClose, onSaid }: Props) {
  // Worked out once when the panel opens: a word said here rests its Speaking, which shouldn't turn its own chip grey
  const [opened] = useState(() => Date.now());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const words = useMemo(() => sayLineWords(line, findEntry, opened), [line]);
  const [said, setSaid] = useState<ReadonlySet<number>>(new Set());
  const [tries, setTries] = useState(0);
  // Say it again, once the whole line was said: practice, nothing more to earn
  const [practice, setPractice] = useState(false);
  const saidRef = useRef(said);
  saidRef.current = said;
  const earnedRef = useRef(new Set<number>());

  const done = words.length > 0 && said.size === words.length;
  const onHeard = (alternatives: string[]) => {
    const fresh = newlySaid(words, alternatives, saidRef.current);
    const next = new Set([...saidRef.current, ...fresh]);
    saidRef.current = next;
    setSaid(next);
    setTries((t) => t + 1);
    if (!practice) {
      const earning = fresh.filter((i) => words[i].earn === 'points' && words[i].entry && !earnedRef.current.has(i));
      earning.forEach((i) => earnedRef.current.add(i));
      if (earning.length) onSaid(earning.map((i) => words[i].entry!.id));
    }
    return next.size === words.length;
  };
  const speech = useSpeakWord({ word: line, language, active: true, done, onRight: () => {}, line: true, onHeard });

  const toEarn = words.reduce((sum, w) => sum + (w.earn === 'points' ? w.points : 0), 0);
  const earned = [...earnedRef.current].reduce((sum, i) => sum + words[i].points, 0);
  const again = () => {
    setPractice(true);
    saidRef.current = new Set();
    setSaid(new Set());
    setTries(0);
  };

  const status = speech.off
    ? `This ${speechDeviceWord()} can't recognize speech`
    : speech.listening
      ? speech.hearing ? 'Listening… say the line now' : 'Getting ready…'
      : tries > 0 && said.size > 0
        ? `${said.size} of ${words.length} words. Tap the mic for the rest`
        : speakStatus(speech, 'Tap the mic and say the whole line');

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Say the line</Text>
        <View style={styles.tools}>
          {onPlay && (
            <TouchableOpacity onPress={onPlay} hitSlop={6} accessibilityRole="button" accessibilityLabel="Play the line">
              <Ionicons name="play-circle" size={24} color={Colors.primaryLight} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onClose} hitSlop={6} accessibilityRole="button" accessibilityLabel="Close Say the line">
            <Ionicons name="close" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.chips}>
        {words.map((word, i) => (
          <WordChip key={i} word={word} said={said.has(i)} missed={tries > 0 && !said.has(i)} practice={practice} now={opened} />
        ))}
      </View>
      {done ? (
        <>
          <View style={styles.done} accessible accessibilityLabel={practice ? 'Said the whole line again' : `Said the whole line, ${earned} Speaking points`}>
            <Ionicons name="checkmark-circle-outline" size={20} color={Colors.success} />
            <Text style={styles.doneText}>{practice ? 'Said it again' : 'Said the whole line'}</Text>
            {!practice && earned > 0 ? <Text style={styles.donePoints}>+{earned} Speaking</Text> : null}
          </View>
          <TouchableOpacity onPress={again} style={[ui.outlineButtonCompact, styles.again]} accessibilityRole="button">
            <Text style={ui.outlineCompactText}>Say it again</Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={styles.middle}>
          <HeardTry speech={speech} />
          <SpeakDictation speech={speech} />
          {speech.mode !== 'dictation' && <MicButton speech={speech} what="line" />}
          <Text style={styles.status}>{status}</Text>
          {speech.listening && speech.live ? <Text style={styles.live}>{speech.live}</Text> : null}
        </View>
      )}
      {!done && (
        <View style={styles.footer}>
          <Ionicons name="mic-outline" size={15} color={Colors.textSecondary} />
          <Text style={styles.footerText}>
            {practice ? 'Practice, no more points' : earned > 0 ? `+${earned} Speaking so far` : 'Speaking'}
          </Text>
          {!practice && (toEarn > 0 ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>{earned > 0 ? `+${toEarn - earned} left` : `+${toEarn} to earn`}</Text>
            </View>
          ) : (
            <Text style={[styles.footerText, styles.nothing]}>Nothing to earn now</Text>
          ))}
        </View>
      )}
    </View>
  );
}

/** One word of the line: green once said, dashed red when a try missed it, with what saying it earns */
function WordChip({ word, said, missed, practice, now }: { word: SayLineWord; said: boolean; missed: boolean; practice: boolean; now: number }) {
  let tag: React.ReactNode = null;
  if (!practice && word.earn === 'points') tag = <Text style={styles.tagPoints}>+{word.points}</Text>;
  else if (!practice && word.earn === 'resting' && word.restsUntil) {
    tag = (
      <View style={styles.tagRow}>
        <Ionicons name="time-outline" size={12} color={Colors.textMuted} />
        <Text style={styles.tagMuted}>{restsIn(word.restsUntil, now)}</Text>
      </View>
    );
  } else if (!practice && word.earn === 'full') {
    tag = (
      <View style={styles.tagRow}>
        <Ionicons name="checkmark" size={12} color={Colors.textMuted} />
        <Text style={styles.tagMuted}>full</Text>
      </View>
    );
  }
  const label = [word.text, said ? 'said' : missed ? 'missed' : '', !practice && word.earn === 'points' ? `${word.points} Speaking points` : '', !practice && word.earn === 'resting' ? 'Speaking resting' : '', !practice && word.earn === 'full' ? 'Speaking full' : '']
    .filter(Boolean)
    .join(', ');
  return (
    <View style={[styles.chip, said && styles.chipSaid, missed && styles.chipMissed]} accessible accessibilityLabel={label}>
      <Text style={[styles.chipWord, said && { color: Colors.success }]}>{word.text}</Text>
      {tag}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minWidth: 46, alignItems: 'center', paddingHorizontal: 8, paddingTop: 4, paddingBottom: 3, borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  chipSaid: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.1)' },
  chipMissed: { borderStyle: 'dashed', borderColor: Colors.danger },
  chipWord: { fontSize: 17, fontWeight: '600', color: Colors.text },
  tagPoints: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tagMuted: { fontSize: 11, color: Colors.textMuted },
  middle: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  status: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  live: { fontSize: 16, fontStyle: 'italic', color: Colors.textSecondary, textAlign: 'center' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.success },
  doneText: { fontSize: 14, fontWeight: '600', color: Colors.success },
  donePoints: { marginLeft: 'auto', fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  again: { alignSelf: 'stretch', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 },
  footerText: { fontSize: 13, color: Colors.textSecondary },
  nothing: { marginLeft: 'auto' },
  pill: { marginLeft: 'auto', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20, backgroundColor: Colors.surfaceLight },
  pillText: { fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
});
