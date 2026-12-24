import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { getFlagForLanguage, LANGUAGES, languageLabel } from '../constants/languages';
import LanguagePicker from './LanguagePicker';
import { Text } from './Text';

interface LanguageSelectProps {
  value: string;
  onValueChange: (language: string) => void;
  placeholder?: string;
  /** Languages listed first (e.g. the song's); the rest sit behind a "Show more languages" button, though searching still finds them all */
  priorityLanguages?: string[];
  /** Opened from elsewhere: the picker shows while `open` and the button isn't drawn */
  open?: boolean;
  onClose?: () => void;
}

/** A button showing the language, that opens the picker to change it */
export default function LanguageSelect({ value, onValueChange, placeholder = 'Select language', priorityLanguages, open, onClose }: LanguageSelectProps) {
  const [opened, setOpened] = useState(false);
  const controlled = open !== undefined;
  const close = () => {
    setOpened(false);
    onClose?.();
  };

  const selectedLang = LANGUAGES.find((l) => l.name === value);
  const displayText = selectedLang ? `${selectedLang.flag} ${selectedLang.name}` : value ? `${getFlagForLanguage(value)} ${languageLabel(value)}` : placeholder;

  return (
    <>
      {!controlled && (
        <TouchableOpacity
          style={styles.selectButton}
          accessibilityRole="button"
          accessibilityLabel={value ? `Language: ${languageLabel(value)}` : placeholder}
          onPress={() => setOpened(true)}
        >
          <Text style={[styles.selectText, !value && styles.selectPlaceholder]}>{displayText}</Text>
          <Ionicons name="chevron-down" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      )}
      <LanguagePicker
        visible={controlled ? open : opened}
        title="Select language"
        value={value ? [value] : []}
        priorityLanguages={priorityLanguages}
        confirmText="Select"
        onConfirm={([language]) => {
          onValueChange(language);
          close();
        }}
        onClose={close}
      />
    </>
  );
}

const styles = StyleSheet.create({
  selectButton: {
    backgroundColor: Colors.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  selectText: {
    fontSize: 15,
    color: Colors.text,
    flex: 1,
  },
  selectPlaceholder: {
    color: Colors.textMuted,
  },
});
