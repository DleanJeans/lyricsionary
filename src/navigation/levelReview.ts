import { songModeOn } from '../services/spotify';
import { useStore } from '../store/useStore';
import type { TextSource } from '../types';
import type { LevelReview } from '../utils/levelReview';
import { reviewItems, type ReviewItem } from '../utils/reviewQuiz';
import { dueTypes } from '../utils/wordQuiz';
import { sourceReviewSetup } from '../utils/textSource';
import { startReview } from './reviewHost';

/**
 * Starts the review that reaches a language's next tenth of a level (LYR-591): just its words, in its skill. Back to
 * setup from it opens the usual setup, of the source it was started from. False when no quiz could be made.
 */
export async function startLevelReview(review: LevelReview, source: TextSource = 'all'): Promise<boolean> {
  await songModeOn();
  const { words, songs } = useStore.getState();
  const byId = new Map(words.map((w) => [w.id, w]));
  const skills = review.skill === 'average' ? undefined : [review.skill];
  // Answered elsewhere since the button was drawn: that one is left out
  const now = Date.now();
  const asked = review.wordIds.flatMap((id) => byId.get(id) ?? []).filter((w) => dueTypes(w, now, skills).length > 0);
  // No whole-line quizzes: each of them asks several words at once, and the review is counted in words
  const making = reviewItems(asked, words, Math.random, new Map(), songs, undefined, { keepOrder: true, skills, lines: false });
  const items: ReviewItem[] = [];
  for (let made = making.next(); !made.done; made = making.next()) {
    items.push(made.value);
    // The button's spinner keeps turning between the quizzes
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (!items.length) return false;
  startReview({ dueItems: items, startSize: items.length, source, skills, setup: () => sourceReviewSetup(source, useStore.getState()) });
  return true;
}
