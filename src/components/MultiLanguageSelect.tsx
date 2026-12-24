import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { LANGUAGES } from '../constants/languages';
import LanguagePicker from './LanguagePicker';
import { Text } from './Text';

interface MultiLanguageSelectProps {
  value: string[];
  onValueChange?: (languages: string[]) => void;
  /** What is being picked, e.g. "Native languages": the picker's title, and read out with the button */
  title: string;
  placeholder?: string;
}

/** A button showing the picked languages' flags, that opens the picker to change them */
export default function MultiLanguageSelect({ value, onValueChange, title, placeholder = 'Select languages' }: MultiLanguageSelectProps) {
  const [open, setOpen] = useState(false);
  const flags = value
    .map((langName) => LANGUAGES.find((l) => l.name === langName)?.flag)
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <TouchableOpacity
        style={styles.selectButton}
        accessibilityRole="button"
        accessibilityLabel={value.length ? `${title}: ${value.join(', ')}` : placeholder}
        onPress={() => setOpen(true)}
      >
        <Text numberOfLines={1} style={[styles.selectText, value.length === 0 && styles.selectPlaceholder]}>{value.length ? flags : placeholder}</Text>
        <Ionicons name="chevron-down" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
      <LanguagePicker
        visible={open}
        title={title}
        value={value}
        multiple
        confirmText="Done"
        onConfirm={(languages) => {
          onValueChange?.(languages);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  selectButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 1,
    paddingVertical: 14,
  },
  selectText: {
    fontSize: 16,
    color: Colors.text,
    flex: 1,
  },
  selectPlaceholder: {
    color: Colors.textMuted,
  },
});
