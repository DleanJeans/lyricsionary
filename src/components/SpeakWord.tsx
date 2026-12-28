import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { listenForWord, speechDeviceWord, speechFallbackMode, speechMode, type SpeechMode } from '../services/speechRecognition';
import { findSaidBySound, heardToLookUp } from '../utils/soundsAlike';
import { checkSpokenAnswer, closestHeard } from '../utils/wordQuiz';
import DictationBox from './DictationBox';
import { Text } from './Text';

/**
 * Saying a word into the mic, shared by the Say the word quizzes (LYR-201) and the review's
 * "say it for Speaking" row after an answer (LYR-205), so both look and behave the same: the
 * recognizer, or Dictation in a browser without one, and what it heard on a wrong try.
 */
export interface SpeakWord {
  /** The recognizer, Dictation (a browser without one), or none (the device can't recognize speech) */
  mode: SpeechMode;
  /** The device can't recognize speech at all */
  off: boolean;
  listening: boolean;
  /** The recognizer is really hearing: a word said before then is cut off, so the mic turns red only now */
  hearing: boolean;
  /** Why the last try didn't count, e.g. "Not quite" or the mic isn't allowed */
  note: string | null;
  /** The closest thing heard on a wrong try, as plain text: coloring it against the word would give it away */
  heardTry: string | null;
  /** A whole line (LYR-211): what's been heard so far while listening */
  live: string | null;
  /** A single word: what's been heard so far, shown in the Heard box while listening (LYR-438) */
  liveWord: string | null;
  listen: () => void;
  stop: () => void;
  /** What was said (heard or dictated): right calls onRight, wrong can be tried again */
  heard: (alternatives: string[], wrongNote: string) => void;
  /** Dictation started typing into its box */
  start: () => void;
  /** What Dictation has typed so far */
  hearLive: (text: string) => void;
}

