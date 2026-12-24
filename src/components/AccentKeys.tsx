import React, { useEffect, useRef, useState } from 'react';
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
}

/**
 * A row of special letter keys under a typing quiz's box, on web only (phone keyboards have accents).
 * A key types at the cursor and the box keeps focus; ⇧, or Shift held while clicking, types capitals.
 * The number keys 1 to 9 and 0 type the first ten keys from the keyboard; the numpad still types digits.
 */
export default function AccentKeys({ language, value, onChange, inputRef }: AccentKeysProps) {
  const [capital, setCapital] = useState(false);
  const keys = accentKeysFor(language);

  const type = (key: string, shift: boolean) => {
    const input = inputRef.current;
    const start = typeof input?.selectionStart === 'number' ? input.selectionStart : value.length;
    const end = typeof input?.selectionEnd === 'number' ? input.selectionEnd : start;
    const next = typeAccentKey(value, start, end, key, capital || shift);
    onChange(next.text);
    requestAnimationFrame(() => {
      input?.focus?.();
      input?.setSelectionRange?.(next.cursor, next.cursor);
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

  if (Platform.OS !== 'web' || keys.length === 0) return null;

  return (
    <View style={styles.row} accessibilityRole="toolbar" accessibilityLabel="Special letters">
      <TouchableOpacity
        style={[styles.key, capital && styles.keyOn]}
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
          style={styles.key}
          onPress={(event) => type(key, !!(event?.nativeEvent as any)?.shiftKey)}
          accessibilityRole="button"
          accessibilityLabel={`${TONE_MARKS[key] ? `Tone mark ${key}` : `Type ${key}`}${shortcutLabel(index) ? `, key ${shortcutLabel(index)}` : ''}`}
          focusable={false}
        >
          <Text style={styles.keyText}>{capital ? capitalKey(key) : key}</Text>
          {shortcutLabel(index) && <Text style={styles.shortcut}>{shortcutLabel(index)}</Text>}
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
