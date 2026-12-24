import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View, type StyleProp, type TextInput as RNTextInput, type ViewStyle } from 'react-native';
import { Colors } from '../constants/theme';
import { Text, TextInput } from './Text';

interface FindBarProps {
  value: string;
  onChangeText: (text: string) => void;
  /** e.g. "Search lyrics"; also read out as the field's name */
  placeholder: string;
  /** The match shown now, from 0, and how many there are */
  position: number;
  total: number;
  /** Goes to the next (1) or previous (-1) match; left out where matches are listed instead, which hides the arrows */
  onStep?: (by: number) => void;
  /** Shown in place of "2/5", e.g. "14 in 3 chapters" */
  countText?: string;
  onClose: () => void;
  inputRef?: React.Ref<RNTextInput>;
  style?: StyleProp<ViewStyle>;
}

/** Finds text on the page, stepping through the matches: Learn's lyrics, a book, and the version under it (LYR-347) */
export default function FindBar({ value, onChangeText, placeholder, position, total, onStep, countText, onClose, inputRef, style }: FindBarProps) {
  const canStep = total > 1;
  return (
    <View style={[styles.bar, style]}>
      <TextInput
        ref={inputRef}
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        autoFocus
        returnKeyType="search"
        onSubmitEditing={() => onStep?.(1)}
        accessibilityLabel={placeholder}
      />
      <Text style={styles.count}>{!value.trim() ? '' : (countText ?? (total ? `${position + 1}/${total}` : '0'))}</Text>
      {onStep && (
        <>
          <TouchableOpacity onPress={() => onStep(-1)} disabled={!canStep} style={styles.button} accessibilityRole="button" accessibilityLabel="Previous match">
            <Ionicons name="chevron-up" size={22} color={canStep ? Colors.primary : Colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onStep(1)} disabled={!canStep} style={styles.button} accessibilityRole="button" accessibilityLabel="Next match">
            <Ionicons name="chevron-down" size={22} color={canStep ? Colors.primary : Colors.textMuted} />
          </TouchableOpacity>
        </>
      )}
      <TouchableOpacity onPress={onClose} style={styles.button} accessibilityRole="button" accessibilityLabel="Close search">
        <Ionicons name="close" size={22} color={Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0, minHeight: 44, paddingLeft: 12, borderRadius: 10, overflow: 'hidden', backgroundColor: Colors.surface },
  input: { flex: 1, minWidth: 0, paddingVertical: 8, color: Colors.text, fontSize: 16 },
  count: { minWidth: 28, flexShrink: 0, textAlign: 'right', color: Colors.textMuted, fontSize: 13 },
  button: { padding: 8 },
});
