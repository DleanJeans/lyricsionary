import { create } from 'zustand';
import type { TopMode } from '../utils/topModes';
import { navigationRef } from './navigationRef';
import { markWordsFromReview } from './backToReview';

/** A request to show a word in Words › Top, e.g. from the Top #n pill under a review answer */
export interface WordsTopRequest {
  mode: TopMode;
  word: string;
  language: string;
  /** Tells two taps on the same pill apart */
  at: number;
}

export const useWordsTopRequest = create<{ request: WordsTopRequest | null }>(() => ({ request: null }));

/** Opens Words › Top in this mode, on the word's language, scrolled to the word */
export function openWordsTop(mode: TopMode, word: string, language: string) {
  useWordsTopRequest.setState({ request: { mode, word, language, at: Date.now() } });
  // From a review quiz: Words shows a strip back to it
  markWordsFromReview();
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'Words' });
  else nav.navigate('Words');
}
