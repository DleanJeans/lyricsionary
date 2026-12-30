import React, { useContext, useRef, useState } from 'react';
import { StyleProp, StyleSheet, TextStyle, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { LANGUAGES } from '../constants/languages';
import type { Rect } from '../utils/dropdownPlace';
import { currentLearningLanguages } from '../utils/learningLanguages';
import { InModal } from './InModal';
import LanguageDropdown from './LanguageDropdown';
import { Text } from './Text';

interface MultiLanguageSelectProps {
  value: string[];
  onValueChange?: (languages: string[]) => void;
  /** What is being picked, e.g. "Native languages": read out with the button */
  title: string;
  placeholder?: string;
  /** As wide as its text, so the row around it knows its real width; else it fills the room it is given */
  fitText?: boolean;
  textStyle?: StyleProp<TextStyle>;
}

/** A button showing the picked languages' flags, that opens the dropdown to change them */
export default function MultiLanguageSelect({ value, onValueChange, title, placeholder = 'Select languages', fitText = false, textStyle }: MultiLanguageSelectProps) {
  const button = useRef<View>(null);
  const inModal = useContext(InModal);
  // While open: where from, what was ticked then (listed first, so rows don't jump) and what is ticked now
  const [open, setOpen] = useState<{ anchor: Rect; first: string[]; picked: string[] } | null>(null);
  const show = () => button.current?.measureInWindow((x, y, width, height) => setOpen({ anchor: { x, y, width, height }, first: value, picked: value }));
  // Saved once, as the list closes
  const close = () => {
    if (open && open.picked.join() !== value.join()) onValueChange?.(open.picked);
    setOpen(null);
  };
  const flags = value
    .map((langName) => LANGUAGES.find((l) => l.name === langName)?.flag)
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <View ref={button} collapsable={false} style={fitText ? styles.fitHolder : styles.holder}>
        <TouchableOpacity
          style={[styles.selectButton, fitText && styles.fitButton]}
          accessibilityRole="button"
          accessibilityLabel={value.length ? `${title}: ${value.join(', ')}` : placeholder}
          accessibilityState={{ expanded: !!open }}
          onPress={show}
        >
          <Text style={[styles.selectText, fitText && styles.fitText, value.length === 0 && styles.selectPlaceholder, textStyle]}>{value.length ? flags : placeholder}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
      {open && (
        <LanguageDropdown
          anchor={open.anchor}
          width={Math.max(open.anchor.width, 280)}
          align="left"
          inModal={inModal}
          multiple
          value={open.picked}
          languages={LANGUAGES}
          likely={[...open.first, ...currentLearningLanguages()]}
          onPick={(language) => setOpen({ ...open, picked: open.picked.includes(language) ? open.picked.filter((l) => l !== language) : [...open.picked, language] })}
          onClose={close}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  holder: {
    flex: 1,
  },
  fitHolder: {
    flexShrink: 1,
  },
  selectButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
  },
  selectText: {
    fontSize: 16,
    color: Colors.text,
    flex: 1,
  },
  fitButton: {
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
    gap: 6,
    paddingVertical: 12,
  },
  fitText: {
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
  },
  selectPlaceholder: {
    color: Colors.textMuted,
  },
});
