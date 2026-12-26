import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Colors } from '../constants/theme';
import { DICTATION_SETTLE_MS, dictationKeys, isBlockedInput, isTypingKey, releaseDictation } from '../utils/osDictation';
import { Text } from './Text';
import { typing } from '../utils/inUse';

/**
 * Say the word in a browser without speech recognition: the computer's Dictation types it here. Typed
 * letters, paste and drops are refused, so only a dictated word gets in; it's checked once Dictation
 * pauses, then the box clears for another try (the last try stays shown faintly).
 */
export default function DictationBox({ onHeard, onLive, onStart, heard, note }: { onStart?: () => void; onHeard: (text: string) => void; onLive?: (text: string) => void; heard: string | null; note: string | null }) {
  const [text, setText] = useState('');
  const inputRef = useRef<any>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keys = typeof navigator !== 'undefined' ? dictationKeys(navigator.userAgent) : null;

  useEffect(() => {
    // On web the input is the DOM element, so its events can be refused before they change it
    const el: HTMLInputElement | null = inputRef.current;
    if (!el?.addEventListener) return;
    const stop = (e: Event) => e.preventDefault();
    const onKey = (e: KeyboardEvent) => {
      if (isTypingKey(e)) e.preventDefault();
    };
    const onBeforeInput = (e: Event) => {
      if (isBlockedInput((e as InputEvent).inputType)) e.preventDefault();
    };
    el.addEventListener('keydown', onKey);
    el.addEventListener('paste', stop);
    el.addEventListener('drop', stop);
    el.addEventListener('beforeinput', onBeforeInput);
    el.focus?.();
    return () => {
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('paste', stop);
      el.removeEventListener('drop', stop);
      el.removeEventListener('beforeinput', onBeforeInput);
    };
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  // Said right or left behind: a layout effect, so the box is still on the page to leave
  useLayoutEffect(() => {
    const el = inputRef.current;
    return () => releaseDictation(el);
  }, []);

  const onChange = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    if (!value.trim()) return;
    onStart?.();
    onLive?.(value.trim());
    timer.current = setTimeout(() => {
      timer.current = null;
      setText('');
      onHeard(value.trim());
    }, DICTATION_SETTLE_MS);
  };

  const keyHint = keys ? (
    <>
      Press{' '}
      {keys.map((k, i) => (
        <Text key={i} style={styles.key}>{` ${k} `}</Text>
      ))}{' '}
    </>
  ) : null;
  return (
    <View style={styles.wrap}>
      <View style={[styles.box, (text || heard) ? styles.boxFilled : null]}>
        <Ionicons name="mic" size={20} color={Colors.primaryLight} />
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={typing(onChange)}
          placeholder={heard ?? 'Dictate here'}
          placeholderTextColor={heard ? Colors.textSecondary : Colors.textMuted}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          style={styles.input}
          accessibilityLabel="Dictate the word here"
        />
      </View>
      <Text style={[styles.hint, note ? styles.hintWrong : null]}>
        {note ? `${note} ` : null}
        {keyHint}
        {note ? (keys ? 'and try again.' : 'Dictate it again.') : keys ? 'to start Dictation, then say it' : "Start your device's dictation, then say it"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', gap: 8 },
  box: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primaryLight,
  },
  boxFilled: { borderStyle: 'solid' },
  input: { flexGrow: 0, minWidth: 120, fontSize: 18, color: Colors.text, paddingVertical: 12, textAlign: 'center', outlineStyle: 'none' } as any,
  hint: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  hintWrong: { color: Colors.danger },
  key: { fontSize: 12, color: Colors.textSecondary, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.surfaceLight, borderRadius: 5 },
});
