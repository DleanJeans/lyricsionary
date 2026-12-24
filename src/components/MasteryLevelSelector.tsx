import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** The full-width Unsave button that unsaves a word, under its level picker or skill bars */
export function DeleteWordButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.removeButton, pressed && styles.buttonPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Unsave word"
    >
      <Ionicons name="trash-outline" size={18} color={Colors.danger} />
      <Text style={styles.removeText}>Unsave</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  removeButton: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  removeText: {
    color: Colors.danger,
    fontSize: 14,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.72,
  },
});
