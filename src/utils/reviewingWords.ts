import { useSyncExternalStore } from 'react';
import { createListeners } from './listeners';

/** The words a Review question on screen is asking, so the sidebar's Quick quiz doesn't ask them too (LYR-480) */
let held: string[] = [];
const { subscribe, notify } = createListeners();

const set = (ids: string[]) => {
  held = ids;
  notify();
};

/** Holds the words until the returned release is called; a later hold takes over */
export function holdReviewingWords(ids: string[]): () => void {
  set(ids);
  return () => {
    if (held === ids) set([]);
  };
}

export const reviewingWords = () => held;
export const useReviewingWords = () => useSyncExternalStore(subscribe, reviewingWords, reviewingWords);
