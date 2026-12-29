import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { useFloatingBarSpace } from '../navigation/floatingTabBar';
import { backToReviewText, dismissBackToReview, goBackToReview, useBackToReview, type ReviewPlace } from '../navigation/backToReview';
import { useIsReviewHosted } from '../navigation/reviewHost';
import { Text } from './Text';

/** Height the strip takes at the bottom of Words, so toasts can stack above it */
export const BACK_TO_REVIEW_STRIP_SPACE = 84;

/**
 * Floats at the bottom of Words (above the tab bar) after a review quiz's Top #n pill opened it, and
 * takes you back to the quiz in Learn
 */
export default function BackToReviewStrip({ inline = false }: { inline?: boolean }) {
  const fromReview = useBackToReview((s) => s.fromReview);
  const place = useBackToReview((s) => s.place);
  const reviewHosted = useIsReviewHosted();
  const barSpace = useFloatingBarSpace();
  if (!fromReview || !reviewHosted || !place) return null;
  return (
    <ReviewCard
      place={place}
      onBack={goBackToReview}
      onHide={dismissBackToReview}
      style={[styles.floating, !inline && barSpace > 0 && { bottom: 12 + barSpace }, inline && styles.inline]}
    />
  );
}

interface ReviewCardProps {
  place: ReviewPlace;
  /** A review to the next level (LYR-591): "9 words to A0.1", on a line under the count */
  goal?: string;
  onBack: () => void;
  onHide: () => void;
  /** Where the card sits; the card itself looks the same everywhere */
  style?: StyleProp<ViewStyle>;
}

/** Where the running review is, with Back to it: Words' strip, and Learn's while the song shows (LYR-623) */
export function ReviewCard({ place, goal, onBack, onHide, style }: ReviewCardProps) {
  const text = backToReviewText(place);
  const fraction = useSharedValue(text.progress);
  useEffect(() => {
    fraction.value = withTiming(text.progress, { duration: 300 });
  }, [text.progress, fraction]);
  const fill = useAnimatedStyle(() => ({ width: `${fraction.value * 100}%` }));
  return (
    <View style={[styles.strip, style]}>
      <View style={styles.info}>
        <Text style={[styles.title, { fontSize: 14 }]}>{text.title}</Text>
        <View style={styles.subRow}>
          <Text style={[styles.sub, { fontSize: 12 }]}>{text.count}</Text>
          {text.word && text.verdict && (
            <>
              <Text style={[styles.sub, { fontSize: 12 }]}>·</Text>
              <Ionicons
                name={text.verdict === 'wrong' ? 'close-circle' : 'checkmark-circle'}
                size={13}
                color={text.verdict === 'wrong' ? Colors.danger : Colors.success}
              />
              <Text style={[styles.sub, { fontSize: 12, flexShrink: 1 }]}>
                {text.verdict === 'wrong' ? 'Wrong' : 'Right'}:{' '}
                <Text style={[styles.word, { fontSize: 12 }]}>{text.word}</Text>
              </Text>
            </>
          )}
        </View>
        {!!goal && <Text style={[styles.sub, { fontSize: 12 }]}>{goal}</Text>}
        <View style={styles.track}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
      </View>
      <TouchableOpacity {...shortcut('Q')} style={styles.back} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to review">
        <Ionicons name="arrow-undo" size={16} color="#fff" />
        <Text style={[styles.backLabel, { fontSize: 14 }]}>Back</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onHide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide">
        <Ionicons name="close" size={18} color={Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  // Words on phones: over the list, at the bottom
  floating: { position: 'absolute', left: 10, right: 10, bottom: 12, zIndex: 1000 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  // Wide web: a compact strip in Words' top row, between the language menu and the tabs
  inline: { position: 'relative', left: undefined, right: undefined, bottom: undefined, width: 300, flexShrink: 1, minWidth: 0, shadowOpacity: 0, elevation: 0, zIndex: 1, paddingVertical: 4, paddingHorizontal: 10, gap: 8, borderRadius: 12, marginHorizontal: 6 },
  info: { flex: 1, minWidth: 0 },
  title: { color: Colors.text, fontWeight: '600' },
  // Wraps rather than cutting the count or the word short (LYR-193)
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 1 },
  sub: { color: Colors.textSecondary },
  word: { color: Colors.primaryLight, fontWeight: '600' },
  track: { height: 4, borderRadius: 2, marginTop: 6, backgroundColor: Colors.border, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primary },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    backgroundColor: Colors.primary,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  backLabel: { color: '#fff', fontWeight: '600' },
});
