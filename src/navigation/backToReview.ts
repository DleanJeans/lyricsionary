import { create } from 'zustand';
import { getLanguageNameFromCode } from '../constants/languages';
import { getHostedReview, resumeHostedReview } from './reviewHost';

/** Where the review in Learn is, as the "Back to review" strip on Words shows it */
export interface ReviewPlace {
  /** 0-based position of the shown quiz */
  index: number;
  total: number;
  word?: string;
  language?: string;
  answered?: boolean;
  /** Once answered: whether it was answered right */
  correct?: boolean;
}

/** The place a review's status is at */
export function reviewPlaceOf(status: {
  index: number;
  total: number;
  item?: { entry: { word: string; language?: string } };
  answered?: boolean;
  correct?: boolean;
}): ReviewPlace {
  return { index: status.index, total: status.total, word: status.item?.entry.word, language: status.item?.entry.language, answered: status.answered, correct: status.correct };
}

interface BackToReviewState {
  /** Words was opened from a review quiz's Top #n pill, and the strip back to it shows */
  fromReview: boolean;
  /** The running review's latest place, kept up to date by Learn */
  place: ReviewPlace | null;
}

export const useBackToReview = create<BackToReviewState>(() => ({ fromReview: false, place: null }));

/** Learn reports where the review is, or null once none is asked */
export function setReviewPlace(place: ReviewPlace | null) {
  useBackToReview.setState({ place });
}

/** The Top #n pill opened Words: show the strip back to the review, if a review is running with a quiz on screen */
export function markWordsFromReview() {
  const { place } = useBackToReview.getState();
  if (!getHostedReview() || !place) return false;
  useBackToReview.setState({ fromReview: true });
  return true;
}

export function dismissBackToReview() {
  useBackToReview.setState({ fromReview: false });
}

/** Goes back to the review in Learn and hides the strip */
export function goBackToReview() {
  dismissBackToReview();
  resumeHostedReview();
}

/**
 * The strip's two lines and its progress: "Reviewing French" over "4 of 10 · Wrong: veux" (the count
 * on the second line, so a long language name has room)
 */
export function backToReviewText(place: ReviewPlace, languageName: (code: string) => string | null = getLanguageNameFromCode) {
  const total = Math.max(place.total, place.index + 1);
  const name = place.language ? languageName(place.language) : null;
  const answered = !!place.answered && !!place.word;
  return {
    title: `Reviewing${name ? ` ${name}` : ''}`,
    count: `${place.index + 1} of ${total}`,
    word: answered ? place.word : undefined,
    /** Right or wrong, once answered */
    verdict: answered ? (place.correct === false ? ('wrong' as const) : ('right' as const)) : undefined,
    progress: Math.min(1, (place.index + (place.answered ? 1 : 0)) / Math.max(1, total)),
  };
}
