import React from 'react';
import { StyleSheet, View } from 'react-native';
import { endReview, type HostedReview } from '../navigation/reviewHost';
import { Colors } from '../constants/theme';
import ReviewPreparing from './ReviewPreparing';
import ReviewSession, { type ReviewStatus } from './ReviewSession';

/**
 * The review with only the mode switch above it, no song: Songs' Learn with no song open, and Books' Learn
 * (LYR-267). Wide layouts show Word Details beside it.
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
  return (
    <View style={styles.row}>
      <View style={styles.main}>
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
      {isWide && lookupPanel && <View style={styles.lookupPanel}>{lookupPanel}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  header: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4, flexDirection: 'row' },
  lookupPanel: { width: 440, borderLeftWidth: 1, borderLeftColor: Colors.border },
});
