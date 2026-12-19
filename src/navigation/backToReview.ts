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

/** The strip's two lines and its progress, e.g. "Reviewing French · 4 of 10", "Answered veux" */
export function backToReviewText(place: ReviewPlace, languageName: (code: string) => string | null = getLanguageNameFromCode) {
  const total = Math.max(place.total, place.index + 1);
  const name = place.language ? languageName(place.language) : null;
  return {
    title: `Reviewing${name ? ` ${name}` : ''} · ${place.index + 1} of ${total}`,
    word: place.answered && place.word ? place.word : undefined,
    progress: Math.min(1, (place.index + (place.answered ? 1 : 0)) / Math.max(1, total)),
  };
}
