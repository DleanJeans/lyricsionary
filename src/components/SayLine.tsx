import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Colors, Radius, ui } from '../constants/theme';
import { speechDeviceWord } from '../services/speechRecognition';
import type { WordEntry } from '../types';
import { formatIpa } from '../utils/ipaDisplay';
import { scoreColor } from '../utils/scoreColor';
import { skillPoints } from '../utils/skills';
import { isCjkWord } from '../utils/cjkWords';
import { findSaidBySound, heardToLookUp } from '../utils/soundsAlike';
import { writtenIpa } from '../utils/wordForms';
import { heardWord, liveSaid, newlySaid, restsIn, saysAlone, resumedLineWords, sayLineWords, type SavedSayLine, type SayLineWord } from '../utils/sayLine';
import LinePanel from './LinePanel';
import { HeardTry, MicButton, SpeakDictation, speakStatus, useSpeakWord } from './SpeakWord';
import { LevelStepRow } from './LevelStep';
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
  /** True once, right after the press that opened the panel: the mic starts listening with it (LYR-595) */
  takeStart?: () => boolean;
  /** Saved words said right that earn Speaking points (each once): their ids */
  onSaid: (ids: string[]) => void;
  /**
   * After a review answer (LYR-374): the words already said on their own, which earn only the whole-line
   * bonus, and what to do once every word is right, with the bonus words and everything earned here
   */
  review?: { said: ReadonlySet<string>; onDone: (bonusIds: string[], earned: number) => void };
  /** How far it got before a reload (LYR-417), and told after each try so it can be kept */
  kept?: SavedSayLine;
  onProgress?: (progress: SavedSayLine) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Learn's Say the line (LYR-211): the whole lyric line said into the mic. Each of its words turns green
 * as it's heard, while the line is still being said (LYR-411), and once the try ends each saved word earns its Speaking points the first time; missed words stay open
 * for the next try, so saying just those is enough, and a missed word with points left can be tapped to be
 * said on its own (LYR-596), which shows its IPA from then on (LYR-597).
 * A saved word said right shows its Speaking bar, filling to where the answer put it (LYR-598). Opens where Dictate's panel does. The mic, the
 * "Heard" box and Dictation for a browser without a recognizer are Say the word's (SpeakWord.tsx).
 */
