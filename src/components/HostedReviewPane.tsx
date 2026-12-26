import React from 'react';
import { StyleSheet, View } from 'react-native';
import { endReview, reviewSourceOf, type HostedReview, type ReviewSource } from '../navigation/reviewHost';
import { useLearnSplit } from '../hooks/useLearnSplit';
import { fixedSplitWidth } from '../utils/splitWidth';
import { LearnWordPlaceholder, learnSplitStyles } from './learnSplitStyles';
import SidePanel from './SidePanel';
import ReviewHeader from './ReviewHeader';
import ReviewPreparing from './ReviewPreparing';
import ReviewSession, { type ReviewStatus } from './ReviewSession';

export const EMPTY_TEXT: Record<ReviewSource, string> = {
  all: 'No words are due.',
  songs: 'No words from your songs are due.',
  books: 'No words from your books are due.',
};

/** The review open in Learn: its language picker, quizzes and done screen. Keyed by review.key where used */
export function HostedReviewSession({ review, onStatus, isWide, onClose = endReview, onLineByLine }: {
  review: HostedReview;
  onStatus: (status: ReviewStatus) => void;
  isWide: boolean;
  onClose?: () => void;
  onLineByLine?: () => void;
}) {
  return (
    <ReviewSession
      inline
      dueItems={review.dueItems}
      startSize={review.startSize}
      past={review.past}
      dueTotals={review.dueTotals}
      wordsForLanguage={review.wordsForLanguage}
      wordFilter={review.wordFilter}
      emptyText={EMPTY_TEXT[reviewSourceOf(review)]}
      resume={review.resume}
      onDone={review.onDone}
      onClose={onClose}
      onStatus={onStatus}
      onLineByLine={onLineByLine}
      isWide={isWide}
    />
  );
}

/**
 * The review with only the mode switch above it, no song: Songs' Learn with no song open, and Books' Learn
 * (LYR-267). Wide layouts split off a panel on the right for Word Details.
 */
export default function HostedReviewPane({ review, modeSwitch, onStatus, isWide, lookupPanel, preparing }: {
  review: HostedReview | null;
  modeSwitch: React.ReactNode;
  onStatus: (status: ReviewStatus) => void;
  isWide: boolean;
  /** Word Details on the right, from the screen hosting it, while a word is open there */
  lookupPanel: React.ReactNode;
  /** No review yet, while the screen makes its setup (LYR-290) */
  preparing?: boolean;
}) {
  const { rightWidth, setMainWidth, splitResizer } = useLearnSplit();
  return (
    <View style={learnSplitStyles.row} onLayout={isWide ? (e) => setMainWidth(e.nativeEvent.layout.width) : undefined}>
      <View style={isWide ? learnSplitStyles.left : styles.main}>
        <ReviewHeader>{modeSwitch}</ReviewHeader>
        {!review && preparing && <ReviewPreparing />}
        {review && <HostedReviewSession key={review.key} review={review} onStatus={onStatus} isWide={isWide} />}
      </View>
      {/* Wide: split like Learn with a song open, the panel there before a word is tapped (LYR-326) */}
      {isWide && (
        <View {...splitResizer} style={learnSplitStyles.handle}>
          <View style={learnSplitStyles.divider} />
        </View>
      )}
      {isWide && (
        <View style={[learnSplitStyles.right, rightWidth > 0 && fixedSplitWidth(rightWidth), !!lookupPanel && learnSplitStyles.rightLookup]}>
          {lookupPanel ? null : <LearnWordPlaceholder />}
          <SidePanel open={!!lookupPanel} clipped style={StyleSheet.absoluteFill}>
            {lookupPanel}
          </SidePanel>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, minWidth: 0 },
});
