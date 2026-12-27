import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headerTop } from '../utils/headerTop';
import { Colors } from '../constants/theme';
import { resumeReview, useReviewAside } from '../navigation/reviewResume';
import { Text } from './Text';

/**
 * Floats over every screen while a review is stepped aside for the quizzed line's song, and brings the
 * quiz back as it was
 */
export default function BackToQuizPill() {
  const aside = useReviewAside();
  const insets = useSafeAreaInsets();
  if (aside !== 'song') return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: headerTop(insets.top, 8) }]}>
      <TouchableOpacity
        style={styles.pill}
        onPress={() => resumeReview()}
        accessibilityRole="button"
        accessibilityLabel="Back to quiz"
      >
        <Ionicons name="arrow-undo" size={16} color="#fff" />
        <Text style={styles.label}>Back to quiz</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  label: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
