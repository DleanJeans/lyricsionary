import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import AccentKeys, { useInputCursor } from './AccentKeys';
import { closeQuizKeyboard, quizKeyboardType } from '../utils/quizKeyboard';
import LinePanel from './LinePanel';
import { Text } from './Text';
import { Colors, ui } from '../constants/theme';
import { checkDictation, type DictationMark, type DictationResult } from '../utils/dictation';
import { HyphenMarked } from './TypedDiff';
import { typing } from '../utils/inUse';

interface DictationProps {
  /** The hidden line */
  line: string;
  /** Plays the line on Spotify, stopping at its end */
  onPlay: () => void;
  onChecked: (checked: boolean) => void;
  onClose: () => void;
  /** The song's language, for its special letter keys on web */
  language?: string;
}

const MARK_COLORS: Record<DictationMark, string> = {
  right: Colors.success,
  close: Colors.warning,
  missed: Colors.danger,
};

/** Listen to a hidden line and type it, then see which words were right */
export default function Dictation({ line, onPlay, onChecked, onClose, language = '' }: DictationProps) {
  const inputRef = useRef<TextInput>(null);
  const { cursor, onSelectionChange } = useInputCursor();
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<DictationResult | null>(null);

  const check = () => {
    if (!typed.trim()) return;
    closeQuizKeyboard();
    setResult(checkDictation(line, typed));
    onChecked(true);
  };
  const retry = () => {
    setResult(null);
    setTyped('');
    onChecked(false);
    onPlay();
  };

  return (
    <LinePanel title="Write what you hear" onPlay={onPlay} playLabel="Play the line again" onClose={onClose} closeLabel="Close dictation">
      {result ? (
        <>
          <Text style={styles.line}>
            {result.words.map((word, i) => (
              <Text key={i} style={[styles.line, { color: MARK_COLORS[word.mark] }, word.mark === 'missed' && styles.missed]}>
                {i > 0 ? ' ' : ''}
                {word.noHyphen ? <HyphenMarked text={word.text} /> : word.text}
              </Text>
            ))}
          </Text>
          {result.extra.length > 0 && (
            <Text style={styles.extra}>Not in the line: {result.extra.join(', ')}</Text>
          )}
          <View style={styles.footer}>
            <Text style={styles.score}>
              {result.right} of {result.words.length} right
              {result.words.some((w) => w.mark === 'close') ? ', yellow is only the accents' : ''}
            </Text>
            <TouchableOpacity onPress={retry} style={styles.button} accessibilityRole="button">
              <Text style={styles.buttonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={typed}
            onChangeText={typing(setTyped)}
            placeholder="Type the line..."
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={quizKeyboardType(language)}
            onSelectionChange={onSelectionChange}
            autoFocus
            onSubmitEditing={check}
            returnKeyType="done"
            accessibilityLabel="The line you hear"
          />
          <AccentKeys language={language} value={typed} onChange={setTyped} inputRef={inputRef} cursor={cursor} />
          <TouchableOpacity
            onPress={check}
            style={[styles.button, styles.checkButton, !typed.trim() && styles.disabled]}
            disabled={!typed.trim()}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Check</Text>
          </TouchableOpacity>
        </>
      )}
    </LinePanel>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  line: { fontSize: 18, lineHeight: 26, color: Colors.text },
  missed: { textDecorationLine: 'underline' },
  extra: { fontSize: 13, color: Colors.textSecondary },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  score: { flex: 1, fontSize: 13, color: Colors.textSecondary },
  button: ui.buttonCompact,
  checkButton: { alignSelf: 'flex-end' },
  disabled: { opacity: 0.5 },
  buttonText: ui.buttonCompactText,
});