export default function SayLine({ line, language, findEntry, onPlay, onClose, onSaid, takeStart, review, kept, onProgress, style }: Props) {
  // Worked out once when the panel opens: a word said here rests its Speaking, which shouldn't turn its own chip grey
  const [opened] = useState(() => kept?.opened ?? Date.now());
  const { words, resumed } = useMemo(() => {
    const fresh = sayLineWords(line, findEntry, opened, review?.said);
    const back = resumedLineWords(fresh, kept);
    return { words: back ?? fresh, resumed: back ? kept : undefined };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line]);
  const [said, setSaid] = useState<ReadonlySet<number>>(() => new Set(resumed?.said));
  // Green so far in the try going on. A word stays green even if the recognizer changes its mind about it, and counts when the try ends
  const [live, setLive] = useState<ReadonlySet<number>>(new Set());
  const liveRef = useRef(live);
  // The missed word tapped to be said on its own (LYR-596): `on` while the mic listens for it, kept after for why it didn't count
  const [solo, setSolo] = useState<{ i: number; on: boolean } | null>(null);
  const alone = solo?.on ? solo.i : null;
  // The words said right on their own: their chips show the IPA from then on (LYR-597)
  const saidAlone = useRef(new Set<number>(resumed?.alone));
  const setLiveSaid = (next: ReadonlySet<number>) => {
    liveRef.current = next;
    setLive(next);
  };
  const onLive = (text: string) => {
    if (!text) attempt.current++;
    // A word said on its own counts once the try ends: nothing else of the line turns green on the way
    if (alone !== null) return;
    if (!text) return setLiveSaid(new Set());
    const fresh = liveSaid(words, text, saidRef.current).filter((i) => !saidRef.current.has(i) && !liveRef.current.has(i));
    if (fresh.length) setLiveSaid(new Set([...liveRef.current, ...fresh]));
    return saidRef.current.size + liveRef.current.size === words.length;
  };
  const [tries, setTries] = useState(resumed?.tries ?? 0);
  // Say it again, once the whole line was said: practice, nothing more to earn
  const [practice, setPractice] = useState(!!resumed?.practice);
  const saidRef = useRef(said);
  saidRef.current = said;
  const earnedRef = useRef(new Set<number>(resumed?.earned));
  useEffect(() => {
    if (tries === 0 && !practice) return;
    onProgress?.({ opened, words: words.map(({ entry, ...word }) => word), said: [...said], earned: [...earnedRef.current], alone: [...saidAlone.current], tries, ...(practice ? { practice } : {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said, tries, practice]);

  const done = words.length > 0 && said.size === words.length;
  // Marks words said, earning what they're worth the first time
  const markSaid = (got: number[], solo: number | null) => {
    const fresh = [...new Set(got)].filter((i) => !saidRef.current.has(i));
    if (solo !== null && got.length) saidAlone.current.add(solo);
    const next = new Set([...saidRef.current, ...fresh]);
    saidRef.current = next;
    setSaid(next);
    if (!practice) {
      const earning = fresh.filter((i) => words[i].earn === 'points' && !words[i].noTick && words[i].entry && !earnedRef.current.has(i));
      earning.forEach((i) => earnedRef.current.add(i));
      if (earning.length) onSaid(earning.map((i) => words[i].entry!.id));
      if (review && fresh.length && next.size === words.length) {
        const bonus = words.filter((w) => w.bonus && w.entry);
        review.onDone(bonus.map((w) => w.entry!.id), words.reduce((sum, w) => sum + (w.earn === 'points' ? w.points : 0), 0));
      }
    }
    return next.size === words.length;
  };
  // Goes up as a try starts or ends and on leaving, so an earlier try's sound check is dropped
  const attempt = useRef(0);
  useEffect(() => () => void attempt.current++, []);
  // Words heard spelled another way still count when they're said the same, by their IPA (LYR-600)
  const checkSounds = (alternatives: string[], solo: number | null) => {
    const open = (solo === null ? words.map((_, i) => i) : [solo]).filter((i) => !saidRef.current.has(i) && !isCjkWord(words[i].text));
    // What was heard as one of the line's own words isn't another one
    const others = heardToLookUp(alternatives, Infinity).filter((heard) => solo !== null || !words.some((w) => heardWord([heard], w.text)));
    if (!open.length || !others.length) return;
    const mine = attempt.current;
    void findSaidBySound(open.map((i) => ({ text: words[i].text, ipa: words[i].entry && writtenIpa(words[i].entry!, words[i].text) })), others.slice(0, 4), language).then((found) => {
      if (mine === attempt.current && found.size) markSaid([...found.keys()].map((n) => open[n]), solo);
    });
  };
  const onHeard = (alternatives: string[]) => {
    const got = alone === null ? newlySaid(words, alternatives, saidRef.current) : heardWord(alternatives, words[alone].text) ? [alone] : [];
    attempt.current++;
    const all = markSaid([...got, ...liveRef.current], got.length ? alone : null);
    setLiveSaid(new Set());
    setTries((t) => t + 1);
    if (!all && !(alone !== null && got.length)) checkSounds(alternatives, alone);
    return all;
  };
  const speech = useSpeakWord({ word: alone === null ? line : words[alone].text, language, active: true, done, onRight: () => {}, line: alone === null, onHeard, onLive });
  // The tap starts the mic, once the recognizer has been handed the tapped word
  useEffect(() => {
    if (solo?.on) speech.listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solo]);
  // Once the try ends, the big mic is for the line again
  const wasListening = useRef(false);
  useEffect(() => {
    if (wasListening.current && !speech.listening) setSolo((s) => (s?.on ? { i: s.i, on: false } : s));
    wasListening.current = speech.listening;
  }, [speech.listening]);
  const tappable = (i: number) => speech.mode === 'recognizer' && !speech.listening && !solo?.on && saysAlone(words[i], said.has(i), tries, practice);
  // Opened by a press: no second tap on the mic. Not when the panel only comes back (a reload, a tab switch)
  useEffect(() => {
    if (takeStart?.() && speech.mode === 'recognizer') speech.listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A saved word's Speaking as it is now (`words` holds it as the panel opened); a second spot of it has no bar
  const speakingNow = (word: SayLineWord) => (word.earn === 'none' ? null : skillPoints((findEntry(word.text) ?? word.entry)!, 'speaking'));
  const toEarn = words.reduce((sum, w) => sum + (w.earn === 'points' ? w.points : 0), 0);
  // The bonus comes only with the whole line, so until then only each word's own points count as earned
  const earned = [...earnedRef.current].reduce((sum, i) => sum + words[i].points - (done ? 0 : words[i].bonus ?? 0), 0);
  const total = review && done ? toEarn : earned;
  const again = () => {
    setPractice(true);
    saidRef.current = new Set();
    setSaid(new Set());
    setTries(0);
    setSolo(null);
  };

  // Why the last word said on its own didn't count, pointing back at it
  const soloNote = solo && !said.has(solo.i) ? speech.note?.replace('Tap the mic and try again.', `Tap “${words[solo.i].text}” to try again.`) : undefined;
  const missedOne = words.some((_, i) => tappable(i));
  const status = speech.off
    ? `This ${speechDeviceWord()} can't recognize speech`
    : speech.listening
      ? speech.hearing ? (alone === null ? 'Listening… say the line now' : `Listening… say “${words[alone].text}” now`) : 'Getting ready…'
      : soloNote ? soloNote
      : missedOne ? `${said.size} of ${words.length} words. Tap the mic for the rest, or a missed word to say it alone`
      : tries > 0 && said.size > 0
        ? `${said.size} of ${words.length} words. Tap the mic for the rest`
        : speakStatus(speech, 'Tap the mic and say the whole line');

  return (
    <LinePanel title={review ? 'Say the whole line' : 'Say the line'} onPlay={onPlay} onClose={onClose} closeLabel="Close Say the line" style={style}>
      <View style={styles.chips}>
        {words.map((word, i) => (
          <WordChip key={i} word={word} said={said.has(i) || live.has(i)} missed={tries > 0 && !said.has(i) && !live.has(i)} practice={practice} now={opened} speakingPoints={speakingNow(word)} ipa={saidAlone.current.has(i) ? words[i].entry?.pronunciation : undefined} speaking={alone === i} onPress={tappable(i) ? () => setSolo({ i, on: true }) : undefined} />
        ))}
      </View>
      {done ? (
        <>
          <View style={styles.done} accessible accessibilityLabel={practice ? 'Said the whole line again' : `Said the whole line, ${total} Speaking points`}>
            <Ionicons name="checkmark-circle-outline" size={20} color={Colors.success} />
            <Text style={styles.doneText}>{practice ? 'Said it again' : 'Said the whole line'}</Text>
            {!practice && total > 0 ? <Text style={styles.donePoints}>+{total} Speaking</Text> : null}
          </View>
          {practice ? null : <LevelStepRow ids={words.flatMap((w) => w.entry?.id ?? [])} />}
          <TouchableOpacity onPress={again} style={[ui.outlineButtonCompact, styles.again]} accessibilityRole="button">
            <Text style={ui.outlineCompactText}>Say it again</Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={styles.middle}>
          <HeardTry speech={speech} />
          <SpeakDictation speech={speech} />
          {speech.mode !== 'dictation' && <MicButton speech={speech} what={alone === null ? 'line' : 'word'} />}
          <Text style={styles.status}>{status}</Text>
          {speech.listening && alone === null && speech.live ? <Text style={styles.live}>{speech.live}</Text> : null}
        </View>
      )}
      {!done && (
        <View style={styles.footer}>
          <Ionicons name="mic-outline" size={15} color={Colors.textSecondary} />
          <Text style={styles.footerText}>
            {practice ? 'Practice, no more points' : earned > 0 ? `+${earned} Speaking so far` : review && tries > 0 ? 'Bonus once every word is right' : 'Speaking'}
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
    </LinePanel>
  );
}

/** One word of the line: green once said, dashed red when a try missed it, with what saying it earns, its IPA once said alone, its Speaking bar once said; a mic on it when it can be tapped and said alone */
function WordChip({ word, said, missed, practice, now, speakingPoints, ipa, speaking, onPress }: { word: SayLineWord; said: boolean; missed: boolean; practice: boolean; now: number; speakingPoints: number | null; ipa?: string; speaking: boolean; onPress?: () => void }) {
  let tag: React.ReactNode = null;
  if (!practice && word.earn === 'points') {
    tag = (
      <View style={styles.tagRow}>
        {onPress || speaking ? <Ionicons name="mic" size={11} color={Colors.primaryLight} /> : null}
        <Text style={styles.tagPoints}>+{word.points}</Text>
      </View>
    );
  }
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
  const shownIpa = ipa ? formatIpa(ipa, true) : '';
  const label = [word.text, shownIpa, said ? 'said' : missed ? 'missed' : '', !practice && word.earn === 'points' ? `${word.points} Speaking points` : '', !practice && word.earn === 'resting' ? 'Speaking resting' : '', !practice && word.earn === 'full' ? 'Speaking full' : '']
    .filter(Boolean)
    .join(', ');
  const style = [styles.chip, said && styles.chipSaid, missed && styles.chipMissed, speaking && styles.chipSpeaking];
  const inside = (
    <>
      <Text style={[styles.chipWord, said && { color: Colors.success }]}>{word.text}</Text>
      {shownIpa ? <Text style={styles.chipIpa}>{shownIpa}</Text> : null}
      {tag}
      {speakingPoints !== null ? <ChipBar value={speakingPoints} shown={said} /> : null}
    </>
  );
  return onPress ? (
    <TouchableOpacity style={style} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Say ${label}`}>
      {inside}
    </TouchableOpacity>
  ) : (
    <View style={style} accessible accessibilityLabel={label}>
      {inside}
    </View>
  );
}

/**
 * A word's Speaking under its chip (LYR-598), filling from what it was to what it is now. It keeps its room
 * before the word is said and is as wide as the chip makes it, so neither showing nor filling moves a box.
 */
function ChipBar({ value, shown }: { value: number; shown: boolean }) {
  const reduced = useReducedMotion();
  const fill = useSharedValue(value);
  useEffect(() => {
    fill.value = reduced ? value : withDelay(150, withTiming(value, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, [value, reduced]);
  const filled = useAnimatedStyle(() => ({ width: `${fill.value}%` }));
  return (
    <View style={[styles.barTrack, !shown && styles.barHidden]} accessible={shown} accessibilityLabel={shown ? `Speaking ${value}%` : undefined}>
      <Animated.View style={[styles.barFill, { backgroundColor: scoreColor(value) }, filled]} />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minWidth: 46, alignItems: 'center', paddingHorizontal: 8, paddingTop: 4, paddingBottom: 3, borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  chipSaid: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.1)' },
  chipMissed: { borderStyle: 'dashed', borderColor: Colors.danger },
  chipSpeaking: { borderStyle: 'solid', borderColor: Colors.primary, backgroundColor: 'rgba(108, 92, 231, 0.15)' },
  chipWord: { fontSize: 17, fontWeight: '600', color: Colors.text },
  chipIpa: { fontSize: 12, color: Colors.textSecondary },
  barTrack: { alignSelf: 'stretch', height: 4, marginTop: 3, marginBottom: 1, borderRadius: 2, overflow: 'hidden', backgroundColor: Colors.surfaceLight },
  barHidden: { opacity: 0 },
  barFill: { height: '100%', borderRadius: 2 },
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
