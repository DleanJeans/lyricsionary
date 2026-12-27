import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../store/useStore';
import type { TextSource } from '../types';
import { isTextSource, sourceReviewSetup } from '../utils/textSource';
import { resumeHostedReview, startReview } from './reviewHost';

export const REVIEW_SOURCE_KEY = '@lyricsionary_review_source';

// The source picked last on this device, which Review asks
let remembered: TextSource = 'all';
AsyncStorage.getItem(REVIEW_SOURCE_KEY)
  ?.then((saved) => {
    if (isTextSource(saved)) remembered = saved;
  })
  .catch((e) => console.error('Failed to load the review source', e));

/**
 * Starts the review of a source's due words (its language picker), the one picked last unless told. With
 * nothing due its picker says so
 */
export function startDueReview(source: TextSource = remembered) {
  startReview(sourceReviewSetup(source, useStore.getState()));
}

/** Review's All | Songs | Books | Snippets (LYR-295, LYR-494): that review, carried on if it's already open */
export function openReviewSource(source: TextSource) {
  remembered = source;
  AsyncStorage.setItem(REVIEW_SOURCE_KEY, source)?.catch((e) => console.error('Failed to save the review source', e));
  if (!resumeHostedReview(source)) startDueReview(source);
}
