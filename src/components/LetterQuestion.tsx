import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, ui } from '../constants/theme';
import { hasAlphabetVoice } from '../hooks/useLetters';
import { alphabetOf } from '../languages/alphabets';
import { latinReading, letterOptions, pickedSounds, readOptions, soundOf, type LetterQuiz, type PracticeWord } from '../utils/letters';
import LetterSpeaker, { useSay } from './LetterSpeaker';
import { Text } from './Text';

interface Props {
  letter: string;
  quiz: LetterQuiz;
  /** Read the word and Type the word ask it */
  word: PracticeWord;
  /** Letters met: the keyboard dims the rest */
  met: Set<string>;
  onAnswer: (right: boolean) => void;
}

/** One letter quiz, showing how it went once answered. Give it a key per quiz */
export default function LetterQuestion({ letter, quiz, word, met, onAnswer }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  /** The keys pressed, which a Korean word's blocks are made from */
  const [presses, setPresses] = useState<string[]>([]);
  const [shift, setShift] = useState(false);
  const alphabet = alphabetOf(letter);
  const { code, upperAndLower } = alphabet;
  const voice = hasAlphabetVoice(alphabet);
  const say = useSay(code);
  const data = alphabet.letters[letter];
  const typed = alphabet.typed(presses);
  const wordKeys = useMemo(() => alphabet.keysFor(word.word), [alphabet, word.word]);
  // Letters met and the word's own; the rest of the keyboard is dimmed
  const usable = useMemo(() => new Set([...[...met].flatMap((c) => alphabet.keysFor(c)), ...wordKeys]), [met, alphabet, wordKeys]);
  const options = useMemo(() => (quiz === 'word' ? readOptions(word.word) : quiz === 'typed' ? [] : letterOptions(letter)), [letter, quiz, word.word]);
  const answer = quiz === 'typed' ? word.word : quiz === 'word' ? latinReading(word.word) : letter;
  const done = picked !== null;
  const right = picked === answer;
  const pick = (value: string) => {
    if (done) return;
    setPicked(value);
    // The two letter quizzes pick among letters, so each pick has a sound
    if ((quiz === 'sound' || quiz === 'ear') && voice) say(...pickedSounds(letter, value));
    onAnswer(value === answer);
  };
  const type = (key: string) => {
    if (done) return;
    const next = key ? [...presses, key] : presses.slice(0, -1);
    setPresses(next);
    setShift(false);
    if (next.length === wordKeys.length) pick(alphabet.typed(next));
  };
  useEffect(() => {
    if (quiz === 'ear') say(alphabet.say(letter));
    else if (quiz === 'typed' && voice) say(word.word);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Web: 1-4 pick an option, and the computer's keyboard types
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (quiz === 'typed') {
        if (e.key === 'Backspace') type('');
        else {
          const key = alphabet.keyFrom(e);
          if (key) type(key);
        }
      } else if (/^[1-4]$/.test(e.key) && options[Number(e.key) - 1]) pick(options[Number(e.key) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const label = (value: string) => (quiz === 'sound' ? soundOf(value) : value);
  const aside = (value: string) => (quiz === 'sound' ? (done ? value : alphabet.letters[value].ipa) : quiz === 'ear' && done ? soundOf(value) : '');

  return (
    <View style={{ gap: 12 }}>
      {done && (
        <View style={[styles.result, { borderColor: right ? Colors.success : Colors.danger }]} accessibilityLiveRegion="polite">
          <View style={styles.verdict}>
            <Ionicons name={right ? 'checkmark' : 'close'} size={16} color={right ? Colors.success : Colors.danger} />
            <Text style={[styles.verdictText, { color: right ? Colors.success : Colors.danger }]}>{right ? 'Correct' : 'Wrong'}</Text>
          </View>
          <Text style={styles.resultHead}>{quiz === 'word' || quiz === 'typed' ? word.word : upperAndLower(letter)}</Text>
          <Text style={styles.resultText}>
            {quiz === 'word' || quiz === 'typed'
              ? `${latinReading(word.word)}${word.meaning ? `, ${word.meaning}` : ''}`
              : `${data.like}. ${data.word}, ${data.meaning}`}
          </Text>
        </View>
      )}
      {quiz === 'sound' && !done && (
        <>
          <Text style={styles.ask}>What sound is this?</Text>
          <Text style={styles.big}>{upperAndLower(letter)}</Text>
        </>
      )}
      {quiz === 'ear' && !done && (
        <>
          <Text style={styles.ask}>Which letter did you hear?</Text>
          <View style={styles.center}>
            <LetterSpeaker text={alphabet.say(letter)} code={code} size={76} label="Play" />
            <Text style={styles.hint}>Tap to hear it again</Text>
          </View>
        </>
      )}
      {quiz === 'word' && !done && (
        <>
          <Text style={styles.ask}>How does this sound?</Text>
          <Text style={styles.bigWord}>{word.word}</Text>
        </>
      )}
      {quiz === 'typed' && (
        <>
          {!done && (
            <>
              <Text style={styles.ask}>{voice ? 'Type what you hear' : `Type it in ${alphabet.language}`}</Text>
              <View style={styles.typeHead}>
                {voice && <LetterSpeaker text={word.word} code={code} size={56} label="Play" />}
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.roman}>{latinReading(word.word)}</Text>
                  {word.meaning ? <Text style={styles.hint}>{word.meaning}</Text> : null}
                </View>
              </View>
            </>
          )}
          <View style={styles.slots}>
            {Array.from({ length: Math.max(word.word.length, typed.length) }, (_, i) => {
              const shown = [...(picked ?? typed)][i];
              // A Korean block stays the one being typed until the next begins
              const current = alphabet.blocks ? Math.max(0, typed.length - 1) : typed.length;
              const tone = done ? (shown === word.word[i] ? Colors.success : Colors.danger) : i === current ? Colors.primary : Colors.border;
              return (
                <View key={i} style={[styles.slot, { borderColor: tone }]}>
                  <Text style={[styles.slotText, done && { color: tone }]}>{shown ?? ''}</Text>
                </View>
              );
            })}
          </View>
          {!done && (
            <View style={{ gap: 6 }}>
              {alphabet.keys.map((row, r) => (
                <View key={row} style={styles.keys}>
                  {alphabet.shift && r === alphabet.keys.length - 1 && (
                    <TouchableOpacity style={[styles.key, styles.keyWide, shift && styles.keyOn]} onPress={() => setShift(!shift)} accessibilityRole="button" accessibilityState={{ selected: shift }} accessibilityLabel="Shift">
                      <Ionicons name={shift ? 'arrow-up-circle' : 'arrow-up'} size={18} color={Colors.text} />
                    </TouchableOpacity>
                  )}
                  {[...row].map((plain) => {
                    const c = (shift && alphabet.shift?.[plain]) || plain;
                    const on = usable.has(c);
                    return (
                      <TouchableOpacity key={plain} style={[styles.key, !on && styles.keyOff]} disabled={!on} onPress={() => type(c)} accessibilityRole="button" accessibilityLabel={c}>
                        <Text style={[styles.keyText, !on && { color: Colors.textMuted }]}>{c}</Text>
                      </TouchableOpacity>
                    );
                  })}
                  {r === alphabet.keys.length - 1 && (
                    <TouchableOpacity style={[styles.key, styles.keyWide]} onPress={() => type('')} accessibilityRole="button" accessibilityLabel="Delete">
                      <Ionicons name="backspace-outline" size={18} color={Colors.text} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          )}
        </>
      )}
      {quiz !== 'typed' && (
        <View style={styles.options}>
          {options.map((value, i) => (
            <TouchableOpacity
              key={value}
              style={[ui.tile, styles.option, done && (value === answer ? styles.optionRight : value === picked ? styles.optionWrong : { opacity: 0.45 })]}
              disabled={done}
              onPress={() => pick(value)}
              accessibilityRole="button"
              accessibilityLabel={label(value)}
            >
              <Text style={styles.number}>{i + 1}</Text>
              <Text style={[styles.optionText, quiz === 'ear' && styles.optionLetter]}>{label(value)}</Text>
              <Text style={styles.hint}>{aside(value)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { fontSize: 16, color: Colors.text },
  big: { fontSize: 72, fontWeight: '600', color: Colors.text, textAlign: 'center' },
  bigWord: { fontSize: 44, fontWeight: '600', color: Colors.text, textAlign: 'center', paddingVertical: 20 },
  center: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  hint: { fontSize: 13, color: Colors.textSecondary },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 11, paddingVertical: 6 },
  optionRight: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.14)' },
  optionWrong: { borderColor: Colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.12)' },
  number: { fontSize: 12, color: Colors.textSecondary },
  optionText: { flex: 1, fontSize: 17, color: Colors.text },
  optionLetter: { fontSize: 26, fontWeight: '600' },
  result: { borderWidth: 1, borderRadius: Radius.card, padding: 12, gap: 6, backgroundColor: Colors.surface },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  verdictText: { fontSize: 13, fontWeight: '700' },
  resultHead: { fontSize: 27, fontWeight: '700', color: Colors.text },
  resultText: { fontSize: 15, color: Colors.text },
  typeHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roman: { fontSize: 19, fontWeight: '700', color: Colors.text },
  slots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  slot: { minWidth: 36, height: 48, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface },
  slotText: { fontSize: 25, color: Colors.text },
  keys: { flexDirection: 'row', justifyContent: 'center', gap: 3 },
  key: { flexGrow: 0, flexShrink: 1, flexBasis: 34, height: 44, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#3A3A58' },
  keyOff: { backgroundColor: Colors.surface },
  keyWide: { flexBasis: 46, backgroundColor: Colors.surfaceLight },
  keyOn: { backgroundColor: Colors.primary },
  keyText: { fontSize: 18, color: Colors.text },
});
