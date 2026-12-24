import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import HostedReviewPane from '../components/HostedReviewPane';
import { LearnModeSwitch } from '../components/LearnActionBar';
import ReviewSourceSwitch from '../components/ReviewSourceSwitch';
import { useAllScreensSidebar } from '../hooks/useAllScreensSidebar';
import type { ReviewStatus } from '../components/ReviewSession';
import ScreenWrapper from '../components/ScreenWrapper';
import WriteMode from '../components/WriteMode';
import { useIsWide } from '../hooks/useLayout';
import { dismissBackToReview, setReviewPlace } from '../navigation/backToReview';
import { hostLookupWhile, useEmbeddedLookup } from '../navigation/embeddedLookup';
import { launchReviewShown } from '../navigation/launchLoading';
import { getHostedReview, reviewSourceOf, startReview, updateReview, useHostedReview } from '../navigation/reviewHost';
import { useStore } from '../store/useStore';
import { afterPaint } from '../utils/afterPaint';
import { bookReviewSetup } from '../utils/bookReview';
import { reviewBadgePosition } from '../utils/quizBadge';
import WordLookupScreen from './WordLookupScreen';

/**
 * Learn in Books mode (LYR-267): Review and Write, with no Song tab. Review asks the words saved from
 * books; All | Songs beside it (LYR-327) goes to Songs' Learn.
 */
export default function BookLearnScreen() {
  const isWide = useIsWide();
  const focused = useIsFocused();
  const allScreens = useAllScreensSidebar();
  const hosted = useHostedReview();
  const review = hosted?.host === 'books' ? hosted : null;
  const [writing, setWriting] = useState(false);
  // Write is kept once opened, so a sentence isn't lost on a look at Review
  const writeOpened = useRef(false);
  if (writing) writeOpened.current = true;
  const hasWords = useStore((s) => s.words.length > 0);
  const lookupParams = useEmbeddedLookup((s) => s.params);
  useEffect(() => hostLookupWhile('BookLearn', isWide && focused), [isWide, focused]);

  // Opening Review shows Books' setup, in place of a review left in Songs' Learn; a setup already here is
  // made again with the words as they are now. A review of Books' own (e.g. from Words) is left as it is.
  // Made once the screen has drawn, which says the review is being prepared meanwhile (LYR-290)
  useEffect(() => {
    if (!focused || writing) return;
    let live = true;
    void afterPaint(() => {
      if (!live) return;
      const setup = () => bookReviewSetup(useStore.getState());
      const current = getHostedReview();
      if (current?.host !== 'books') startReview(setup(), { open: false, host: 'books' });
      else if (current.source === 'books') updateReview(current.key, setup);
    });
    return () => {
      live = false;
    };
  }, [focused, writing, review?.key, hasWords]);
  useEffect(() => {
    if (focused) dismissBackToReview();
  }, [focused, review?.shown]);

  // A review started or come back to shows over Write
  useEffect(() => setWriting(false), [review?.shown]);

  const [status, setStatus] = useState<ReviewStatus | null>(null);
  useEffect(() => setStatus(null), [review?.key]);
  const onStatus = useCallback((next: ReviewStatus) => {
    launchReviewShown();
    setStatus(next);
    setReviewPlace(next.item && !next.finished ? { index: next.index, total: next.total, word: next.item.entry.word, language: next.item.entry.language, answered: next.answered, correct: next.correct } : null);
  }, []);
  const position = reviewBadgePosition(status);
  const modeSwitch = (
    <View style={styles.switches}>
      <LearnModeSwitch
        mode={writing ? 'write' : 'quiz'}
        // With one Learn in the sidebar (LYR-295) the switch looks the same as Songs': Song off, books have none
        hiddenModes={allScreens ? [] : ['song']}
        disabledModes={allScreens ? ['song'] : []}
        quizBadge={position}
        quizTotal={position > 0 ? status?.total : undefined}
        onModeChange={(next) => setWriting(next === 'write')}
      />
      {!writing && <ReviewSourceSwitch current={review ? reviewSourceOf(review) : 'books'} />}
    </View>
  );

  return (
    <ScreenWrapper noPadding>
      <View style={writing ? styles.hidden : styles.pane}>
        <HostedReviewPane
          review={review}
          modeSwitch={modeSwitch}
          onStatus={onStatus}
          isWide={isWide}
          preparing={!review}
          lookupPanel={!writing && lookupParams ? <WordLookupScreen embedded /> : undefined}
        />
      </View>
      {writeOpened.current && (
        <View style={writing ? styles.pane : styles.hidden}>
          <WriteMode modeSwitch={modeSwitch} lookupPanel={writing ? <WordLookupScreen embedded /> : undefined} />
        </View>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1 },
  hidden: { display: 'none' },
  switches: { gap: 8, alignItems: 'flex-start' },
});
