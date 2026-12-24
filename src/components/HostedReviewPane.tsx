import React from 'react';
import { StyleSheet, View } from 'react-native';
import { endReview, type HostedReview } from '../navigation/reviewHost';
import { useLearnSplit } from '../hooks/useLearnSplit';
import { fixedSplitWidth } from '../utils/splitWidth';
import { LearnWordPlaceholder, learnSplitStyles } from './learnSplitStyles';
import ReviewPreparing from './ReviewPreparing';
import ReviewSession, { type ReviewStatus } from './ReviewSession';

/**
 * The review with only the mode switch above it, no song: Songs' Learn with no song open, and Books' Learn
 * (LYR-267). Wide layouts split off a panel on the right for Word Details.
 */
export default function HostedReviewPane({ review, modeSwitch, onStatus, isWide, lookupPanel, songsToggle, preparing }: {
  review: HostedReview | null;
  modeSwitch: React.ReactNode;
  onStatus: (status: ReviewStatus) => void;
  isWide: boolean;
  /** Word Details on the right, from the screen hosting it, while a word is open there */
  lookupPanel: React.ReactNode;
  songsToggle?: { on: boolean; onChange: (on: boolean) => void };
  /** No review yet, while the screen makes its setup (LYR-290) */
  preparing?: boolean;
}) {
  const { rightWidth, setMainWidth, splitResizer } = useLearnSplit();
  return (
    <View style={learnSplitStyles.row} onLayout={isWide ? (e) => setMainWidth(e.nativeEvent.layout.width) : undefined}>
      <View style={isWide ? learnSplitStyles.left : styles.main}>
        <View style={styles.header}>{modeSwitch}</View>
        {!review && preparing && <ReviewPreparing />}
        {review && (
          <ReviewSession
            key={review.key}
            inline
            dueItems={review.dueItems}
            startSize={review.startSize}
            past={review.past}
            dueTotals={review.dueTotals}
            wordsForLanguage={review.wordsForLanguage}
            wordFilter={review.wordFilter}
            songsToggle={songsToggle}
            resume={review.resume}
            onClose={endReview}
            onStatus={onStatus}
            isWide={isWide}
          />
        )}
      </View>
      {/* Wide: split like Learn with a song open, the panel there before a word is tapped (LYR-326) */}
      {isWide && (
        <View {...splitResizer} style={learnSplitStyles.handle}>
          <View style={learnSplitStyles.divider} />
        </View>
      )}
      {isWide && (
        <View style={[learnSplitStyles.right, rightWidth > 0 && fixedSplitWidth(rightWidth), !!lookupPanel && learnSplitStyles.rightLookup]}>
          {lookupPanel || <LearnWordPlaceholder />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, minWidth: 0 },
  header: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4, flexDirection: 'row' },
});