export function useSpeakWord({
  word,
  ipa,
  language,
  active,
  done,
  onRight,
  onMode,
  onStart,
  onMiss,
  onWrong,
  line = false,
  onHeard,
  onLive,
}: {
  word: string;
  /** The IPA saved for the word, compared with what was heard when the spelling doesn't match (LYR-600) */
  ipa?: string;
  language: string;
  /** Speech is used at all here; off, the mode stays none and nothing listens */
  active: boolean;
  /** Answered: no more tries */
  done: boolean;
  onRight: () => void;
  onMode?: (mode: SpeechMode) => void;
  /** The mic was tapped, or Dictation started typing: the answer started (LYR-279) */
  onStart?: () => void;
  /** A try that didn't count: nothing heard, the wrong thing, or the mic stopped or not allowed (LYR-603) */
  onMiss?: () => void;
  /** Something was heard and it was wrong: the first try is used up (LYR-603). Hearing nothing isn't */
  onWrong?: () => void;
  /** `word` is a whole lyric line, said in one go (LYR-211) */
  line?: boolean;
  /** Checks what was heard in place of comparing it with `word`: true when it's all right. What was heard then shows whole. */
  onHeard?: (alternatives: string[]) => boolean;
  /** A whole line: what's been heard so far, each time more comes in, empty as a new try starts (LYR-411); true once all of it is said */
  onLive?: (text: string) => boolean | void;
}): SpeakWord {
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Found to be missing before the mic is tapped, or on a try (a browser then falls back to Dictation, a phone can't say it at all)
  const [mode, setMode] = useState<SpeechMode>(() => (active ? speechMode() : 'none'));
  const off = active && mode === 'none';
  useEffect(() => {
    if (active) onMode?.(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  const [heardTry, setHeardTry] = useState<string | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const liveRef = useRef('');
  const stopListening = useRef<(() => void) | null>(null);
  // Goes up with each try and on leaving, so a sound check still running for an earlier one is dropped
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current++;
      stopListening.current?.();
    },
    []
  );
  // Answered another way while the mic is on ("I can't say it"): it stops, so it isn't still on for what follows
  useEffect(() => {
    if (done) stopListening.current?.();
  }, [done]);
  const latest = useRef({ word, ipa, done, onRight, onHeard, onLive, onMiss, onWrong });
  latest.current = { word, ipa, done, onRight, onHeard, onLive, onMiss, onWrong };
  const hearLive = (text: string) => {
    liveRef.current = text;
    setLive(text || null);
    return latest.current.onLive?.(text);
  };

  const miss = () => {
    if (!latest.current.done) latest.current.onMiss?.();
  };

  const wrong = () => {
    if (latest.current.done) return;
    miss();
    latest.current.onWrong?.();
  };

  const heard = (alternatives: string[], wrongNote: string) => {
    const now = latest.current;
    if (now.done) return;
    if (now.onHeard) {
      // A line: what was heard shows whole, right or not, since its words are already on screen
      setHeardTry(alternatives[0] ?? null);
      if (now.onHeard(alternatives)) now.onRight();
      else {
        wrong();
        setNote(wrongNote);
      }
      return;
    }
    const mine = ++attempt.current;
    if (checkSpokenAnswer(alternatives, now.word)) return now.onRight();
    // Spelled another way may still be said the same: the IPA of each tells (LYR-600)
    setNote('Checking how it sounds…');
    setHeardTry(closestHeard(alternatives, now.word));
    void findSaidBySound([{ text: now.word, ipa: now.ipa }], heardToLookUp(alternatives), language).then((found) => {
      const then = latest.current;
      if (mine !== attempt.current || then.done || then.word !== now.word) return;
      const same = found.get(0);
      if (same === undefined) {
        wrong();
        return setNote(wrongNote);
      }
      setHeardTry(same);
      setNote(null);
      then.onRight();
    });
  };

  const listen = () => {
    if (done || listening || off) return;
    onStart?.();
    attempt.current++;
    setNote(null);
    setHeardTry(null);
    hearLive('');
    setListening(true);
    setHearing(false);
    stopListening.current = listenForWord(
      language,
      word,
      (outcome) => {
        stopListening.current = null;
        setListening(false);
        setHearing(false);
        setLive(null);
        if (outcome.type !== 'heard') miss();
        if (outcome.type === 'denied') return setNote(speechDeviceWord() === 'device' ? 'Allow the microphone for this site in your browser to say words.' : 'Allow the microphone for Lyricsionary in Settings to say words.');
        if (outcome.type === 'unavailable') return setMode(speechFallbackMode());
        if (outcome.type === 'nothing') return setNote("Didn't catch that. Tap the mic and try again.");
        // Counted here, so stopping doesn't count it a second time
        liveRef.current = '';
        heard(outcome.alternatives, 'Not quite. Tap the mic and try again.');
      },
      () => setHearing(true),
      {
        line,
        // Right as soon as it's heard (the word, or the whole line): no waiting for the silence after it
        onPartial: (text, alternatives) => {
          const allSaid = hearLive(text);
          return line ? allSaid === true : checkSpokenAnswer(alternatives, latest.current.word);
        },
      }
    );
  };

  // Stopped by hand partway through a line: what was heard by then still counts, as its words are already green
  const stop = () => {
    stopListening.current?.();
    const soFar = line ? liveRef.current : '';
    liveRef.current = '';
    if (soFar) heard([soFar], 'Not quite. Tap the mic and try again.');
  };

  const start = () => {
    attempt.current++;
    onStart?.();
  };

  return { start, mode, off, listening, hearing, note, heardTry, live, liveWord: line ? null : live, listen, stop, heard, hearLive };
}

/** The mic: purple to tap, red while it hears, grey where speech can't be recognized; small for a row */
export function MicButton({ speech, small = false, what = 'word' }: { speech: SpeakWord; small?: boolean; what?: 'word' | 'line' }) {
  const { off, listening, hearing } = speech;
  return (
    <TouchableOpacity
      style={[styles.mic, small && styles.micSmall, hearing && styles.micOn, off && styles.micOff]}
      onPress={listening ? speech.stop : speech.listen}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      accessibilityLabel={off ? `This ${speechDeviceWord()} can't recognize speech` : listening ? 'Stop listening' : `Say the ${what}`}
    >
      <Ionicons name={off ? 'mic-off' : listening ? 'stop' : 'mic'} size={small ? 20 : 28} color={off ? Colors.textMuted : Colors.white} />
    </TouchableOpacity>
  );
}

/** What the mic is doing: getting ready, listening, why the last try didn't count, or how to start */
export const speakStatus = (speech: SpeakWord, idle = 'Tap the mic and say it') =>
  speech.listening ? (speech.hearing ? 'Listening… say it now' : 'Getting ready…') : speech.note ?? idle;

/** What the recognizer hears as a word is said, then the closest thing it heard on a wrong try */
export function HeardTry({ speech }: { speech: SpeakWord }) {
  const text = speech.listening ? speech.liveWord : speech.heardTry;
  if (!text || speech.mode !== 'recognizer') return null;
  return (
    <View style={styles.heardBox}>
      <Text style={styles.heardLabel}>Heard</Text>
      <Text style={styles.heardText}>{text}</Text>
    </View>
  );
}

/** Dictation's box, for a browser without speech recognition */
export function SpeakDictation({ speech }: { speech: SpeakWord }) {
  if (speech.mode !== 'dictation') return null;
  return <DictationBox onStart={speech.start} onLive={speech.hearLive} onHeard={(text) => speech.heard([text], 'Not quite.')} heard={speech.heardTry} note={speech.note} />;
}

/** A speaking quiz's big mic with its status line and what was heard, centered (LYR-201) */
export function SpeakWordBox({ speech, children }: { speech: SpeakWord; children?: React.ReactNode }) {
  return (
    <View style={styles.box}>
      <SpeakDictation speech={speech} />
      {speech.mode !== 'dictation' && <MicButton speech={speech} />}
      {speech.mode === 'recognizer' && <Text style={styles.status}>{speakStatus(speech)}</Text>}
      <HeardTry speech={speech} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  mic: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary },
  micSmall: { width: 40, height: 40, borderRadius: 20 },
  micOn: { backgroundColor: Colors.danger },
  micOff: { backgroundColor: Colors.surfaceLight },
  status: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  heardBox: { alignItems: 'center', gap: 2, marginTop: 4 },
  heardLabel: { fontSize: 11, color: Colors.textMuted, textTransform: 'uppercase' },
  heardText: { fontSize: 22, fontWeight: '600', textAlign: 'center', color: Colors.text },
});
