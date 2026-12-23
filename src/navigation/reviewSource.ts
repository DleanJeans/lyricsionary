import { isLanguageExcluded, useStore } from '../store/useStore';
import type { AppMode } from '../types';
import { bookReviewSetup } from '../utils/bookReview';
import { buildReviewItems, canReview, dueWords, orderDueWords } from '../utils/reviewQuiz';
import { navigationRef } from './navigationRef';
import { buildRestInBackground, resumeHostedReview, startReview } from './reviewHost';

const FIRST = 60;

/** Starts Songs' review of every due word (its language picker), as Words' review does; false with none due */
export function startSongsReview(): boolean {
  const { words, songs, excludedLanguages } = useStore.getState();
  const ordered = orderDueWords(dueWords(words, Date.now(), words).filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language)), songs, words);
  const totals: Record<string, number> = {};
  for (const w of ordered) totals[w.language] = (totals[w.language] ?? 0) + 1;
  const first = buildReviewItems(ordered.slice(0, FIRST), words, undefined, undefined, songs);
  if (!first.length) return false;
  const key = startReview({ dueItems: first, dueTotals: totals }, { host: 'songs' });
  buildRestInBackground(key, ordered.slice(FIRST), words, songs);
  return true;
}

/** Review's Songs | Books sub-tabs (LYR-295): the review of that source, carried on if it's already open */
export function openReviewSource(source: AppMode) {
  if (resumeHostedReview(source)) return;
  // Books' Learn makes its setup again with "Include words from Songs" as remembered
  if (source === 'books') startReview(bookReviewSetup(useStore.getState(), false), { host: 'books' });
  else if (!startSongsReview()) (navigationRef as any).navigate('Tabs', { screen: 'Learn' });
}
