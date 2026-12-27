import React, { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Colors } from '../constants/theme';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

/**
 * Temporary (LYR-574): boxes set up in different ways, to see on the phone which one hides the keyboard's
 * suggestions without hurting typing. Delete this file, its line in SettingsScreen and its test once picked.
 */
type KeyboardTest = { name: string; hint: string; props: TextInputProps; only?: 'android' | 'ios' };

export const KEYBOARD_TESTS: KeyboardTest[] = [
  { name: 'A. As the quiz is now', hint: 'Autocorrect off, which also asks for no suggestions', props: { autoCorrect: false } },
  {
    name: 'B. Every hint off',
    hint: 'Also turns off spell check and autofill',
    props: { autoCorrect: false, spellCheck: false, autoComplete: 'off', importantForAutofill: 'no' },
  },
  {
    name: 'C. Visible password',
    hint: 'Tells the keyboard this is a password that shows',
    props: { autoCorrect: false, keyboardType: 'visible-password' },
    only: 'android',
  },
  { name: 'D. Email address', hint: 'Tells the keyboard this is an email', props: { autoCorrect: false, keyboardType: 'email-address' } },
  {
    name: 'E. Plain Latin keyboard',
    hint: 'Asks for a keyboard of unaccented Latin letters',
    props: { autoCorrect: false, spellCheck: false, keyboardType: 'ascii-capable' },
    only: 'ios',
  },
  {
    name: 'F. One-time code',
    hint: 'Tells the keyboard this is a code from a message',
    props: { autoCorrect: false, spellCheck: false, textContentType: 'oneTimeCode' },
    only: 'ios',
  },
];

export default function KeyboardTestPanel() {
  const [multiline, setMultiline] = useState(false);
  return (
    <View style={styles.box}>
      <Text style={styles.hint}>
        In each box, check that the suggestions are gone, then try French accents, Vietnamese, switching language and swipe typing.
      </Text>
      <SwitchRow
        icon="reorder-two-outline"
        label="Several lines"
        hint="As Type the line's box is"
        value={multiline}
        onValueChange={setMultiline}
      />
      {KEYBOARD_TESTS.filter((test) => !test.only || test.only === Platform.OS).map((test) => (
        <View key={test.name} style={styles.test}>
          <Text style={styles.label}>{test.name}</Text>
          <Text style={styles.hint}>{test.hint}</Text>
          <TextInput
            // A new box for each kind, so the keyboard reads its setup afresh
            key={multiline ? 'lines' : 'line'}
            {...test.props}
            multiline={multiline}
            autoCapitalize="none"
            style={styles.input}
            placeholder="Type here"
            placeholderTextColor={Colors.textMuted}
            accessibilityLabel={test.name}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  test: { gap: 4 },
  label: { fontSize: 14, color: Colors.text },
  hint: { fontSize: 12, color: Colors.textSecondary },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.text,
    fontSize: 16,
  },
});
