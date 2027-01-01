import { useStore } from '../store/useStore';
import type { SyncedReviewChange } from '../services/sync/cloudSync';
import { loadReviewState, restoreReviewItems, type ReviewPast } from '../utils/reviewProgress';
import type { ReviewItem } from '../utils/reviewQuiz';
import type { Skill } from '../utils/skills';
import type { LevelTarget } from '../utils/levelReview';
import { navigationRef } from './navigationRef';
import { endReview, getHostedReview, startReview, type ReviewSetup } from './reviewHost';

/** A review carried on from where it was left: its words still to ask, and how the asked ones went */
export interface ResumedReview {
  items: ReviewItem[];
  past: ReviewPast;
  skills?: Skill[];
  until?: LevelTarget;
}

export interface HandoffOptions {
  /** The launch review's setup, for Back to setup (and for when the review here was finished elsewhere) */
  setup: () => ReviewSetup | null;
  /** Before the screens are up, the review is handed to the launch, which opens it once they are */
  beforeReady: (review: ResumedReview) => void;
  isReady?: () => boolean;
}

/**
 * Takes over what a sync did to the review left half way (LYR-204). Another device's review carries on
 * here in place of the one running, from the word that device stopped at; a review finished or closed on
 * another device closes here too, so its words aren't answered twice. The screen showing stays: Learn
 * shows the review when it's open, and the other screens' strip leads back to it.
 */
export async function takeOverSyncedReview(change: SyncedReviewChange, { setup, beforeReady, isReady = () => navigationRef.isReady() }: HandoffOptions): Promise<void> {
  if (change.kind === 'gone') {
    const running = getHostedReview();
    if (!change.wasLive || !running) return;
    endReview();
    // A review carried on from earlier goes back to its setup, as at launch with nothing left half way
    const next = running.setup?.();
    if (next && isReady()) startReview(next, { open: false });
    return;
  }
  const saved = await loadReviewState();
  if (!saved) return;
  const { words, songs } = useStore.getState();
  let items: ReviewItem[] = [];
  try {
    items = restoreReviewItems(saved.ids, words, songs, { types: saved.types, skills: saved.skills, current: saved.current });
  } catch (error) {
    console.error('Could not carry on the review from the other device:', error);
    return;
  }
  if (!items.length) return;
  const review: ResumedReview = { items, past: { results: saved.results, partials: saved.partials, languages: saved.languages, seen: saved.seen, noSayBonus: saved.noSayBonus }, skills: saved.skills, until: saved.until };
  if (!isReady()) {
    beforeReady(review);
    return;
  }
  startReview({ dueItems: items, startSize: items.length, past: review.past, skills: review.skills, until: review.until, resume: true, setup }, { open: false });
}
