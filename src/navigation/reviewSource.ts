import { isLanguageExcluded, useStore } from '../store/useStore';
import { bookReviewSetup, isSongWord } from '../utils/bookReview';
import { dueReviewSetup, dueTotal } from '../utils/dueReviewSetup';
import { resumeHostedReview, startReview, type ReviewSource } from './reviewHost';

/** Every due word, or only those saved from songs, as a setup for Songs' Learn */
function songsLearnSetup(source: 'all' | 'songs') {
  const state = useStore.getState();
  const wordFilter = source === 'songs' ? isSongWord : undefined;
  const setup = dueReviewSetup(state, (l) => isLanguageExcluded(state.excludedLanguages, l), wordFilter);
  return { source, ...setup, wordFilter };
}

/**
 * Starts Songs' review of every due word (its language picker), as Words' review does; false with none due.
 * Only each language's due count is worked out; the picker builds the quizzes of the words picked (LYR-290)
 */
export function startSongsReview(): boolean {
  const setup = songsLearnSetup('all');
  if (!dueTotal(setup)) return false;
  startReview(setup, { host: 'songs' });
  return true;
}

/**
 * Review's All | Songs | Books sub-tabs (LYR-295, LYR-327): that review, carried on if it's already open.
 * With nothing due its picker says so
 */
export function openReviewSource(source: ReviewSource) {
  if (resumeHostedReview(source)) return;
  if (source === 'books') startReview(bookReviewSetup(useStore.getState()), { host: 'books' });
  else startReview(songsLearnSetup(source), { host: 'songs' });
}
