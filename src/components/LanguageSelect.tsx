import React, { useContext, useRef, useState } from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { getFlagForLanguage, LANGUAGES, languageLabel } from '../constants/languages';
import type { Rect } from '../utils/dropdownPlace';
import { currentLearningLanguages } from '../utils/learningLanguages';
import { InModal } from './InModal';
import LanguageDropdown from './LanguageDropdown';
import { Text } from './Text';

/** Never narrower than this, so a language's name fits beside its flag and tick */
const MIN_WIDTH = 280;

interface LanguageSelectProps {
  value: string;
  onValueChange: (language: string) => void;
  placeholder?: string;
  /** The languages to choose from: all of them unless given */
  languages?: { code: string; name: string; flag: string }[];
  /** Listed first (e.g. the song's) */
  priorityLanguages?: (string | undefined)[];
  /** Off for a language that isn't learned (a native one, a translation's): the ones being learned aren't listed first then */
  learningFirst?: boolean;
  /** Something else to tap instead of the button showing the language (a chip, a pill, a row) */
  trigger?: (open: () => void) => React.ReactNode;
  /** The style of what holds the button or `trigger` */
  style?: StyleProp<ViewStyle>;
  /** Opened from elsewhere: the list shows while there is an `anchor` (what was tapped) and no button is drawn */
  anchor?: Rect | null;
  onClose?: () => void;
}

/** A button showing the language, that opens the dropdown to change it */
export default function LanguageSelect({ value, onValueChange, placeholder = 'Select language', languages = LANGUAGES, priorityLanguages, learningFirst = true, trigger, style, anchor, onClose }: LanguageSelectProps) {
  const button = useRef<View>(null);
  const [opened, setOpened] = useState<Rect | null>(null);
  const inModal = useContext(InModal);
  const controlled = anchor !== undefined;
  const from = controlled ? anchor : opened;
  const open = () => button.current?.measureInWindow((x, y, width, height) => setOpened({ x, y, width, height }));
  const close = () => {
    setOpened(null);
    onClose?.();
  };

  const selectedLang = LANGUAGES.find((l) => l.name === value);
  const displayText = selectedLang ? `${selectedLang.flag} ${selectedLang.name}` : value ? `${getFlagForLanguage(value)} ${languageLabel(value)}` : placeholder;

  return (
    <>
      {!controlled && (
        <View ref={button} collapsable={false} style={style}>
          {trigger ? (
            trigger(open)
          ) : (
            <TouchableOpacity
              style={styles.selectButton}
              accessibilityRole="button"
              accessibilityLabel={value ? `Language: ${languageLabel(value)}` : placeholder}
              accessibilityState={{ expanded: !!opened }}
              onPress={open}
            >
              <Text style={[styles.selectText, !value && styles.selectPlaceholder]}>{displayText}</Text>
              <Ionicons name={opened ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      )}
      {from && (
        <LanguageDropdown
          anchor={from}
          width={Math.max(from.width, MIN_WIDTH)}
          align="left"
          inModal={inModal}
          value={value}
          languages={languages}
          likely={[value, ...(priorityLanguages ?? []), ...(learningFirst ? currentLearningLanguages() : [])]}
          onPick={(language) => {
            onValueChange(language);
            close();
          }}
          onClose={close}
        />
      )}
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
