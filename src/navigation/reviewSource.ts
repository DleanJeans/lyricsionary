import { isLanguageExcluded, useStore } from '../store/useStore';
import type { AppMode } from '../types';
import { bookReviewSetup } from '../utils/bookReview';
import { dueReviewSetup, dueTotal } from '../utils/dueReviewSetup';
import { navigationRef } from './navigationRef';
import { resumeHostedReview, startReview } from './reviewHost';

/**
 * Starts Songs' review of every due word (its language picker), as Words' review does; false with none due.
 * Only each language's due count is worked out; the picker builds the quizzes of the words picked (LYR-290)
 */
export function startSongsReview(): boolean {
  const state = useStore.getState();
  const setup = dueReviewSetup(state, (l) => isLanguageExcluded(state.excludedLanguages, l));
  if (!dueTotal(setup)) return false;
  startReview(setup, { host: 'songs' });
  return true;
}

/** Review's Songs | Books sub-tabs (LYR-295): the review of that source, carried on if it's already open */
export function openReviewSource(source: AppMode) {
  if (resumeHostedReview(source)) return;
  // Books' Learn makes its setup again with "Include words from Songs" as remembered
  if (source === 'books') startReview(bookReviewSetup(useStore.getState(), false), { host: 'books' });
  else if (!startSongsReview()) (navigationRef as any).navigate('Tabs', { screen: 'Learn' });
}
