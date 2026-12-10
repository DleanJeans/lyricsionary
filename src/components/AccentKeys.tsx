import React, { useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { accentKeysFor, capitalKey, TONE_MARKS, typeAccentKey } from '../utils/accentKeys';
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
 */
export default function AccentKeys({ language, value, onChange, inputRef }: AccentKeysProps) {
  const [capital, setCapital] = useState(false);
  const keys = accentKeysFor(language);
  if (Platform.OS !== 'web' || keys.length === 0) return null;

  const type = (key: string, event: GestureResponderEvent) => {
    const input = inputRef.current;
    const start = typeof input?.selectionStart === 'number' ? input.selectionStart : value.length;
    const end = typeof input?.selectionEnd === 'number' ? input.selectionEnd : start;
    const shift = !!(event?.nativeEvent as any)?.shiftKey;
    const next = typeAccentKey(value, start, end, key, capital || shift);
    onChange(next.text);
    requestAnimationFrame(() => {
      input?.focus?.();
      input?.setSelectionRange?.(next.cursor, next.cursor);
    });
  };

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
        <Ionicons name={capital ? 'arrow-up-circle' : 'arrow-up-circle-outline'} size={18} color={Colors.text} />
      </TouchableOpacity>
      {keys.map((key) => (
        <TouchableOpacity
          key={key}
          style={styles.key}
          onPress={(event) => type(key, event)}
          accessibilityRole="button"
          accessibilityLabel={TONE_MARKS[key] ? `Tone mark ${key}` : `Type ${key}`}
          focusable={false}
        >
          <Text style={styles.keyText}>{capital ? capitalKey(key) : key}</Text>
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
  keyText: {
    fontSize: 18,
    color: Colors.text,
  },
});
