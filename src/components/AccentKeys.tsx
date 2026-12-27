import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { accentKeyForDigit, accentKeysFor, capitalKey, shortcutLabel, TONE_MARKS, typeAccentKey } from '../utils/accentKeys';
import { Text } from './Text';

interface AccentKeysProps {
  /** The quiz language, as a name or code */
  language: string;
  value: string;
  onChange: (text: string) => void;
  /** The answer box; on web its node is the DOM input, whose cursor the keys type at */
  inputRef: React.RefObject<any>;
  /** Where a phone's box has its cursor, from useInputCursor */
  cursor: React.RefObject<Cursor | null>;
}

type Cursor = { start: number; end: number };

/** A phone's box can't be asked where its cursor is, so it is noted as it moves: give the box onSelectionChange */
export function useInputCursor() {
  const cursor = useRef<Cursor | null>(null);
  const onSelectionChange = useCallback((event: { nativeEvent: { selection: Cursor } }) => {
    cursor.current = event.nativeEvent.selection;
  }, []);
  return { cursor, onSelectionChange };
}

/**
 * A row of special letter keys under a typing quiz's box, also on phones, where the Android quiz keyboard
 * has no accents (utils/quizKeyboard). A key types at the cursor and the box keeps focus; ⇧, or Shift held while clicking, types capitals.
 * On web the number keys 1 to 9 and 0 type the first ten keys; the numpad still types digits.
 */
export default function AccentKeys({ language, value, onChange, inputRef, cursor }: AccentKeysProps) {
  const [capital, setCapital] = useState(false);
  const keys = accentKeysFor(language);

  const type = (key: string, shift: boolean) => {
    const input = inputRef.current;
    const start = typeof input?.selectionStart === 'number' ? input.selectionStart : cursor.current?.start ?? value.length;
    const end = typeof input?.selectionEnd === 'number' ? input.selectionEnd : cursor.current?.end ?? start;
    const next = typeAccentKey(value, start, end, key, capital || shift);
    onChange(next.text);
    // Noted at once, for a second key tapped before the box says where it is
    cursor.current = { start: next.cursor, end: next.cursor };
    requestAnimationFrame(() => {
      input?.focus?.();
      if (input?.setSelectionRange) input.setSelectionRange(next.cursor, next.cursor);
      else input?.setSelection?.(next.cursor, next.cursor);
    });
  };

  // A number key types that key from the answer box, where the cursor already is; numbers past the row's keys, or with a modifier held, type as usual
  const latest = useRef(type);
  latest.current = type;
  const keysKey = keys.join('');
  useEffect(() => {
    const input = inputRef.current;
    if (Platform.OS !== 'web' || !input?.addEventListener) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
      const key = accentKeyForDigit(event.code, keys);
      if (!key) return;
      event.preventDefault();
      latest.current(key, false);
    };
    input.addEventListener('keydown', onKeyDown);
    return () => input.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputRef, keysKey]);

  if (keys.length === 0) return null;
  const web = Platform.OS === 'web';

  return (
    <View style={styles.row} accessibilityRole="toolbar" accessibilityLabel="Special letters">
      <TouchableOpacity
        style={[styles.key, !web && styles.keyPhone, capital && styles.keyOn]}
        onPress={() => {
          setCapital((on) => !on);
          requestAnimationFrame(() => inputRef.current?.focus?.());
        }}
        accessibilityRole="button"
        accessibilityLabel="Capital letters"
        accessibilityState={{ selected: capital }}
        focusable={false}
      >
        <MaterialCommunityIcons name="apple-keyboard-shift" size={20} color={Colors.text} />
      </TouchableOpacity>
      {keys.map((key, index) => (
        <TouchableOpacity
          key={key}
          style={[styles.key, !web && styles.keyPhone]}
          onPress={(event) => type(key, !!(event?.nativeEvent as any)?.shiftKey)}
          accessibilityRole="button"
          accessibilityLabel={`${TONE_MARKS[key] ? `Tone mark ${key}` : `Type ${key}`}${web && shortcutLabel(index) ? `, key ${shortcutLabel(index)}` : ''}`}
          focusable={false}
        >
          <Text style={styles.keyText}>{capital ? capitalKey(key) : key}</Text>
          {web && shortcutLabel(index) && <Text style={styles.shortcut}>{shortcutLabel(index)}</Text>}
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  key: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Narrower on a phone, to fit the longer rows in two lines above the keyboard
  keyPhone: {
    minWidth: 36,
    paddingHorizontal: 6,
  },
  keyOn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  shortcut: {
    position: 'absolute',
    top: 2,
    left: 5,
    fontSize: 9,
    color: Colors.textMuted,
  },
  keyText: {
    fontSize: 18,
    color: Colors.text,
  },
});
